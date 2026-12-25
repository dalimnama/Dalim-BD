-- ============================================================
-- Dalim BD — Admin Panel আপডেট (একবার রান করলেই হবে)
-- Supabase Dashboard → SQL Editor → New query → পুরোটা পেস্ট → Run
-- বারবার রান করলেও সমস্যা নেই (idempotent), আগের ডেটা মুছবে না।
-- এতে চালু হবে: /admin প্যানেলের সব ক্ষমতা — সদস্যের role/points
-- বদলানো, ban/unban, কমেন্ট/Q&A/স্টোরি ডিলিট, পোস্ট পিন (featured),
-- ঘোষণা (announcement) আর maintenance mode।
-- ============================================================

-- ---------- সদস্য ban ----------
alter table public.members
  add column if not exists banned boolean not null default false;

create or replace function public.is_banned()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
     where user_id = auth.uid() and banned
  );
$$;
grant execute on function public.is_banned() to anon, authenticated;

-- ---------- সাইট সেটিংস (ঘোষণা + maintenance) ----------
create table if not exists public.site_settings (
  key        text primary key,
  value      text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.site_settings (key, value) values
  ('announcement', ''),
  ('maintenance', 'off')
on conflict (key) do nothing;

alter table public.site_settings enable row level security;
drop policy if exists "dalimbd read settings"  on public.site_settings;
drop policy if exists "dalimbd admin settings" on public.site_settings;
create policy "dalimbd read settings" on public.site_settings
  for select to anon, authenticated using (true);
create policy "dalimbd admin settings" on public.site_settings
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
revoke insert, update, delete on public.site_settings from anon;

-- ---------- প্রোফাইল পাহারা (আপডেট) ----------
-- সাধারণ সদস্য নিজের role/points/banned বদলাতে পারবে না।
-- অ্যাডমিন অন্যের role/points/banned বদলাতে পারবে, কিন্তু নিজের
-- অ্যাডমিন ক্ষমতা সরাতে বা নিজেকে ban করতে পারবে না (lockout রোধ)।
create or replace function public.guard_member_columns()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and current_user = 'authenticated' then
    new.user_id   := old.user_id;
    new.joined_at := old.joined_at;
    if public.is_admin() then
      if old.user_id = auth.uid() then
        new.role   := old.role;
        new.banned := old.banned;
      end if;
    else
      new.role   := old.role;
      new.points := old.points;
      new.banned := old.banned;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists members_guard on public.members;
create trigger members_guard
  before update on public.members
  for each row execute function public.guard_member_columns();

-- অ্যাডমিন যেকোনো সদস্যের প্রোফাইল (role/points/ban) আপডেট করতে পারবে
drop policy if exists "dalimbd admin update members" on public.members;
create policy "dalimbd admin update members" on public.members
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- পোস্ট পাহারা (আপডেট: অ্যাডমিন featured/পিন বদলাতে পারবে) ----------
create or replace function public.guard_post_columns()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and current_user = 'authenticated' then
    new.member_id      := old.member_id;
    new.user_id        := old.user_id;
    new.views          := old.views;
    new.base_likes     := old.base_likes;
    new.points_awarded := old.points_awarded;
    new.created_at     := old.created_at;
    if public.is_admin() then
      -- অ্যাডমিন status আর featured (পিন) বদলাতে পারে,
      -- কিন্তু অন্যের পোস্টের লেখা বদলাতে পারে না।
      if old.user_id is distinct from auth.uid() then
        new.category   := old.category;
        new.title      := old.title;
        new.excerpt    := old.excerpt;
        new.body       := old.body;
        new.thumb_text := old.thumb_text;
        new.gradient   := old.gradient;
        new.image_url  := old.image_url;
      end if;
    else
      new.featured := old.featured;
      if old.status = 'hidden' then
        new.status := 'hidden';
      elsif old.status in ('approved', 'rejected')
            and (new.title is distinct from old.title
                 or new.body is distinct from old.body
                 or new.category is distinct from old.category
                 or new.thumb_text is distinct from old.thumb_text
                 or new.gradient is distinct from old.gradient
                 or new.image_url is distinct from old.image_url) then
        new.status := 'pending';
      else
        new.status := old.status;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_guard on public.posts;
create trigger posts_guard
  before update on public.posts
  for each row execute function public.guard_post_columns();

-- ---------- Ban করা সদস্য পোস্ট/কমেন্ট/Q&A/স্টোরি করতে পারবে না ----------
drop policy if exists "dalimbd insert own" on public.posts;
create policy "dalimbd insert own" on public.posts
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and not public.is_banned()
    and exists (select 1 from public.members m
                 where m.id = member_id and m.user_id = auth.uid())
  );

drop policy if exists "dalimbd insert own" on public.comments;
create policy "dalimbd insert own" on public.comments
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and not public.is_banned()
    and exists (select 1 from public.members m
                 where m.user_id = auth.uid() and m.name = author_name)
    and exists (select 1 from public.posts p
                 where p.id = post_id and p.status = 'approved')
  );

drop policy if exists "dalimbd insert own" on public.questions;
create policy "dalimbd insert own" on public.questions
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and not public.is_banned()
    and exists (select 1 from public.members m
                 where m.id = member_id and m.user_id = auth.uid())
  );

drop policy if exists "dalimbd insert own" on public.answers;
create policy "dalimbd insert own" on public.answers
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and not public.is_banned()
    and exists (select 1 from public.members m
                 where m.user_id = auth.uid() and m.name = author_name)
  );

drop policy if exists "dalimbd insert own" on public.stories;
create policy "dalimbd insert own" on public.stories
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and not public.is_banned()
    and exists (select 1 from public.members m
                 where m.id = member_id and m.user_id = auth.uid())
  );

-- ---------- অ্যাডমিন কমেন্ট/Q&A/স্টোরি ডিলিট করতে পারবে ----------
drop policy if exists "dalimbd delete own"          on public.comments;
drop policy if exists "dalimbd delete own or admin" on public.comments;
create policy "dalimbd delete own or admin" on public.comments
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "dalimbd delete own"          on public.questions;
drop policy if exists "dalimbd delete own or admin" on public.questions;
create policy "dalimbd delete own or admin" on public.questions
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "dalimbd delete own"          on public.answers;
drop policy if exists "dalimbd delete own or admin" on public.answers;
create policy "dalimbd delete own or admin" on public.answers
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "dalimbd delete own"          on public.stories;
drop policy if exists "dalimbd delete own or admin" on public.stories;
create policy "dalimbd delete own or admin" on public.stories
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- শেষ! এখন dalim-bd.vercel.app/admin এ গিয়ে লগইন করলেই প্যানেল পাবেন
-- (নিজের role 'অ্যাডমিন' করা থাকতে হবে)।
