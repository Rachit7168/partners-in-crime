-- Sample couple around Lisbon. The in-app Demo Mode does not need this file.
-- It mirrors that story for a real Supabase project: Rook, Velvet, six missions.
-- Password for both accounts is open-city. Confirm email is already set.
-- If a column error appears on your Supabase version, create the two users in
-- Authentication and run only the section after the identity inserts.

create extension if not exists pgcrypto;
set search_path = extensions, public, auth;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-4111-8111-111111111111',
    'authenticated', 'authenticated', 'rook@demo.partners',
    crypt('open-city', gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-4222-8222-222222222222',
    'authenticated', 'authenticated', 'velvet@demo.partners',
    crypt('open-city', gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  )
on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values
  (
    '11111111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    '{"sub":"11111111-1111-4111-8111-111111111111","email":"rook@demo.partners"}'::jsonb,
    'email', now(), now(), now()
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    '22222222-2222-4222-8222-222222222222',
    '22222222-2222-4222-8222-222222222222',
    '{"sub":"22222222-2222-4222-8222-222222222222","email":"velvet@demo.partners"}'::jsonb,
    'email', now(), now(), now()
  )
on conflict (id) do nothing;

update public.profiles
set codename = 'Rook', avatar = '🦊'
where id = '11111111-1111-4111-8111-111111111111';

update public.profiles
set codename = 'Velvet', avatar = '🌹'
where id = '22222222-2222-4222-8222-222222222222';

insert into public.crews (
  id, invite_code, relationship_status, anniversary_date, xp, level, distance_together_m, created_by
) values (
  '33333333-3333-4333-8333-333333333333',
  'NEON7X',
  'dating',
  date '2025-06-21',
  250,
  public.level_from_xp(250),
  18600,
  '11111111-1111-4111-8111-111111111111'
) on conflict (id) do nothing;

insert into public.crew_members (crew_id, user_id, sharing_location, is_dark) values
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', true, false),
  ('33333333-3333-4333-8333-333333333333', '22222222-2222-4222-8222-222222222222', true, false)
on conflict do nothing;

insert into public.locations (user_id, lat, lng) values
  ('11111111-1111-4111-8111-111111111111', 38.7096, -9.1384),
  ('22222222-2222-4222-8222-222222222222', 38.7112, -9.1368)
on conflict (user_id) do nothing;

insert into public.missions (
  id, crew_id, created_by, title, description, category, status, lat, lng,
  scheduled_at, xp_reward, is_secret, completed_at
) values
  (
    '44444444-4444-4444-8444-444444444441',
    '33333333-3333-4333-8333-333333333333',
    '11111111-1111-4111-8111-111111111111',
    'Sundown on the Tiles',
    'Watch the river go copper from the viewpoint. No phones for the first ten minutes.',
    'date_night', 'completed', 38.7098, -9.1476,
    now() - interval '9 days', 150, false, now() - interval '9 days'
  ),
  (
    '44444444-4444-4444-8444-444444444442',
    '33333333-3333-4333-8333-333333333333',
    '22222222-2222-4222-8222-222222222222',
    'After Hours Sugar',
    'Two custard tarts, eaten standing up, then a walk with nowhere to be.',
    'food_run', 'completed', 38.7109, -9.1442,
    date_trunc('day', now()) - interval '1 day' + time '23:42',
    100, false,
    date_trunc('day', now()) - interval '1 day' + time '23:42'
  ),
  (
    '44444444-4444-4444-8444-444444444443',
    '33333333-3333-4333-8333-333333333333',
    '11111111-1111-4111-8111-111111111111',
    'The 28 Line',
    'Ride until the car empties. Get off wherever the city looks unfamiliar.',
    'adventure', 'in_progress', 38.7136, -9.1358,
    now() + interval '1 day', 140, false, null
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    '33333333-3333-4333-8333-333333333333',
    '11111111-1111-4111-8111-111111111111',
    'Letter in the Alfama',
    'Leave a note under the tile you pick. Read it next spring.',
    'memory', 'planned', 38.7124, -9.1302,
    now() + interval '5 days', 90, false, null
  ),
  (
    '44444444-4444-4444-8444-444444444445',
    '33333333-3333-4333-8333-333333333333',
    '22222222-2222-4222-8222-222222222222',
    'Velvet''s Whisper',
    'A door, a password, and a table already booked under a name that is not yours.',
    'surprise', 'planned', 38.7074, -9.1438,
    now() + interval '3 days', 180, true, null
  ),
  (
    '44444444-4444-4444-8444-444444444446',
    '33333333-3333-4333-8333-333333333333',
    '11111111-1111-4111-8111-111111111111',
    'The Crown Gate',
    'Stand in the castle gateway together and check in. The city is the prize.',
    'bucket_list', 'planned', 38.7139, -9.1334,
    now() + interval '12 days', 200, false, null
  )
on conflict (id) do nothing;

insert into public.achievements (crew_id, key) values
  ('33333333-3333-4333-8333-333333333333', 'first_heist'),
  ('33333333-3333-4333-8333-333333333333', 'midnight_run')
on conflict (crew_id, key) do nothing;
