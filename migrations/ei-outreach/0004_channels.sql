CREATE TABLE ei_outreach_channels (
  owner_account_id TEXT NOT NULL,
  tab TEXT NOT NULL CHECK (tab IN ('outreach', 'investors')),
  record_id TEXT NOT NULL,
  channels TEXT NOT NULL CHECK (json_valid(channels) AND json_type(channels) = 'array'),
  PRIMARY KEY (owner_account_id, tab, record_id)
);
