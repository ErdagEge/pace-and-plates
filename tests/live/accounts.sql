-- Two temporary accounts for `npm run test:live`. Replace RANDOM with a random password first.
-- Afterwards remove them, together with everything they saved:
--   delete from auth.users where email in ('check-one@pace.test', 'check-two@pace.test');

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  -- Nobody can sign in while one of these is null.
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
  email, extensions.crypt('RANDOM', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
  '', '', '', ''
from unnest(array['check-one@pace.test', 'check-two@pace.test']) email;
