-- Demo-only credentials for the beneficiary records seeded by V1__baseline.sql.
-- These values are intentionally documented in the project README and login UI.
-- Replace them before using this application outside a local demo environment.

UPDATE public.app_user
SET username = 'beneficiary',
    password_hash = '$2a$12$DvrroKkxI.Hz47oSpvmQme6chataNX2azO5m3j3VbQrEmr6Yj369C',
    active = TRUE
WHERE id = '20000000-0000-4000-8000-000000000001'
  AND (username IS NULL OR username = 'beneficiary');

UPDATE public.app_user
SET username = 'priya',
    password_hash = '$2a$12$DvrroKkxI.Hz47oSpvmQme6chataNX2azO5m3j3VbQrEmr6Yj369C',
    active = TRUE
WHERE id = '20000000-0000-4000-8000-000000000002'
  AND (username IS NULL OR username = 'priya');
