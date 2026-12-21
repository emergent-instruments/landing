#!/usr/bin/env python3
"""Transfer the local 2014 Crude Oil Directory SQLite databases into Cloudflare D1
using the `cf` CLI (`cf d1 raw <database-id>`).

Reads:
  - ~/Documents/Skydive/crude_oil_directory_2014.db (strictly read-only)
  - ~/Documents/Skydive/crude_oil_directory_updates.db (reads committed + WAL state)
  - ~/Documents/Skydive/crude_oil_directory_map.db (reads committed + WAL state)

Usage:
  python3 scripts/import-crude-directory.py --database-id <UUID>
"""
import argparse
import json
import os
import sqlite3
import subprocess
import sys

DEFAULT_2014_DB = os.path.expanduser("~/Documents/Skydive/crude_oil_directory_2014.db")
DEFAULT_UPDATES_DB = os.path.expanduser("~/Documents/Skydive/crude_oil_directory_updates.db")
DEFAULT_MAP_DB = os.path.expanduser("~/Documents/Skydive/crude_oil_directory_map.db")
REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CF_BIN = os.path.join(REPO_DIR, "node_modules", ".bin", "cf")

# D1 supports at most 100 bound parameters per SQL statement.
MAX_PARAMS_PER_STMT = 95
MAX_STMTS_PER_CALL = 25
MAX_BODY_BYTES = 55_000

TABLE_SPECS = [
    ("2014", "directory_metadata", ["key", "value"]),
    ("2014", "companies", ["id", "name", "start_page", "end_page", "office_count", "contact_count"]),
    ("2014", "offices", [
        "id", "company_id", "full_address", "street_address",
        "city", "state_province", "postal_code", "country", "first_page",
    ]),
    ("2014", "contacts", [
        "id", "company_id", "office_id", "page_number", "entry_order",
        "raw_company_header", "is_continuation", "address_printed",
        "full_name", "last_name", "first_name", "title", "region",
        "phone", "fax", "cell", "email", "yahoo_id", "other_contact_info",
    ]),
    ("2014", "table_of_contents", ["id", "toc_page", "entry_order", "company_name", "start_page", "company_id"]),
    ("2014", "name_index", [
        "id", "index_sheet", "printed_index_page", "entry_order",
        "name", "page_number", "matched_contact_id",
    ]),
    ("updates", "contact_updates", [
        "contact_id", "info_status", "contacted", "contacted_at", "contacted_outcome",
        "outreach_notes", "email_draft", "outdated_fields",
        "updated_company", "updated_title", "updated_region",
        "updated_phone", "updated_cell", "updated_fax",
        "updated_email", "updated_yahoo_id", "updated_address",
        "linkedin_url", "location", "priority", "notes", "updated_at",
    ]),
    ("updates", "company_updates", [
        "company_id", "info_status", "updated_name", "updated_website",
        "updated_info", "notes", "updated_at",
    ]),
    ("updates", "office_updates", [
        "office_id", "info_status", "updated_address", "notes", "updated_at",
    ]),
    ("map", "geocodes", ["address", "lat", "lon", "precision", "source", "geocoded_at"]),
    ("map", "trips", ["id", "name", "data", "created_at", "updated_at"]),
]


def run_cf_raw(db_id: str, body: dict, cf_bin: str) -> list:
    payload = json.dumps(body, ensure_ascii=False, separators=(",", ":"))
    env = dict(os.environ)
    env["CI"] = "1"
    env["NODE_NO_WARNINGS"] = "1"
    cmd = [cf_bin, "d1", "raw", db_id, "--body", payload, "-q"]
    proc = subprocess.run(cmd, cwd=REPO_DIR, env=env, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(
            f"cf d1 raw failed (rc={proc.returncode}):\nSTDOUT: {proc.stdout[:1000]}\nSTDERR: {proc.stderr[:1000]}"
        )
    out = proc.stdout.strip()
    if not out:
        return []
    return json.loads(out)


def open_source(kind: str, path: str) -> sqlite3.Connection:
    if not os.path.isfile(path):
        raise FileNotFoundError(f"Missing {kind} database: {path}")
    if kind == "2014":
        conn = sqlite3.connect(f"file:{os.path.abspath(path)}?mode=ro", uri=True)
        conn.execute("PRAGMA query_only = ON;")
    else:
        # Open read-only with WAL support by connecting normally and setting query_only
        # so SQLite reads all committed WAL frames without modifying the file.
        conn = sqlite3.connect(os.path.abspath(path), timeout=10.0)
        conn.execute("PRAGMA query_only = ON;")
    conn.row_factory = sqlite3.Row
    return conn


def build_statements(table: str, cols: list[str], rows: list[tuple]) -> list[dict]:
    if not rows:
        return []
    rows_per_stmt = max(1, MAX_PARAMS_PER_STMT // len(cols))
    col_list = ", ".join(cols)
    one_row_ph = "(" + ", ".join("?" for _ in cols) + ")"
    stmts = []
    for i in range(0, len(rows), rows_per_stmt):
        chunk = rows[i:i + rows_per_stmt]
        sql = f"INSERT OR REPLACE INTO {table} ({col_list}) VALUES " + ", ".join(one_row_ph for _ in chunk)
        params = []
        for r in chunk:
            params.extend(r)
        stmts.append({"sql": sql, "params": params})
    return stmts


def send_batches(db_id: str, stmts: list[dict], cf_bin: str) -> int:
    calls = 0
    batch = []
    batch_bytes = 16
    for stmt in stmts:
        stmt_bytes = len(json.dumps(stmt, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        if batch and (len(batch) >= MAX_STMTS_PER_CALL or batch_bytes + stmt_bytes + 2 > MAX_BODY_BYTES):
            run_cf_raw(db_id, {"batch": batch}, cf_bin)
            calls += 1
            batch = []
            batch_bytes = 16
        batch.append(stmt)
        batch_bytes += stmt_bytes + 1
    if batch:
        run_cf_raw(db_id, {"batch": batch}, cf_bin)
        calls += 1
    return calls


def verify_counts(db_id: str, expected: dict[str, int], cf_bin: str):
    stmts = [{"sql": f"SELECT '{tbl}' AS tbl, COUNT(*) AS cnt FROM {tbl}"} for tbl in expected]
    res = run_cf_raw(db_id, {"batch": stmts}, cf_bin)
    actual = {}
    for entry in res:
        rows = (entry.get("results") or {}).get("rows") or []
        if rows:
            actual[rows[0][0]] = int(rows[0][1])
    mismatches = []
    for tbl, exp in expected.items():
        got = actual.get(tbl, -1)
        if got != exp:
            mismatches.append(f"{tbl}: expected {exp}, got {got}")
    if mismatches:
        raise RuntimeError("Row count verification failed: " + "; ".join(mismatches))
    return actual


def main():
    ap = argparse.ArgumentParser(description="Import local Crude Oil Directory SQLite DBs into Cloudflare D1 via cf CLI.")
    ap.add_argument("--database-id", required=True, help="Target Cloudflare D1 database UUID")
    ap.add_argument("--db-2014", default=DEFAULT_2014_DB)
    ap.add_argument("--db-updates", default=DEFAULT_UPDATES_DB)
    ap.add_argument("--db-map", default=DEFAULT_MAP_DB)
    ap.add_argument("--cf-bin", default=CF_BIN if os.path.isfile(CF_BIN) else "cf")
    args = ap.parse_args()

    conns = {
        "2014": open_source("2014", args.db_2014),
        "updates": open_source("updates", args.db_updates),
        "map": open_source("map", args.db_map),
    }

    expected = {}
    total_calls = 0
    try:
        for source_key, table, cols in TABLE_SPECS:
            conn = conns[source_key]
            col_sql = ", ".join(cols)
            rows = [tuple(r[c] for c in cols) for r in conn.execute(f"SELECT {col_sql} FROM {table}")]
            expected[table] = len(rows)
            stmts = build_statements(table, cols, rows)
            calls = send_batches(args.database_id, stmts, args.cf_bin)
            total_calls += calls
            print(f"  {table:20s}: {len(rows):5d} rows transferred in {calls:2d} cf d1 raw call(s)", flush=True)

        # Verify contacted / outreach spot-check from source vs D1
        src_contacted = conns["updates"].execute(
            "SELECT contact_id, contacted, contacted_at, contacted_outcome, outreach_notes, updated_at "
            "FROM contact_updates WHERE contacted = 1 OR outreach_notes != '' ORDER BY contact_id ASC"
        ).fetchall()
        src_summary = [(r["contact_id"], r["contacted"], r["contacted_at"], r["contacted_outcome"], r["outreach_notes"], r["updated_at"]) for r in src_contacted]
    finally:
        for c in conns.values():
            c.close()

    actual = verify_counts(args.database_id, expected, args.cf_bin)
    d1_contacted_res = run_cf_raw(
        args.database_id,
        {
            "sql": (
                "SELECT contact_id, contacted, contacted_at, contacted_outcome, outreach_notes, updated_at "
                "FROM contact_updates WHERE contacted = 1 OR outreach_notes != '' ORDER BY contact_id ASC"
            )
        },
        args.cf_bin,
    )
    d1_rows = [tuple(r) for r in ((d1_contacted_res[0].get("results") or {}).get("rows") or [])]
    if d1_rows != src_summary:
        raise RuntimeError(f"Outreach spot-check mismatch!\nSource: {src_summary}\nD1:     {d1_rows}")

    print(f"VERIFIED all {len(actual)} tables ({sum(actual.values())} rows) + {len(d1_rows)} contacted/outreach records in {total_calls} cf CLI calls.", flush=True)


if __name__ == "__main__":
    main()
