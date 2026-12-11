"""Bundle only the selected operator campaign data; never place it in public/."""
import csv
import json
import os
import re
import shutil
from pathlib import Path

root = Path(__file__).resolve().parents[1]
snapshot = root / ".admin-data"
room = snapshot / "ready-room"
room.mkdir(parents=True, exist_ok=True)
austin = Path(os.environ.get("RR_OUTREACH_SOURCE", root / "../../ready-room/ready-resources/2026-12-06-austin-top-100"))
plan = Path(os.environ.get("BLOBJOT_OUTREACH_PLAN", root / "../outreach/outreach-plan-2026-12-01.md"))
files = ["austin-top-100.csv", "austin-runners-up.csv", "austin-ruled-out.csv", "room-build-priorities.csv", "outreach.json"]
for person in json.loads((austin / "outreach.json").read_text()):
    image = person.get("prepared_pitch", {}).get("preview_image")
    if image:
        if not re.fullmatch(r"outreach/preview-images/ATX-\d+-[a-f0-9]+\.png", image):
            raise ValueError("Unexpected preview filename")
        files.append(image)
imports = []
entries = []
for index, name in enumerate(dict.fromkeys(files)):
    dest = room / (name + ".txt" if name.endswith(".json") else name)
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(austin / name, dest)
    imports.append(f"import asset{index} from './{dest.relative_to(snapshot).as_posix()}';")
    entries.append(f"[{json.dumps(name)}, asset{index}]")
(snapshot / "research.js").write_text("\n".join(imports) + "\nexport default new Map([\n" + ",\n".join(entries) + "\n]);\n")

rows = []
tier = ""
for line in plan.read_text().splitlines():
    if line.startswith("## "):
        tier = line[3:].split(":")[0]
    if tier not in ("Tier 1", "Tier 2", "Tier 3"):
        continue
    if line.startswith("| **") or (tier == "Tier 3" and line.startswith("| ") and not line.startswith("| Who")):
        cells = [v.strip().replace("**", "") for v in line.strip("|").split("|")]
        if len(cells) == 4:
            rows.append(dict(name=cells[0], channel="LinkedIn" if tier == "Tier 3" else "Farcaster", tier=tier, context=" · ".join(cells[1:3]), angle=cells[3]))
    elif tier == "Tier 2" and line.startswith("- @"):
        name, _, detail = line[2:].partition(":")
        if not detail and " (" in name:
            name, detail = name.split(" (", 1)
            detail = detail.rstrip(".)")
        rows.append(dict(name=name, channel="Farcaster", tier=tier, context=detail.strip().replace("**", ""), angle=""))
if not rows:
    raise ValueError("No Blobjot prospects found")
(snapshot / "blobjot-prospects.js").write_text("export default " + json.dumps(rows, ensure_ascii=False, indent=2) + ";\n")

rr_prospects = []
for filename in files[:3]:
    with (austin / filename).open(newline="") as source:
        for row in csv.DictReader(source):
            rr_prospects.append({"key": row["name"], "name": row["name"], "website": row["website"], "list": filename})
(snapshot / "rr-prospects.js").write_text("export default " + json.dumps(rr_prospects) + ";\n")
