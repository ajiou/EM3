-- Where this user opens EM3 (e.g. https://em3.example.workers.dev). Cron jobs have no request
-- to read it from, so reminders link to the address seen at the last visit.
ALTER TABLE users ADD COLUMN origin TEXT;
