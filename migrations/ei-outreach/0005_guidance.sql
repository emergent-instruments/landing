CREATE TABLE ei_outreach_guidance (
  owner_account_id TEXT NOT NULL,
  tab TEXT NOT NULL CHECK (tab IN ('outreach', 'investors')),
  record_id TEXT NOT NULL,
  playbook TEXT NOT NULL CHECK (playbook IN ('Skip', 'After they reply', 'If they ask for a demo', 'Tailor after discovery')),
  room_name TEXT,
  room_url TEXT,
  room_note TEXT NOT NULL,
  coordination_note TEXT,
  PRIMARY KEY (owner_account_id, tab, record_id)
);
