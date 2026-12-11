CREATE TABLE ei_outreach_investor (
  owner_account_id TEXT NOT NULL,
  id TEXT NOT NULL,
  rank INTEGER NOT NULL,
  name TEXT NOT NULL,
  firm TEXT NOT NULL,
  investor_type TEXT NOT NULL,
  area TEXT NOT NULL,
  area_note TEXT NOT NULL,
  connection_distance INTEGER CHECK (connection_distance BETWEEN 1 AND 3),
  connection TEXT NOT NULL,
  connection_note TEXT NOT NULL,
  contact_note TEXT NOT NULL,
  check_min INTEGER CHECK (check_min >= 0),
  check_size TEXT NOT NULL,
  check_note TEXT NOT NULL,
  rounds TEXT NOT NULL,
  thesis TEXT NOT NULL,
  proposed_message TEXT NOT NULL,
  linkedin_url TEXT,
  sources TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (owner_account_id, id)
);
CREATE INDEX ei_outreach_investor_owner_rank ON ei_outreach_investor(owner_account_id, rank, id);
