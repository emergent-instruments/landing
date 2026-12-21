-- Add per-contact tailored social / LinkedIn connection message field
ALTER TABLE contact_updates ADD COLUMN social_message TEXT NOT NULL DEFAULT '';
