-- Add plain-language business summary to company_updates and per-contact business/area summary to contact_updates
ALTER TABLE company_updates ADD COLUMN business_summary TEXT NOT NULL DEFAULT '';
ALTER TABLE contact_updates ADD COLUMN business_summary TEXT NOT NULL DEFAULT '';
