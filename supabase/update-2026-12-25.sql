-- ============================================================
-- DalimBD — ২৫ ডিসেম্বর ২০২৬ আপডেট (এক ফাইলেই সব)
--   ১) স্টোরিতে লাইক (story_likes টেবিল)
--   ২) প্রোফাইল ছবি + কভার ছবি (members-এ নতুন কলাম)
-- Supabase Dashboard → SQL Editor → New query → পুরোটা paste → Run
-- একবার চালালেই হবে। বারবার চালালেও ক্ষতি নেই (idempotent),
-- আগের কোনো data মুছবে না।
-- ============================================================

-- ---------- ১) স্টোরির লাইক ----------
create table if not exists public.story_likes (
  story_id   bigint not null references public.stories (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

create index if not exists story_likes_story_id_idx on public.story_likes (story_id);
create index if not exists story_likes_user_id_idx  on public.story_likes (user_id);

alter table public.story_likes enable row level security;

-- লাইকের সংখ্যা সবাই দেখতে পারবে (গেস্টসহ)
drop policy if exists "dalimbd read all" on public.story_likes;
create policy "dalimbd read all" on public.story_likes
  for select to anon, authenticated
  using (true);

-- লাইক শুধু নিজের অ্যাকাউন্ট থেকে, ban থাকলে নয়
drop policy if exists "dalimbd insert own" on public.story_likes;
create policy "dalimbd insert own" on public.story_likes
  for insert to authenticated
  with check (auth.uid() = user_id and not public.is_banned());

-- লাইক সরানো শুধু নিজেরটা (admin চাইলে যেকোনোটা)
drop policy if exists "dalimbd delete own"          on public.story_likes;
drop policy if exists "dalimbd delete own or admin" on public.story_likes;
create policy "dalimbd delete own or admin" on public.story_likes
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

grant select on public.story_likes to anon, authenticated;
grant insert, delete on public.story_likes to authenticated;

-- ---------- ২) প্রোফাইল ছবি + কভার ছবি ----------
alter table public.members add column if not exists avatar_url text;
alter table public.members add column if not exists cover_url  text;

-- নিজের প্রোফাইল শুধু নিজেই বদলাতে পারবে (আগের policy-ই যথেষ্ট,
-- নিশ্চিত হতে আবার বসানো হলো; role/points guard trigger আগের মতোই)
drop policy if exists "dalimbd update own" on public.members;
create policy "dalimbd update own" on public.members
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- শেষ! এখন dalim-bd.vercel.app-এ প্রোফাইলে গিয়ে ছবি/কভার বদলানো
-- যাবে, আর স্টোরি খুলে হার্ট চাপলেই লাইক হবে।
