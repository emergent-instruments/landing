CREATE TABLE IF NOT EXISTS workbench_outreach_sent (
  product TEXT NOT NULL,
  owner TEXT NOT NULL,
  prospect TEXT NOT NULL,
  PRIMARY KEY (product, owner, prospect)
) WITHOUT ROWID;
INSERT OR IGNORE INTO workbench_outreach_sent (product, owner, prospect)
SELECT 'ei', owner_account_id, id FROM ei_outreach_contact WHERE status = 'Already invited';
