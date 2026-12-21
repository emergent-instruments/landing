-- Add per-contact customizable follow-up email subject line
ALTER TABLE contact_updates ADD COLUMN email_subject TEXT NOT NULL DEFAULT '';
