-- Local development only: `supabase db reset` runs this, hosted projects never do.
-- Sign in with demo@lifeline.test / lifeline-demo
-- The memories are the ones in the Figma prototype.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values (
  '00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'demo@lifeline.test',
  extensions.crypt('lifeline-demo', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{"full_name":"Demo"}', now(), now(),
  '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values (
  gen_random_uuid(), '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'email',
  '{"sub":"00000000-0000-4000-8000-000000000001","email":"demo@lifeline.test","email_verified":true}', now(), now(), now()
);
update public.profiles set birthday = '2004-03-14' where id = '00000000-0000-4000-8000-000000000001';

insert into public.categories (id, user_id, name, icon) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000001', 'Away from home', 'folder'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-000000000001', 'Growing up', 'folder');

insert into public.memories (user_id, title, description, memory_type, start_date, end_date, date_precision, category_id) values
  ('00000000-0000-4000-8000-000000000001', 'the growing-up years', '', 'period', '2004-01-01', '2011-12-31', 'year', '00000000-0000-4000-8000-0000000000c2'),
  ('00000000-0000-4000-8000-000000000001', 'finding my feet', '', 'period', '2016-01-01', '2021-12-31', 'year', null),
  ('00000000-0000-4000-8000-000000000001', 'Summer at the coast', '', 'photo', '2006-07-01', null, 'month', '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-000000000001', 'Training wheels off!', 'Dad let go of the seat and didn’t tell me.', 'milestone', '2008-05-01', null, 'month', '00000000-0000-4000-8000-0000000000c2'),
  ('00000000-0000-4000-8000-000000000001', 'The first journal', 'Started writing things down. Mostly little things.', 'note', '2011-01-01', null, 'year', null),
  ('00000000-0000-4000-8000-000000000001', 'My first apartment', '', 'photo', '2013-01-01', null, 'year', null),
  ('00000000-0000-4000-8000-000000000001', 'Into the mountains', 'Three days without a signal. The quiet was the best part.', 'photo', '2017-06-09', null, 'day', '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-000000000001', 'Slow mornings', 'Coffee by the window. Learning to notice what was already there.', 'note', '2020-04-16', null, 'day', null),
  ('00000000-0000-4000-8000-000000000001', 'A week in Paris', '', 'photo', '2022-10-06', '2022-10-12', 'day', '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-000000000001', 'The next chapter', 'Leave a little room for whatever comes next.', 'note', '2026-01-01', null, 'day', null);
