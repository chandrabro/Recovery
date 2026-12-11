-- =====================================================================
-- Recovery Follow-up Assistant — Supabase database (free tier)
-- How to use: Supabase dashboard -> SQL Editor -> New query -> paste ALL of this -> Run.
-- Run it only once on a new project.
-- =====================================================================

create extension if not exists pgcrypto;

create table if not exists branches (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  created_at timestamptz default now()
);

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'pending' check (role in ('pending', 'manager', 'admin')),
  branch_id uuid references branches(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  member_code text unique not null,
  name text not null,
  branch_id uuid references branches(id) on delete cascade,
  phone text,
  center text,
  loan_amount numeric default 0,
  overdue_amount numeric default 0,
  overdue_days int default 0,
  uploaded_at timestamptz default now()
);
create index if not exists members_branch_idx on members(branch_id);

create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  sort_order int not null default 1,
  field text not null,
  qtype text not null default 'text' check (qtype in ('yesno', 'text', 'date', 'amount')),
  text_ne text not null,
  required boolean default true,
  active boolean default true
);

create table if not exists rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  after_field text not null,
  trigger text not null check (trigger in ('keywords', 'answer_no', 'answer_yes', 'promise_less_than_overdue', 'previous_promise_broken', 'overdue_days_over')),
  keywords text,
  value numeric,
  followup_ne text not null,
  category text,
  priority int default 10,
  active boolean default true
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references members(id) on delete set null,
  member_code text,
  member_name text,
  branch_id uuid references branches(id) on delete set null,
  manager_id uuid references profiles(id) on delete set null,
  manager_name text,
  overdue_amount numeric,
  overdue_days int,
  contacted text,
  reason text,
  category text,
  promise_date_text text,
  promise_date date,
  promise_amount numeric,
  next_action text,
  remarks text,
  qa jsonb default '[]'::jsonb,
  extra jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
create index if not exists sessions_member_idx on sessions(member_code, created_at desc);
create index if not exists sessions_branch_idx on sessions(branch_id, created_at desc);

create table if not exists settings (
  key text primary key,
  value text
);
insert into settings (key, value) values ('followup_days', '7') on conflict (key) do nothing;

-- ---------- helper functions ----------
create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.my_branch() returns uuid
language sql security definer stable set search_path = public as $$
  select branch_id from profiles where id = auth.uid() and role in ('manager', 'admin');
$$;

-- New sign-ups get a profile. The FIRST account becomes admin automatically; everyone after is 'pending'.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email),
          case when exists (select 1 from profiles where role = 'admin') then 'pending' else 'admin' end);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- security (row level security) ----------
alter table branches  enable row level security;
alter table profiles  enable row level security;
alter table members   enable row level security;
alter table questions enable row level security;
alter table rules     enable row level security;
alter table sessions  enable row level security;
alter table settings  enable row level security;

create policy "branches read"      on branches  for select to authenticated using (true);
create policy "branches admin"     on branches  for all    to authenticated using (is_admin()) with check (is_admin());

create policy "profiles read"      on profiles  for select to authenticated using (id = auth.uid() or is_admin());
create policy "profiles admin"     on profiles  for update to authenticated using (is_admin()) with check (is_admin());

create policy "members read"       on members   for select to authenticated using (is_admin() or branch_id = my_branch());
create policy "members admin"      on members   for all    to authenticated using (is_admin()) with check (is_admin());

create policy "questions read"     on questions for select to authenticated using (true);
create policy "questions admin"    on questions for all    to authenticated using (is_admin()) with check (is_admin());

create policy "rules read"         on rules     for select to authenticated using (true);
create policy "rules admin"        on rules     for all    to authenticated using (is_admin()) with check (is_admin());

create policy "settings read"      on settings  for select to authenticated using (true);
create policy "settings admin"     on settings  for all    to authenticated using (is_admin()) with check (is_admin());

create policy "sessions read"      on sessions  for select to authenticated
  using (is_admin() or manager_id = auth.uid() or branch_id = my_branch());
create policy "sessions insert"    on sessions  for insert to authenticated
  with check (manager_id = auth.uid() and (is_admin() or branch_id = my_branch()));
create policy "sessions admin"     on sessions  for delete to authenticated using (is_admin());

-- Default questions
insert into questions (sort_order, field, qtype, text_ne, required, active) values
  (1, 'contacted', 'yesno', 'सदस्य {name}, बक्यौता रुपैयाँ {overdue}, {days} दिन नाघेको छ। यो हप्ता उहाँलाई सम्पर्क गर्नुभयो?', true, true),
  (2, 'reason', 'text', '{name} ले किस्ता नतिर्नुको मुख्य कारण के हो?', true, true),
  (3, 'promise_date', 'date', '{name} ले कहिले तिर्छु भन्नुभएको छ?', true, true),
  (4, 'promise_amount', 'amount', 'कति रकम तिर्छु भन्नुभएको छ?', true, true),
  (5, 'next_action', 'text', 'अब असुलीका लागि तपाईंको अर्को कदम के हुन्छ?', true, true),
  (6, 'remarks', 'text', 'यो सदस्यबारे अरू केही भन्नु छ? नभए छैन भन्नुहोस्।', false, true);

-- Default cross-question rules
insert into rules (name, after_field, trigger, keywords, value, followup_ne, category, priority, active) values
  ('Not contacted', 'contacted', 'answer_no', null, null, 'किन सम्पर्क हुन सकेन? अब कहिलेसम्म भेट्नुहुन्छ?', null, 1, true),
  ('Abroad', 'reason', 'keywords', 'विदेश,बिदेश,खाडी,मलेसिया,कतार,दुबई,साउदी,कोरिया,जापान,abroad,foreign,bidesh,malaysia,qatar,dubai', null, 'परिवारमा अहिले किस्ता कसले तिर्छ? विदेशबाट पैसा कहिले पठाउँछ?', 'abroad', 1, true),
  ('Sickness', 'reason', 'keywords', 'बिरामी,बिमारी,अस्पताल,उपचार,रोग,अपरेसन,sick,hospital,treatment,birami', null, 'कसलाई के भएको हो र उपचार कहिलेसम्म चल्छ? परिवारमा अरू आम्दानी छ?', 'sickness', 2, true),
  ('Business loss', 'reason', 'keywords', 'व्यापार,ब्यापार,व्यवसाय,पसल,घाटा,नोक्सान,business,loss,shop,byapar', null, 'व्यवसाय अहिले चलिरहेको छ कि बन्द छ? महिनामा करिब कति आम्दानी हुन्छ?', 'business_loss', 3, true),
  ('Agriculture', 'reason', 'keywords', 'खेती,बाली,धान,मकै,तरकारी,पशु,भैंसी,बाख्रा,farming,crop,harvest', null, 'बाली वा पशु कहिले बिक्री हुन्छ? त्यसपछि कति रकम तिर्न सक्नुहुन्छ?', 'agriculture', 4, true),
  ('Disaster', 'reason', 'keywords', 'बाढी,पहिरो,आगलागी,भूकम्प,flood,landslide,fire,earthquake', null, 'कति क्षति भएको छ? राहत वा बीमा दाबी गरिएको छ?', 'disaster', 4, true),
  ('Death', 'reason', 'keywords', 'मृत्यु,निधन,बित्नुभयो,बिते,death,died,passed away', null, 'बीमा दाबीको प्रक्रिया सुरु भयो? कुन कागजात बाँकी छ?', 'death', 1, true),
  ('Not found', 'reason', 'keywords', 'भेटिएन,भेटिनँ,फरार,हराए,सम्पर्क हुँदैन,फोन उठ्दैन,फोन बन्द,not found,absconded,phone off,missing', null, 'समूहका सदस्य, छिमेकी वा जमानीलाई सोध्नुभयो? अहिले कहाँ छन् भन्ने थाहा छ?', 'not_found', 2, true),
  ('Refused', 'reason', 'keywords', 'तिर्दिन,तिर्दैन,मान्दैन,इन्कार,झगडा,refuse,refused,will not pay', null, 'जमानी र समूहलाई जानकारी दिनुभयो? अब कारबाहीको के तयारी छ?', 'refused', 1, true),
  ('No income', 'reason', 'keywords', 'पैसा छैन,आम्दानी छैन,काम छैन,बेरोजगार,no money,no income,no job,paisa chaina', null, 'परिवारमा अरू कसैको आम्दानी छ? सानो-सानो किस्तामा भए पनि तिर्न सक्नुहुन्छ?', 'no_income', 5, true),
  ('No promise date', 'promise_date', 'answer_no', null, null, 'तिर्ने मिति किन दिन मानेनन्? फेरि कहिले भेटेर कुरा गर्नुहुन्छ?', null, 1, true),
  ('Partial promise', 'promise_amount', 'promise_less_than_overdue', null, null, 'बाँकी रुपैयाँ {remaining} कहिलेसम्म तिर्नुहुन्छ?', null, 1, true),
  ('Broken earlier promise', 'promise_amount', 'previous_promise_broken', null, null, 'पहिले {last_promise_date} सम्ममा रुपैयाँ {last_promise_amount} तिर्ने वाचा गरिएको थियो। त्यो वाचा किन पूरा भएन?', null, 2, true),
  ('Over 90 days', 'next_action', 'overdue_days_over', null, 90, 'यो कर्जा {days} दिन नाघिसक्यो। जमानीलाई पत्र वा कानुनी प्रक्रिया सुरु भयो?', null, 1, true);

