create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._-]{3,32}$'),
  role text not null default 'student' check (role in ('principal', 'teacher', 'student')),
  created_at timestamptz not null default now()
);

create table if not exists public.news_posts (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 180),
  body text not null check (char_length(body) between 1 and 10000),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.news_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.news_posts (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.news_posts
  add column if not exists updated_at timestamptz not null default now();
alter table public.news_comments
  add column if not exists updated_at timestamptz not null default now();

create index if not exists news_posts_created_at_idx on public.news_posts (created_at desc);
create index if not exists news_posts_author_id_idx on public.news_posts (author_id);
create index if not exists news_comments_post_id_created_at_idx on public.news_comments (post_id, created_at);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists news_posts_set_updated_at on public.news_posts;
create trigger news_posts_set_updated_at
  before update on public.news_posts
  for each row execute function public.set_updated_at();

drop trigger if exists news_comments_set_updated_at on public.news_comments;
create trigger news_comments_set_updated_at
  before update on public.news_comments
  for each row execute function public.set_updated_at();

create or replace function public.create_school_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role text;
  assigned_username text;
begin
  assigned_role := coalesce(new.raw_app_meta_data ->> 'role', 'student');
  if assigned_role not in ('principal', 'teacher', 'student') then
    assigned_role := 'student';
  end if;

  assigned_username := lower(regexp_replace(
    coalesce(
      new.raw_user_meta_data ->> 'username',
      split_part(new.email, '@', 1)
    ),
    '[^a-zA-Z0-9._-]',
    '',
    'g'
  ));

  if assigned_username !~ '^[a-z0-9._-]{3,32}$' then
    assigned_username := left(assigned_username, 25) || '_' || substring(new.id::text, 1, 6);
  end if;

  insert into public.profiles (id, username, role)
  values (new.id, assigned_username, assigned_role);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_school_profile on auth.users;
create trigger on_auth_user_created_school_profile
  after insert on auth.users
  for each row execute function public.create_school_profile();

create or replace function public.sync_school_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'role' in ('principal', 'teacher', 'student') then
    update public.profiles
    set role = new.raw_app_meta_data ->> 'role'
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_role_changed on auth.users;
create trigger on_auth_user_role_changed
  after update of raw_app_meta_data on auth.users
  for each row execute function public.sync_school_role();

update public.profiles p
set username = lower(split_part(u.email, '@', 1))
from auth.users u
where p.id = u.id
  and u.email like '%@thinkersacademy.invalid'
  and lower(split_part(u.email, '@', 1)) ~ '^[a-z0-9._-]{3,32}$'
  and p.username <> lower(split_part(u.email, '@', 1))
  and not exists (
    select 1
    from public.profiles existing
    where existing.username = lower(split_part(u.email, '@', 1))
      and existing.id <> p.id
  );

alter table public.profiles enable row level security;
alter table public.news_posts enable row level security;
alter table public.news_comments enable row level security;

grant select on public.profiles, public.news_posts, public.news_comments to authenticated;
grant insert, update, delete on public.news_posts, public.news_comments to authenticated;
grant usage, select on sequence public.news_posts_id_seq, public.news_comments_id_seq to authenticated;
grant select, insert, update, delete
  on public.profiles, public.news_posts, public.news_comments
  to service_role;

drop policy if exists "School members can read profiles" on public.profiles;
create policy "School members can read profiles"
  on public.profiles for select to authenticated
  using (auth.uid() is not null);

drop policy if exists "Users update own profile" on public.profiles;

drop policy if exists "School members can read updates" on public.news_posts;
create policy "School members can read updates"
  on public.news_posts for select to authenticated
  using (auth.uid() is not null);

drop policy if exists "Teachers and principal can publish updates" on public.news_posts;
create policy "Teachers and principal can publish updates"
  on public.news_posts for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('principal', 'teacher')
    )
  );

drop policy if exists "Authors and principal can edit updates" on public.news_posts;
create policy "Authors and principal can edit updates"
  on public.news_posts for update to authenticated
  using (
    author_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'principal'
    )
  )
  with check (
    author_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'principal'
    )
  );

drop policy if exists "Authors and principal can remove updates" on public.news_posts;
create policy "Authors and principal can remove updates"
  on public.news_posts for delete to authenticated
  using (
    author_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'principal'
    )
  );

drop policy if exists "School members can read replies" on public.news_comments;
create policy "School members can read replies"
  on public.news_comments for select to authenticated
  using (auth.uid() is not null);

drop policy if exists "School members can reply" on public.news_comments;
create policy "School members can reply"
  on public.news_comments for insert to authenticated
  with check (author_id = auth.uid());

drop policy if exists "Authors can edit their replies" on public.news_comments;
create policy "Authors can edit their replies"
  on public.news_comments for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

drop policy if exists "Authors and principal can remove replies" on public.news_comments;
create policy "Authors and principal can remove replies"
  on public.news_comments for delete to authenticated
  using (
    author_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'principal'
    )
  );
