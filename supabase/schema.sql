-- Family Tree: run this once in Supabase  (SQL Editor > New query > paste > Run)
-- Safe to run again, and safe to run on top of the previous version.
--
-- Roles
--   Creator : owns the tree row (family_trees.user_id). Full control, manages Admins.
--   Admin   : a member the Creator promoted (tree_admins). Signs in with that email and opens
--             the Creator's tree. Can add and edit members, but cannot delete anyone (so the Creator
--             and other Admins can't be removed) and cannot change who the Creator is.
--   Member  : just a person record inside the tree data (name, phone, optional email).

-- 1) The tree: one row per Creator holding the whole tree as JSON --------------
create table if not exists public.family_trees (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb       not null default '{"people": {}}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.family_trees add column if not exists creator_name text;
alter table public.family_trees add column if not exists owner_email text;
alter table public.family_trees add column if not exists member_count int not null default 0;
alter table public.family_trees enable row level security;

-- 2) Admins: who (by email) may open and edit a Creator's tree ------------------
create table if not exists public.tree_admins (
  tree_owner uuid not null references auth.users (id) on delete cascade,
  email      text not null check (email = lower(email)),
  person_id  text,
  created_at timestamptz not null default now(),
  primary key (tree_owner, email)
);
create index if not exists tree_admins_email_idx on public.tree_admins (email);
-- role 'admin' = can add/edit; 'viewer' = read-only (any member with an email, or a demoted Admin)
alter table public.tree_admins add column if not exists role text not null default 'admin';
alter table public.tree_admins drop constraint if exists tree_admins_role_check;
alter table public.tree_admins add constraint tree_admins_role_check check (role in ('admin', 'viewer'));
alter table public.tree_admins enable row level security;

-- 3) Helpers ---------------------------------------------------------------------
-- The signed-in user's email, but ONLY if they have confirmed it. This stops someone from
-- signing up with another person's address to claim their Admin access.
create or replace function public.verified_email() returns text
language sql stable security definer set search_path = public, auth as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create or replace function public.is_tree_admin(owner uuid) returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from public.tree_admins a
    where a.tree_owner = owner and a.email = public.verified_email() and a.role = 'admin'
  )
$$;

-- Read access: Admins and View-Only members
create or replace function public.has_tree_access(owner uuid) returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from public.tree_admins a
    where a.tree_owner = owner and a.email = public.verified_email()
  )
$$;

-- 4) Row level security -----------------------------------------------------------
drop policy if exists "own tree: select" on public.family_trees;
drop policy if exists "own tree: insert" on public.family_trees;
drop policy if exists "own tree: update" on public.family_trees;
drop policy if exists "own tree: delete" on public.family_trees;
drop policy if exists "tree: select" on public.family_trees;
drop policy if exists "tree: insert" on public.family_trees;
drop policy if exists "tree: update" on public.family_trees;
drop policy if exists "tree: delete" on public.family_trees;

create policy "tree: select" on public.family_trees
  for select to authenticated using (auth.uid() = user_id or public.has_tree_access(user_id));
create policy "tree: insert" on public.family_trees
  for insert to authenticated with check (auth.uid() = user_id);
create policy "tree: update" on public.family_trees
  for update to authenticated
  using (auth.uid() = user_id or public.is_tree_admin(user_id))
  with check (auth.uid() = user_id or public.is_tree_admin(user_id));
create policy "tree: delete" on public.family_trees
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "admins: select" on public.tree_admins;
drop policy if exists "admins: insert" on public.tree_admins;
drop policy if exists "admins: update" on public.tree_admins;
drop policy if exists "admins: delete" on public.tree_admins;

-- The Creator and the Admins can see the list; only the Creator can change it.
create policy "admins: select" on public.tree_admins
  for select to authenticated
  using (tree_owner = auth.uid() or email = public.verified_email() or public.has_tree_access(tree_owner));
create policy "admins: insert" on public.tree_admins
  for insert to authenticated with check (tree_owner = auth.uid());
create policy "admins: update" on public.tree_admins
  for update to authenticated using (tree_owner = auth.uid()) with check (tree_owner = auth.uid());
create policy "admins: delete" on public.tree_admins
  for delete to authenticated using (tree_owner = auth.uid());

-- 5) Server-side rules for every save ---------------------------------------------
-- Sets updated_at from the server clock (so wrong device clocks can't confuse sync), keeps
-- a few summary columns, and enforces the Admin limits above.
create or replace function public.family_trees_before_write() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare
  creator text;
  people_new jsonb;
begin
  new.updated_at := now();
  people_new := coalesce(new.data -> 'people', '{}'::jsonb);
  creator := new.data ->> 'creatorId';
  new.creator_name := case when creator is null then null else people_new -> creator ->> 'name' end;
  new.owner_email := (select lower(u.email) from auth.users u where u.id = new.user_id);
  new.member_count := (select count(*) from jsonb_object_keys(people_new));

  -- An edit by someone other than the Creator (i.e. an Admin): they may add and edit,
  -- but never delete anyone and never change who the Creator is.
  if tg_op = 'UPDATE' and auth.uid() is not null and auth.uid() <> old.user_id then
    if (new.data ->> 'creatorId') is distinct from (old.data ->> 'creatorId') then
      raise exception 'Admins cannot change the Creator';
    end if;
    if exists (
      select 1 from jsonb_object_keys(coalesce(old.data -> 'people', '{}'::jsonb)) k
      where not (people_new ? k)
    ) then
      raise exception 'Only the Creator can delete members';
    end if;
    -- The Creator's own details are protected (links to relatives may still grow)
    if creator is not null and
       (old.data -> 'people' -> creator) - 'parents' - 'spouses' - 'children' - 'siblings'
         is distinct from (people_new -> creator) - 'parents' - 'spouses' - 'children' - 'siblings' then
      raise exception 'Admins cannot edit the Creator';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists family_trees_touch on public.family_trees;
drop trigger if exists family_trees_write on public.family_trees;
create trigger family_trees_write before insert or update on public.family_trees
  for each row execute function public.family_trees_before_write();

-- Existing trees written before owner_email existed: fill it in (the trigger does the work)
update public.family_trees set data = data where owner_email is null;

-- Profile lookup by email: returns the shareable profile fields of a registered user's own
-- member card (their Creator node). Used to pre-fill the Add/Edit member form.
create or replace function public.lookup_profile(p_email text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'name', p.v ->> 'name', 'gender', p.v ->> 'gender', 'phone', p.v ->> 'phone', 'whatsapp', p.v ->> 'whatsapp',
    'maritalStatus', p.v ->> 'maritalStatus', 'education', p.v ->> 'education', 'occupation', p.v ->> 'occupation',
    'country', p.v ->> 'country', 'city', p.v ->> 'city', 'bloodGroup', p.v ->> 'bloodGroup', 'photo', p.v ->> 'photo',
    'birthDate', p.v ->> 'birthDate'))
  from public.family_trees t, lateral (select t.data -> 'people' -> (t.data ->> 'creatorId') as v) p
  where auth.uid() is not null and t.owner_email = lower(trim(p_email)) and p.v is not null
  limit 1
$$;
revoke all on function public.lookup_profile(text) from public, anon;
grant execute on function public.lookup_profile(text) to authenticated;

-- 6) Realtime, so a change on one device shows up on the others instantly ---------
do $$
begin
  alter publication supabase_realtime add table public.family_trees;
exception when duplicate_object then null;
end $$;

-- 7) Photo storage: public bucket, 3 MB limit, images only ------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 3145728,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = true,
      file_size_limit = 3145728,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

-- Users may only write inside a folder named after their own user id.
drop policy if exists "photos: upload own" on storage.objects;
drop policy if exists "photos: update own" on storage.objects;
drop policy if exists "photos: delete own" on storage.objects;

create policy "photos: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
