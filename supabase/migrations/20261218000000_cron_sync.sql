-- Results sync every 10 minutes, run by Supabase instead of a Vercel cron (Vercel Hobby allows one run a day).
-- pg_cron calls GET <app url>/api/cron/sync with the CRON_SECRET bearer token through pg_net.
-- The app URL and the secret are NOT in git: they live in Supabase Vault and are set once per project
-- (Dashboard -> SQL editor):
--   select vault.create_secret('https://<app>.vercel.app', 'thunderscout_app_url');
--   select vault.create_secret('<CRON_SECRET>', 'thunderscout_cron_secret');
-- While either secret is missing (local stack, e2e) the job selects no row and calls nothing.
-- The route itself skips demo/manual events and dates outside the active event.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
    'thunderscout-sync',
    '*/10 * * * *',
    $job$
    select net.http_get(
        url := rtrim(u.decrypted_secret, '/') || '/api/cron/sync',
        headers := jsonb_build_object('Authorization', 'Bearer ' || s.decrypted_secret),
        timeout_milliseconds := 55000
    )
    from vault.decrypted_secrets u, vault.decrypted_secrets s
    where u.name = 'thunderscout_app_url' and s.name = 'thunderscout_cron_secret'
    $job$
);
