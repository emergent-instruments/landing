CREATE TABLE ei_outreach_contact (
  owner_account_id TEXT NOT NULL,
  id TEXT NOT NULL,
  rank INTEGER NOT NULL,
  name TEXT NOT NULL,
  area TEXT NOT NULL,
  area_note TEXT NOT NULL,
  relationship TEXT NOT NULL,
  source TEXT NOT NULL,
  context TEXT NOT NULL,
  angle TEXT NOT NULL,
  proposed_message TEXT NOT NULL,
  status TEXT NOT NULL,
  profile_url TEXT,
  PRIMARY KEY (owner_account_id, id)
);
CREATE INDEX ei_outreach_contact_owner_rank ON ei_outreach_contact(owner_account_id, rank, id);
