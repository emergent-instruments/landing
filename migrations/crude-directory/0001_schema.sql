-- Crude Oil Directory (2014 historical records + separate user-updates overlay + map/trips)
-- Historical 2014 tables are strictly read-only at runtime; the Worker only writes to
-- contact_updates, company_updates, office_updates, geocodes, and trips.

CREATE TABLE IF NOT EXISTS directory_metadata (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    start_page INTEGER NOT NULL,
    end_page INTEGER NOT NULL,
    office_count INTEGER NOT NULL DEFAULT 0,
    contact_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS offices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id),
    full_address TEXT NOT NULL,
    street_address TEXT,
    city TEXT,
    state_province TEXT,
    postal_code TEXT,
    country TEXT,
    first_page INTEGER NOT NULL,
    UNIQUE(company_id, full_address)
);

CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER NOT NULL REFERENCES companies(id),
    office_id INTEGER REFERENCES offices(id),
    page_number INTEGER NOT NULL,
    entry_order INTEGER NOT NULL,
    raw_company_header TEXT NOT NULL,
    is_continuation INTEGER NOT NULL CHECK (is_continuation IN (0, 1)),
    address_printed TEXT,
    full_name TEXT NOT NULL,
    last_name TEXT,
    first_name TEXT,
    title TEXT,
    region TEXT,
    phone TEXT,
    fax TEXT,
    cell TEXT,
    email TEXT,
    yahoo_id TEXT,
    other_contact_info TEXT
);

CREATE TABLE IF NOT EXISTS table_of_contents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    toc_page INTEGER NOT NULL,
    entry_order INTEGER NOT NULL,
    company_name TEXT NOT NULL,
    start_page INTEGER NOT NULL,
    company_id INTEGER REFERENCES companies(id)
);

CREATE TABLE IF NOT EXISTS name_index (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    index_sheet INTEGER NOT NULL,
    printed_index_page TEXT NOT NULL,
    entry_order INTEGER NOT NULL,
    name TEXT NOT NULL,
    page_number INTEGER NOT NULL,
    matched_contact_id INTEGER REFERENCES contacts(id)
);

CREATE INDEX IF NOT EXISTS idx_contacts_company ON contacts(company_id);
CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email);
CREATE INDEX IF NOT EXISTS idx_contacts_last_name ON contacts(last_name);
CREATE INDEX IF NOT EXISTS idx_contacts_office ON contacts(office_id);
CREATE INDEX IF NOT EXISTS idx_contacts_page ON contacts(page_number);
CREATE INDEX IF NOT EXISTS idx_name_index_contact ON name_index(matched_contact_id);
CREATE INDEX IF NOT EXISTS idx_name_index_page ON name_index(page_number);
CREATE INDEX IF NOT EXISTS idx_offices_city ON offices(city);
CREATE INDEX IF NOT EXISTS idx_offices_company ON offices(company_id);
CREATE INDEX IF NOT EXISTS idx_offices_state ON offices(state_province);
CREATE INDEX IF NOT EXISTS idx_toc_company ON table_of_contents(company_id);

CREATE VIEW IF NOT EXISTS v_directory_full AS
SELECT
    c.id AS contact_id,
    c.page_number,
    c.entry_order,
    co.id AS company_id,
    co.name AS company_name,
    c.raw_company_header,
    c.full_name,
    c.last_name,
    c.first_name,
    c.title,
    c.region,
    c.phone,
    c.fax,
    c.cell,
    c.email,
    c.yahoo_id,
    o.full_address AS office_address,
    o.street_address,
    o.city,
    o.state_province,
    o.postal_code,
    o.country,
    c.address_printed
FROM contacts c
JOIN companies co ON co.id = c.company_id
LEFT JOIN offices o ON o.id = c.office_id;

-- Mutable user-updates overlay tables (historical records default to 'unverified')

CREATE TABLE IF NOT EXISTS contact_updates (
    contact_id INTEGER PRIMARY KEY,
    info_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (info_status IN ('unverified', 'up_to_date', 'updated', 'outdated', 'inactive')),
    contacted INTEGER NOT NULL DEFAULT 0 CHECK (contacted IN (0, 1)),
    contacted_at TEXT NOT NULL DEFAULT '',
    contacted_outcome TEXT NOT NULL DEFAULT '',
    outreach_notes TEXT NOT NULL DEFAULT '',
    email_draft TEXT NOT NULL DEFAULT '',
    outdated_fields TEXT NOT NULL DEFAULT '',
    updated_company TEXT NOT NULL DEFAULT '',
    updated_title TEXT NOT NULL DEFAULT '',
    updated_region TEXT NOT NULL DEFAULT '',
    updated_phone TEXT NOT NULL DEFAULT '',
    updated_cell TEXT NOT NULL DEFAULT '',
    updated_fax TEXT NOT NULL DEFAULT '',
    updated_email TEXT NOT NULL DEFAULT '',
    updated_yahoo_id TEXT NOT NULL DEFAULT '',
    updated_address TEXT NOT NULL DEFAULT '',
    linkedin_url TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    priority INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS company_updates (
    company_id INTEGER PRIMARY KEY,
    info_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (info_status IN ('unverified', 'up_to_date', 'updated', 'outdated', 'inactive')),
    updated_name TEXT NOT NULL DEFAULT '',
    updated_website TEXT NOT NULL DEFAULT '',
    updated_info TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS office_updates (
    office_id INTEGER PRIMARY KEY,
    info_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (info_status IN ('unverified', 'up_to_date', 'updated', 'outdated', 'inactive')),
    updated_address TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contact_updates_status ON contact_updates(info_status);
CREATE INDEX IF NOT EXISTS idx_contact_updates_contacted ON contact_updates(contacted, contacted_outcome);
CREATE INDEX IF NOT EXISTS idx_contact_updates_priority ON contact_updates(priority);

-- Map geocode cache and saved trip plans

CREATE TABLE IF NOT EXISTS geocodes (
    address TEXT PRIMARY KEY,
    lat REAL,
    lon REAL,
    precision TEXT NOT NULL CHECK (precision IN ('street', 'city', 'failed')),
    source TEXT NOT NULL DEFAULT '',
    geocoded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trips (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
