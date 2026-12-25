// Dalim BD data layer — two modes, same UI, same return shapes:
//
// 1. Supabase mode (shared + real login): when VITE_SUPABASE_URL and
//    VITE_SUPABASE_ANON_KEY are set at build time (Vercel env vars),
//    posts / comments / likes / questions / stories live in Supabase
//    Postgres and are the same for every visitor. Browsing is public,
//    but posting / commenting / liking requires a Supabase Auth account
//    (email+password, optional Google), and Row Level Security in
//    supabase/schema.sql lets each user edit/delete only their own
//    posts and comments. Posts need admin approval: a non-admin's
//    post starts 'pending' (hidden from everyone except the author
//    and admins, enforced by RLS + a database trigger), an admin's
//    own post goes live immediately, and admins can approve/reject/
//    hide/unhide/delete any post. Q&A questions need no approval.
//    Setup steps are in README.md.
// 2. DEMO mode (fallback): when the keys are absent, everything works
//    in the visitor's own browser (localStorage) as the demo admin,
//    seeded with the starter members/posts below. The UI labels this
//    clearly as demo mode — data is NOT shared and there is no login.
//
// Personal things (saved posts, following, notifications) stay in the
// visitor's browser, kept separate per logged-in account.

import type { Session, SupabaseClient, User } from "@supabase/supabase-js";

export type ApiResponse<T, K extends keyof T> = T[K] extends (
  ...args: never[]
) => Promise<infer R>
  ? R
  : never;

type Member = {
  id: number; userId?: string | null; name: string; username: string;
  role: string; bio: string; color: string; points: number; joinedAt: string;
  banned?: boolean;
  avatarUrl?: string | null; coverUrl?: string | null;
};
export type SiteSettings = { announcement: string; maintenance: boolean };
export type PostStatus = "pending" | "approved" | "rejected" | "hidden";
type Post = {
  id: number; memberId: number; userId?: string | null; category: string;
  title: string; excerpt: string; body: string; thumbText: string;
  gradient: string; imageUrl: string | null; views: number;
  baseLikes: number; featured: boolean; createdAt: string;
  status?: PostStatus;
};
type Comment = {
  id: number; postId: number; userId?: string | null;
  authorName: string; body: string; createdAt: string;
};
type Question = {
  id: number; memberId: number; userId?: string | null; title: string;
  category: string; baseVotes: number; views: number; createdAt: string;
};
type Answer = {
  id: number; questionId: number; userId?: string | null;
  authorName: string; body: string; createdAt: string;
};
type Story = {
  id: number; memberId: number; userId?: string | null; text: string;
  gradient: string; imageUrl: string | null; createdAt: string;
  baseLikes?: number;
};
type Notification = { id: number; kind: string; title: string; body: string; postId: number | null; isRead: boolean; createdAt: string };

type Db = {
  members: Member[]; posts: Post[]; comments: Comment[];
  questions: Question[]; answers: Answer[]; stories: Story[];
  notifications: Notification[];
  likedPosts: number[]; savedPosts: number[]; votedQuestions: number[];
  likedComments: number[]; likedStories?: number[]; following: string[]; nextId: number;
  myMemberId: number | null;
  settings?: SiteSettings;
};

const KEY = "dalimbd-db-v1";
const CATEGORIES = [
  "Technology Updates", "Android Tips", "Facebook tricks", "Online Earning",
  "Youtube", "Tools", "LifeStyle", "Guidelines", "Programming",
  "Internet Offers", "Android Custom Rom", "Apps review", "Blogger", "Windows PC",
];

// ---------------------------------------------------------------------
// Supabase client + Auth (email/password, optional Google OAuth).
// In demo mode (no keys) there is no client and no login at all.
// ---------------------------------------------------------------------

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
export const supabaseEnabled = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes("YOUR-PROJECT"),
);
export const demoMode = !supabaseEnabled;

// Warm the connection to Supabase before the first REST query fires,
// so DNS + TLS do not sit in front of the home feed on mobile.
if (supabaseEnabled && typeof document !== "undefined") {
  const link = document.createElement("link");
  link.rel = "preconnect";
  link.href = SUPABASE_URL;
  link.crossOrigin = "anonymous";
  document.head.appendChild(link);
}

// The Supabase JS client is only needed for auth — all data goes
// through plain REST fetch below. It is a heavy library, so it loads
// lazily: a logged-out visitor with no stored session never downloads
// it at all, and everyone else fetches it in parallel with first paint
// instead of blocking on it.
let supabaseClient: SupabaseClient | null = null;
let supabasePromise: Promise<SupabaseClient> | null = null;
function loadSupabase(): Promise<SupabaseClient> {
  if (supabaseClient) return Promise.resolve(supabaseClient);
  supabasePromise ??= import("@supabase/supabase-js").then(({ createClient }) => {
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      // Defer: calling Supabase APIs inside this callback can deadlock.
      window.setTimeout(() => { void applySession(session).catch(() => emitAuth()); }, 0);
    });
    return supabaseClient;
  });
  return supabasePromise;
}
// True when this browser may already hold a session (or is returning
// from an email/OAuth link) — only then is the auth client needed on
// first load.
function mayHaveSession(): boolean {
  try {
    if (/access_token=|refresh_token=|type=(recovery|signup|magiclink|invite)/.test(window.location.hash)) return true;
    if (new URLSearchParams(window.location.search).has("code")) return true;
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && /^sb-.*-auth-token$/.test(key)) return true;
    }
  } catch { /* storage unavailable — treat as logged out */ }
  return false;
}

export type AuthProfile = Member & {
  postCount: number; followers: number; following: boolean; isMe: boolean;
  isAdmin: boolean;
};
export const isAdminRole = (role: string) => role === "অ্যাডমিন";
export type AuthState = {
  mode: "demo" | "supabase";
  loading: boolean;
  user: { id: string; email: string } | null;
  profile: AuthProfile | null;
};

// The stored session's access token, read synchronously so the first
// REST queries can go out immediately (with the right RLS identity)
// instead of waiting for the auth library to download and restore.
// The library still loads in the background to refresh the token.
function storedAccessToken(): { token: string; uid: string } | null {
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !/^sb-.*-auth-token$/.test(key)) continue;
      const raw = JSON.parse(window.localStorage.getItem(key) ?? "null") as
        | { access_token?: string; expires_at?: number; user?: { id?: string };
            currentSession?: { access_token?: string; expires_at?: number; user?: { id?: string } } }
        | null;
      const sess = raw?.currentSession ?? raw;
      const token = sess?.access_token;
      if (!token) continue;
      if (sess?.expires_at && sess.expires_at * 1000 < Date.now() + 10_000) continue;
      let uid = sess?.user?.id ?? "";
      if (!uid) {
        const payload = JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) as { sub?: string };
        uid = payload.sub ?? "";
      }
      if (uid) return { token, uid };
    }
  } catch { /* storage unavailable — anonymous first paint */ }
  return null;
}
const earlySession = typeof window !== "undefined" && supabaseEnabled ? storedAccessToken() : null;
export const earlyUid = (): string | null => earlySession?.uid ?? null;

let authState: AuthState = {
  mode: demoMode ? "demo" : "supabase", loading: supabaseEnabled,
  user: null, profile: null,
};
let currentSession: Session | null = null;
let myProfileCache: Member | null = null;
const authListeners = new Set<(s: AuthState) => void>();
function emitAuth() { authListeners.forEach((cb) => cb(authState)); }
export function subscribeAuth(cb: (s: AuthState) => void): () => void {
  authListeners.add(cb);
  return () => { authListeners.delete(cb); };
}
const currentUid = () => currentSession?.user.id ?? null;

const PROFILE_COLORS = ["#6d28d9", "#2563eb", "#db2777", "#059669", "#ea580c", "#0891b2", "#7c3aed", "#0d9488"];
export function sanitizeUsername(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);
  return cleaned.length >= 3 ? cleaned : `user${cleaned}`.slice(0, 20);
}

// The schema's signup trigger normally creates the profile row; this is
// the safety net for accounts created before the trigger existed, or
// when the chosen username was already taken.
async function ensureProfile(user: User): Promise<Member> {
  if (myProfileCache && myProfileCache.userId === user.id) return myProfileCache;
  const rows = await sbGetLight<MemberRow[]>(
    `members?user_id=eq.${user.id}&select=${MEMBER_COLS}&limit=1`,
    `members?user_id=eq.${user.id}&select=*&limit=1`,
  );
  if (rows[0]) { myProfileCache = toMember(rows[0]); return myProfileCache; }
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name = String(meta.name ?? meta.full_name ?? "").trim()
    || (user.email ?? "সদস্য").split("@")[0]!;
  const base = sanitizeUsername(
    String(meta.username ?? (user.email ?? "user").split("@")[0]!),
  );
  const color = PROFILE_COLORS[
    [...user.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % PROFILE_COLORS.length
  ]!;
  for (const username of [base, `${base.slice(0, 15)}_${user.id.slice(0, 4)}`]) {
    try {
      const row = await sbInsert<MemberRow>("members", {
        user_id: user.id, name, username, role: "সদস্য", bio: "", color, points: 0,
      });
      myProfileCache = toMember(row);
      return myProfileCache;
    } catch {
      const again = await sbGet<MemberRow[]>(
        `members?user_id=eq.${user.id}&select=*&limit=1`,
      );
      if (again[0]) { myProfileCache = toMember(again[0]); return myProfileCache; }
      // otherwise the username was taken — retry with the suffixed one
    }
  }
  throw new Error("প্রোফাইল তৈরি করা যায়নি — আবার লগইন করে চেষ্টা করুন");
}

async function applySession(session: Session | null): Promise<AuthState> {
  currentSession = session;
  const prev = authState;
  if (!session) {
    myProfileCache = null;
    authState = { mode: "supabase", loading: false, user: null, profile: null };
  } else {
    const profile = await ensureProfile(session.user);
    authState = {
      mode: "supabase", loading: false,
      user: { id: session.user.id, email: session.user.email ?? "" },
      profile: { ...profile, postCount: 0, followers: 0, following: false, isMe: true, isAdmin: isAdminRole(profile.role) },
    };
  }
  // getHome()/getPost() call getAuthState() on every refetch; only
  // notify listeners when the identity actually changed, otherwise
  // the listener's invalidate() would refetch in an endless loop.
  const sig = (a: AuthState) => JSON.stringify([
    a.loading, a.user?.id ?? null, a.user?.email ?? null,
    a.profile?.id ?? null, a.profile?.name ?? null,
    a.profile?.username ?? null, a.profile?.role ?? null,
    a.profile?.bio ?? null, a.profile?.color ?? null,
  ]);
  if (sig(prev) !== sig(authState)) emitAuth();
  return authState;
}

export async function getAuthState(): Promise<AuthState> {
  if (demoMode) {
    const db = load();
    authState = {
      mode: "demo", loading: false, user: null,
      profile: memberOut(db, me(db)) as AuthProfile,
    };
    return authState;
  }
  // Logged-out visitor: no stored session, nothing to restore — skip
  // downloading the auth library entirely.
  if (!supabaseClient && !currentSession && !mayHaveSession()) {
    return applySession(null);
  }
  const supabase = await loadSupabase();
  const { data } = await supabase.auth.getSession();
  return applySession(data.session);
}

function authErrorBn(message: string): Error {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return new Error("ইমেইল বা পাসওয়ার্ড ভুল হয়েছে");
  if (m.includes("already registered") || m.includes("already exists")) return new Error("এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে — লগইন করুন");
  if (m.includes("email not confirmed")) return new Error("আগে ইমেইলে পাঠানো লিংকে ক্লিক করে অ্যাকাউন্ট নিশ্চিত করুন");
  if (m.includes("password")) return new Error("পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে");
  if (m.includes("rate limit") || m.includes("too many")) return new Error("অনেকবার চেষ্টা হয়েছে — কিছুক্ষণ পরে আবার চেষ্টা করুন");
  return new Error(message);
}

export async function signIn(email: string, password: string): Promise<AuthState> {
  if (demoMode) throw new Error("ডেমো মোডে লগইন নেই — Supabase key বসালে লগইন চালু হবে");
  const supabase = await loadSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw authErrorBn(error.message);
  return applySession(data.session);
}

/** Returns needsEmailConfirm=true when Supabase asks to verify by email. */
export async function signUp(args: {
  name: string; username: string; email: string; password: string;
}): Promise<{ needsEmailConfirm: boolean }> {
  if (demoMode) throw new Error("ডেমো মোডে সাইনআপ নেই — Supabase key বসালে চালু হবে");
  const supabase = await loadSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: args.email, password: args.password,
    options: {
      data: { name: args.name, username: sanitizeUsername(args.username) },
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) throw authErrorBn(error.message);
  if (data.session) { await applySession(data.session); return { needsEmailConfirm: false }; }
  return { needsEmailConfirm: true };
}

export async function signInWithGoogle(): Promise<void> {
  if (demoMode) throw new Error("ডেমো মোডে লগইন নেই");
  const supabase = await loadSupabase();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin },
  });
  if (error) throw authErrorBn(error.message);
}

export async function resetPassword(email: string): Promise<void> {
  if (demoMode) throw new Error("ডেমো মোডে পাসওয়ার্ড রিসেট নেই");
  const supabase = await loadSupabase();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) throw authErrorBn(error.message);
}

export async function signOut(): Promise<void> {
  if (demoMode) return;
  clearHomeCache();
  const supabase = await loadSupabase();
  await supabase.auth.signOut();
  await applySession(null);
}

async function requireProfile(): Promise<Member> {
  if (demoMode) throw new Error("ডেমো মোড");
  if (!currentSession) {
    const supabase = await loadSupabase();
    const { data } = await supabase.auth.getSession();
    if (data.session) await applySession(data.session);
  }
  if (!currentSession) throw new Error("আগে লগইন করুন");
  return ensureProfile(currentSession.user);
}

function seed(): Db {
  const now = Date.now();
  const h = 3600_000;
  const iso = (hoursAgo: number) => new Date(now - hoursAgo * h).toISOString();
  const members: Member[] = [
    { name: "Dalim Chandra Nama", username: "dalim", role: "অ্যাডমিন", bio: "AI Automation Specialist — n8n, AI Agents আর ওয়ার্কফ্লো অটোমেশন নিয়ে কাজ করি। Brizon AI-এর প্রতিষ্ঠাতা।", color: "#6d28d9", points: 1250 },
    { name: "রাকিব হাসান", username: "rakib", role: "মডারেটর", bio: "Android টিপস আর কাস্টম রম নিয়ে লিখি।", color: "#2563eb", points: 980 },
    { name: "তানজিলা আক্তার", username: "tanjila", role: "টপ কন্ট্রিবিউটর", bio: "Facebook আর YouTube গ্রোথ নিয়ে গাইড লিখি।", color: "#db2777", points: 860 },
    { name: "সাকিব রহমান", username: "sakib", role: "সদস্য", bio: "প্রোগ্রামিং শিখছি, প্রতিদিন নতুন কিছু শেয়ার করি।", color: "#059669", points: 540 },
    { name: "মেহেদী হাসান", username: "mehedi", role: "সদস্য", bio: "ইন্টারনেট অফার আর মোবাইল রিভিউ।", color: "#ea580c", points: 430 },
    { name: "নুসরাত জাহান", username: "nusrat", role: "সদস্য", bio: "অনলাইন আর্নিং আর ফ্রিল্যান্সিং টিপস।", color: "#0891b2", points: 390 },
  ].map((m, i) => ({ ...m, id: i + 1, joinedAt: iso(400 * 24) }));

  // memberIdx, category, title, thumbText, gradient, views, likes, featured, hoursAgo
  const postSeed: Array<[number, string, string, string, string, number, number, boolean, number]> = [
    [0, "Technology Updates", "AI দিয়ে প্রতিদিনের কাজ অটোমেশন করুন — n8n দিয়ে শুরু করার সহজ গাইড", "AI অটোমেশন গাইড", "violet", 342, 87, true, 2],
    [1, "Android Tips", "ফোন স্লো হয়ে গেছে? এই ৭টি সেটিংস বদলালেই আবার ফাস্ট হবে", "ফোন ফাস্ট করুন", "blue", 518, 64, true, 4],
    [2, "Facebook tricks", "Facebook পেজের রিচ কমে গেছে? আসল কারণ আর সমাধান জানুন", "পেজের রিচ বাড়ান", "pink", 764, 92, true, 6],
    [5, "Online Earning", "মোবাইল দিয়েই ফ্রিল্যান্সিং শুরু — প্রথম ক্লায়েন্ট পাওয়ার রোডম্যাপ", "মোবাইলে আয়", "green", 429, 55, true, 9],
    [2, "Youtube", "YouTube চ্যানেল গ্রো করার ১০টি প্রমাণিত উপায় নতুনদের জন্য", "YouTube গ্রোথ", "red", 891, 110, true, 13],
    [3, "Programming", "প্রোগ্রামিং শেখা শুরু করবেন কীভাবে? বাংলাদেশি শিক্ষার্থীদের জন্য গাইড", "কোডিং শুরু করুন", "teal", 386, 48, true, 18],
    [4, "Internet Offers", "সব অপারেটরের সেরা ইন্টারনেট অফার একসাথে — কোনটা আপনার জন্য ভালো?", "ইন্টারনেট অফার", "orange", 655, 41, false, 22],
    [1, "Android Custom Rom", "কাস্টম রম কী, কেন ব্যবহার করবেন — নতুনদের সম্পূর্ণ ধারণা", "Custom Rom", "indigo", 274, 33, false, 28],
    [3, "Tools", "ছাত্রদের জন্য ১৫টি ফ্রি টুল — পড়াশোনা হবে অনেক সহজ", "ফ্রি টুলস", "cyan", 312, 39, false, 34],
    [5, "Blogger", "ফ্রিতে নিজের ব্লগ ওয়েবসাইট বানান — ধাপে ধাপে সম্পূর্ণ টিউটোরিয়াল", "ব্লগ বানান ফ্রিতে", "amber", 447, 52, false, 41],
    [4, "Apps review", "এই ৫টি অ্যাপ আপনার ফোনে থাকা উচিত — রিভিউসহ বিস্তারিত", "সেরা ৫ অ্যাপ", "purple", 298, 27, false, 49],
    [0, "Guidelines", "কমিউনিটির নিয়মকানুন — ভালো পোস্ট করার আগে যা জানা জরুরি", "কমিউনিটি গাইডলাইন", "slate", 1204, 143, false, 72],
    [2, "LifeStyle", "প্রতিদিন সকালে ৩০ মিনিটের রুটিন যেভাবে আপনার দিন বদলে দেবে", "সকালের রুটিন", "rose", 231, 31, false, 80],
    [1, "Windows PC", "Windows PC স্লো? স্টার্টআপ অ্যাপ বন্ধ করে গতি বাড়ান সহজে", "PC ফাস্ট করুন", "sky", 356, 44, false, 96],
  ];
  const posts: Post[] = postSeed.map(([mi, category, title, thumbText, gradient, views, likes, featured, hoursAgo], i) => ({
    id: i + 1, memberId: mi + 1, category, title, thumbText, gradient, views,
    baseLikes: likes, featured, imageUrl: null, createdAt: iso(hoursAgo), status: "approved" as PostStatus,
    excerpt: `আসসালামু আলাইকুম। আজকের পোস্টে বিস্তারিত জানব — ${title}। ধাপে ধাপে সহজ ভাষায় সম্পূর্ণ গাইড…`,
    body: `আসসালামু আলাইকুম সবাইকে। আজকের পোস্টে আমরা বিস্তারিত জানব — ${title}।\n\nপ্রথমে মূল বিষয়টা বুঝে নিই। অনেকেই এই জায়গায় এসে আটকে যান, কারণ সঠিক ধাপগুলো জানা থাকে না। এই গাইডে প্রতিটি ধাপ সহজ ভাষায়, একটার পর একটা সাজিয়ে দেওয়া হয়েছে যাতে নতুনরাও সহজে অনুসরণ করতে পারেন।\n\nধাপ ১: শুরু করার আগে প্রয়োজনীয় সবকিছু গুছিয়ে নিন। ধাপ ২: নির্দেশনাগুলো একে একে অনুসরণ করুন, তাড়াহুড়া করবেন না। ধাপ ৩: কোনো জায়গায় আটকে গেলে নিচে কমেন্টে জানান, কমিউনিটির সবাই সাহায্য করবে।\n\nআশা করি পোস্টটি আপনাদের কাজে লাগবে। ভালো লাগলে লাইক দিন, আর আপনার অভিজ্ঞতা কমেন্টে শেয়ার করুন। ধন্যবাদ সবাইকে!`,
  }));

  const comments: Comment[] = [
    [1, "রাকিব হাসান", "খুবই কাজের পোস্ট ভাই, n8n দিয়ে আমারও অটোমেশন শেখা শুরু হয়েছে। ধন্যবাদ!", 1],
    [1, "নুসরাত জাহান", "পরের পর্বে WhatsApp অটোমেশন নিয়ে লিখলে ভালো হয়।", 1],
    [3, "মেহেদী হাসান", "আমার পেজের রিচ সত্যিই বেড়েছে এই টিপসগুলো মেনে।", 3],
    [5, "সাকিব রহমান", "থাম্বনেইল নিয়ে আলাদা পোস্ট চাই।", 5],
    [12, "তানজিলা আক্তার", "নতুন সবার এই গাইডলাইন পড়া উচিত।", 20],
  ].map(([postId, authorName, body, hoursAgo], i) => ({
    id: i + 1, postId: postId as number, authorName: authorName as string,
    body: body as string, createdAt: iso(hoursAgo as number),
  }));

  const questions: Question[] = ([
    [4, "হোস্টিং কেনার আগে কোন বিষয়গুলো দেখা উচিত?", "General Discussion", 4, 38, 5],
    [5, "একটা ফেসবুক পেজের অ্যাডমিনদের লিস্ট বের করা যাবে কি?", "Tips & Tricks", 2, 51, 11],
    [6, "ফ্রিল্যান্সিংয়ে প্রথম অর্ডার পেতে কতদিন লাগতে পারে?", "General Discussion", 7, 96, 26],
    [2, "Android ফোনে ব্যাটারি ব্যাকআপ বাড়ানোর সেরা উপায় কী?", "Tips & Tricks", 5, 73, 40],
    [3, "YouTube-এ কপিরাইট স্ট্রাইক এলে কী করণীয়?", "General Discussion", 3, 44, 55],
    [1, "n8n শেখার জন্য কোন রিসোর্সগুলো সবচেয়ে ভালো হবে?", "Programming", 9, 128, 70],
  ] as Array<[number, string, string, number, number, number]>).map(
    ([memberId, title, category, baseVotes, views, hoursAgo], i) => ({
      id: i + 1, memberId, title, category, baseVotes, views, createdAt: iso(hoursAgo),
    }),
  );

  const answers: Answer[] = [
    { id: 1, questionId: 1, authorName: "Dalim Chandra Nama", body: "আপটাইম, সাপোর্ট আর ব্যাকআপ সুবিধা — এই তিনটা আগে দেখুন। দাম পরে।", createdAt: iso(4) },
    { id: 2, questionId: 6, authorName: "রাকিব হাসান", body: "অফিসিয়াল ডকুমেন্টেশন দিয়ে শুরু করুন, তারপর ছোট ছোট প্রজেক্ট বানান।", createdAt: iso(60) },
    { id: 3, questionId: 3, authorName: "তানজিলা আক্তার", body: "প্রোফাইল ভালো করে সাজালে ২-৪ সপ্তাহেই প্রথম অর্ডার আসতে পারে। ধৈর্য রাখুন।", createdAt: iso(20) },
  ];

  const stories: Story[] = ([
    [1, "আজ নতুন AI অটোমেশন ওয়ার্কফ্লো বানালাম!", "violet", 1],
    [2, "Android 15 আপডেট এসেছে, দেখেছেন?", "blue", 2],
    [3, "পেজের রিচ আজ রেকর্ড ছুঁয়েছে", "pink", 3],
    [4, "আজ প্রথম প্রোগ্রাম রান করলাম", "teal", 5],
    [5, "নতুন ইন্টারনেট অফার চেক করুন", "orange", 7],
    [6, "ফ্রিল্যান্সিং টিপস আসছে আজ রাতে", "green", 9],
  ] as Array<[number, string, string, number]>).map(([memberId, text, gradient, hoursAgo], i) => ({
    id: i + 1, memberId, text, gradient, imageUrl: null, createdAt: iso(hoursAgo),
  }));

  return {
    members, posts, comments, questions, answers, stories,
    notifications: [], likedPosts: [], savedPosts: [], votedQuestions: [],
    likedComments: [], following: [], nextId: 1000, myMemberId: 1,
  };
}

let cache: Db | null = null;
function load(): Db {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      cache = JSON.parse(raw) as Db;
      if (cache.myMemberId === undefined) cache.myMemberId = 1; // older demo data
      cache.posts.forEach((p) => { if (!p.status) p.status = "approved"; });
      if (!cache.settings) cache.settings = { announcement: "", maintenance: false };
      if (!cache.likedStories) cache.likedStories = [];
      return cache;
    }
  } catch { /* fall through to seed */ }
  cache = seed();
  save();
  return cache;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* storage full/blocked */ }
}
const nid = (db: Db) => db.nextId++;
const nowIso = () => new Date().toISOString();
const me = (db: Db) => db.members.find((m) => m.username === "dalim") ?? db.members[0]!;

function memberOut(db: Db, m: Member) {
  return {
    ...m,
    avatarUrl: m.avatarUrl ?? null,
    coverUrl: m.coverUrl ?? null,
    banned: Boolean(m.banned),
    userId: m.userId ?? null,
    isMe: db.myMemberId !== null && m.id === db.myMemberId,
    isAdmin: isAdminRole(m.role),
    postCount: db.posts.filter((p) => p.memberId === m.id && (p.status ?? "approved") === "approved").length,
    followers: db.following.includes(m.username) ? 1 : 0,
    following: db.following.includes(m.username),
  };
}
function postOut(db: Db, p: Post) {
  const author = db.members.find((m) => m.id === p.memberId) ?? me(db);
  return {
    id: p.id, category: p.category, title: p.title, excerpt: p.excerpt,
    body: p.body, thumbText: p.thumbText, gradient: p.gradient,
    imageUrl: p.imageUrl, views: p.views,
    likes: p.baseLikes + (db.likedPosts.includes(p.id) ? 1 : 0),
    liked: db.likedPosts.includes(p.id),
    saved: db.savedPosts.includes(p.id),
    featured: p.featured,
    status: (p.status ?? "approved") as PostStatus,
    isMine: db.myMemberId !== null && p.memberId === db.myMemberId,
    commentCount: db.comments.filter((c) => c.postId === p.id).length,
    createdAt: p.createdAt, author: memberOut(db, author),
  };
}
type PostOut = ReturnType<typeof postOut>;
// Stories live for 24 hours on the home feed (Facebook-style); the
// admin panel still lists every story ever posted.
const STORY_TTL_MS = 24 * 3600 * 1000;
const storyFresh = (createdAt: string) =>
  Date.now() - new Date(createdAt).getTime() < STORY_TTL_MS;
function storyOut(db: Db, s: Story, byId: Map<number, ReturnType<typeof memberOut>>) {
  const liked = (db.likedStories ?? []).includes(s.id);
  return {
    id: s.id, text: s.text, gradient: s.gradient, imageUrl: s.imageUrl,
    createdAt: s.createdAt,
    likes: (s.baseLikes ?? 0) + (liked ? 1 : 0),
    liked,
    isMine: db.myMemberId !== null && s.memberId === db.myMemberId,
    author: byId.get(s.memberId) ?? memberOut(db, me(db)),
  };
}
export type AdminData = {
  counts: {
    members: number; postsApproved: number; postsPending: number;
    postsHidden: number; postsRejected: number; comments: number;
    questions: number; answers: number; stories: number; banned: number;
  };
  members: Array<Member & { postCount: number; banned: boolean }>;
  posts: PostOut[];
  comments: Array<{ id: number; postId: number; postTitle: string; authorName: string; body: string; createdAt: string }>;
  questions: Array<{ id: number; title: string; category: string; authorName: string; answerCount: number; createdAt: string }>;
  answers: Array<{ id: number; questionId: number; questionTitle: string; authorName: string; body: string; createdAt: string }>;
  stories: Array<{ id: number; text: string; gradient: string; imageUrl: string | null; authorName: string; createdAt: string }>;
  settings: SiteSettings;
};
const BANNED_MSG = "আপনার অ্যাকাউন্ট নিষিদ্ধ (banned) করা হয়েছে — পোস্ট, কমেন্ট বা প্রশ্ন করা যাবে না। অ্যাডমিনের সাথে যোগাযোগ করুন।";

function notify(db: Db, kind: string, title: string, body = "", postId: number | null = null) {
  db.notifications.unshift({ id: nid(db), kind, title, body, postId, isRead: false, createdAt: nowIso() });
}
type ImageIn = { dataBase64: string; mimeType: string };
const imageUrl = (image?: ImageIn) =>
  image ? `data:${image.mimeType};base64,${image.dataBase64}` : null;
const toggle = (list: number[], id: number) => {
  const i = list.indexOf(id);
  if (i >= 0) { list.splice(i, 1); return false; }
  list.push(id); return true;
};

// Count a post view once per browser session, so auto-refresh and
// window-focus refetches do not inflate the view counter.
const viewedThisSession = new Set<number>();

const localApi = {
  async getHome(_args: Record<string, never>) {
    const db = load();
    const sorted = [...db.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const posts = sorted
      .filter((p) => (p.status ?? "approved") === "approved")
      .sort((a, b) => Number(b.featured) - Number(a.featured))
      .map((p) => postOut(db, p));
    const myPosts = sorted
      .filter((p) => db.myMemberId !== null && p.memberId === db.myMemberId)
      .map((p) => postOut(db, p));
    const byStatus = (st: PostStatus) => sorted
      .filter((p) => (p.status ?? "approved") === st)
      .map((p) => postOut(db, p));
    const members = [...db.members]
      .sort((a, b) => b.points - a.points)
      .map((m) => memberOut(db, m));
    const byId = new Map(members.map((m) => [m.id, m]));
    return {
      posts,
      myPosts,
      pendingPosts: byStatus("pending"),
      hiddenPosts: byStatus("hidden"),
      rejectedPosts: byStatus("rejected"),
      featured: posts.filter((p) => p.featured).slice(0, 6),
      mostLiked: [...posts].sort((a, b) => b.likes - a.likes).slice(0, 3),
      questions: [...db.questions]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((q) => ({
          id: q.id, title: q.title, category: q.category,
          votes: q.baseVotes + (db.votedQuestions.includes(q.id) ? 1 : 0),
          voted: db.votedQuestions.includes(q.id), views: q.views,
          answerCount: db.answers.filter((a) => a.questionId === q.id).length,
          createdAt: q.createdAt,
          author: byId.get(q.memberId) ?? memberOut(db, me(db)),
        })),
      stories: [...db.stories]
        .filter((s) => storyFresh(s.createdAt))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .slice(-60)
        .map((s) => storyOut(db, s, byId)),
      categories: CATEGORIES.map((name) => ({
        name, count: db.posts.filter((p) => p.category === name && (p.status ?? "approved") === "approved").length,
      })),
      members,
      stats: {
        posts: posts.length, members: db.members.length,
        questions: db.questions.length, comments: db.comments.length,
      },
      notifications: db.notifications.slice(0, 30),
      unreadCount: db.notifications.filter((n) => !n.isRead).length,
      me: memberOut(db, me(db)) as AuthProfile | null,
      announcement: db.settings?.announcement ?? "",
      maintenance: Boolean(db.settings?.maintenance),
    };
  },

  async getMemberCover(args: { username: string }) {
    const db = load();
    const m = db.members.find((x) => x.username === args.username);
    return { coverUrl: m?.coverUrl ?? null };
  },

  async getPost(args: { id: number }) {
    const db = load();
    const post = db.posts.find((p) => p.id === args.id);
    if (post && !viewedThisSession.has(post.id)) {
      viewedThisSession.add(post.id);
      post.views += 1; save();
    }
    return {
      post: post ? postOut(db, post) : null,
      comments: db.comments
        .filter((c) => c.postId === args.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((c) => ({
          ...c,
          userId: c.userId ?? null,
          isMine: c.userId === "demo" || c.authorName === me(db).name,
          likes: db.likedComments.includes(c.id) ? 1 : 0,
          liked: db.likedComments.includes(c.id),
        })),
    };
  },

  async toggleLike(args: { postId: number }) {
    const db = load();
    const liked = toggle(db.likedPosts, args.postId);
    save();
    return { liked };
  },
  async toggleSave(args: { postId: number }) {
    const db = load();
    const saved = toggle(db.savedPosts, args.postId);
    save();
    return { saved };
  },
  async addComment(args: { postId: number; body: string }) {
    const db = load();
    const id = nid(db);
    db.comments.push({ id, postId: args.postId, userId: "demo", authorName: me(db).name, body: args.body, createdAt: nowIso() });
    notify(db, "comment", "আপনি একটি পোস্টে কমেন্ট করেছেন", args.body.slice(0, 90), args.postId);
    save();
    return { id };
  },
  async createPost(args: {
    title: string; category: string; body: string;
    thumbText?: string; gradient?: string; image?: ImageIn;
  }) {
    const db = load();
    const id = nid(db);
    db.posts.unshift({
      id, memberId: me(db).id, userId: "demo", category: args.category, title: args.title,
      excerpt: args.body.replace(/\s+/g, " ").slice(0, 140), body: args.body,
      thumbText: args.thumbText ?? "", gradient: args.gradient ?? "violet",
      imageUrl: imageUrl(args.image), views: 0, baseLikes: 0,
      featured: false, createdAt: nowIso(), status: "approved" as PostStatus,
    });
    me(db).points += 20;
    notify(db, "post", "আপনার পোস্ট প্রকাশিত হয়েছে", args.title, id);
    save();
    return { id, status: "approved" as PostStatus };
  },
  async askQuestion(args: { title: string; category?: string }) {
    const db = load();
    const id = nid(db);
    db.questions.unshift({
      id, memberId: me(db).id, userId: "demo", title: args.title,
      category: args.category ?? "General Discussion",
      baseVotes: 0, views: 0, createdAt: nowIso(),
    });
    notify(db, "question", "আপনার প্রশ্ন প্রকাশিত হয়েছে", args.title);
    save();
    return { id };
  },
  async getAnswers(args: { questionId: number }) {
    const db = load();
    return {
      answers: db.answers
        .filter((a) => a.questionId === args.questionId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((a) => ({ ...a, userId: a.userId ?? null, isMine: a.userId === "demo", likes: 0, liked: false })),
    };
  },
  async addAnswer(args: { questionId: number; body: string }) {
    const db = load();
    const id = nid(db);
    db.answers.push({ id, questionId: args.questionId, userId: "demo", authorName: me(db).name, body: args.body, createdAt: nowIso() });
    me(db).points += 10;
    save();
    return { id };
  },
  async voteQuestion(args: { questionId: number }) {
    const db = load();
    const voted = toggle(db.votedQuestions, args.questionId);
    save();
    return { voted };
  },

  async addStory(args: { text?: string; gradient?: string; image?: ImageIn }) {
    const db = load();
    const id = nid(db);
    db.stories.unshift({
      id, memberId: me(db).id, userId: "demo", text: args.text ?? "",
      gradient: args.gradient ?? "violet",
      imageUrl: imageUrl(args.image), createdAt: nowIso(), baseLikes: 0,
    });
    save();
    return { id };
  },
  async toggleStoryLike(args: { storyId: number }) {
    const db = load();
    if (!db.likedStories) db.likedStories = [];
    const liked = toggle(db.likedStories, args.storyId);
    save();
    return { liked };
  },
  async deleteStory(args: { id: number }) {
    const db = load();
    const story = db.stories.find((st) => st.id === args.id);
    if (!story || story.memberId !== me(db).id) {
      throw new Error("শুধু নিজের স্টোরি ডিলিট করা যাবে");
    }
    db.stories = db.stories.filter((st) => st.id !== args.id);
    save();
    return { ok: true };
  },
  async updateProfile(args: {
    name: string; bio: string; username?: string;
    avatar?: ImageIn | null; cover?: ImageIn | null;
  }) {
    const db = load();
    me(db).name = args.name;
    me(db).bio = args.bio;
    if (args.username) me(db).username = sanitizeUsername(args.username);
    if (args.avatar !== undefined) me(db).avatarUrl = imageUrl(args.avatar ?? undefined);
    if (args.cover !== undefined) me(db).coverUrl = imageUrl(args.cover ?? undefined);
    save();
    return { ok: true, imageWarning: "" };
  },
  async toggleFollow(args: { username: string }) {
    const db = load();
    if (args.username === me(db).username) return { following: false };
    const i = db.following.indexOf(args.username);
    if (i >= 0) db.following.splice(i, 1);
    else db.following.push(args.username);
    save();
    return { following: i < 0 };
  },
  async markNotificationsRead(_args: Record<string, never>) {
    const db = load();
    db.notifications.forEach((n) => { n.isRead = true; });
    save();
    return { ok: true };
  },
  async clearNotifications(_args: Record<string, never>) {
    const db = load();
    db.notifications = [];
    save();
    return { ok: true };
  },
  async toggleCommentLike(args: { commentId: number }) {
    const db = load();
    const liked = toggle(db.likedComments, args.commentId);
    save();
    return { liked };
  },
  async updatePost(args: { id: number; title: string; body: string }) {
    const db = load();
    const post = db.posts.find((p) => p.id === args.id);
    if (!post || post.memberId !== me(db).id) throw new Error("শুধু নিজের পোস্ট এডিট করা যাবে");
    post.title = args.title;
    post.body = args.body;
    post.excerpt = args.body.replace(/\s+/g, " ").slice(0, 140);
    notify(db, "post", "আপনার পোস্ট আপডেট হয়েছে", args.title, args.id);
    save();
    return { ok: true, status: (post.status ?? "approved") as PostStatus };
  },
  // Demo user is the admin, so moderation works locally too.
  async moderatePost(args: { id: number; action: "approve" | "reject" | "hide" | "unhide" | "delete" }) {
    const db = load();
    const post = db.posts.find((p) => p.id === args.id);
    if (!post) throw new Error("পোস্ট পাওয়া যায়নি");
    if (args.action === "delete") {
      db.posts = db.posts.filter((p) => p.id !== args.id);
      db.comments = db.comments.filter((c) => c.postId !== args.id);
    } else {
      post.status = args.action === "approve" || args.action === "unhide"
        ? "approved" : args.action === "reject" ? "rejected" : "hidden";
    }
    save();
    return { ok: true };
  },
  async deletePost(args: { id: number }) {
    const db = load();
    const post = db.posts.find((p) => p.id === args.id);
    if (!post || post.memberId !== me(db).id) throw new Error("শুধু নিজের পোস্ট ডিলিট করা যাবে");
    db.posts = db.posts.filter((p) => p.id !== args.id);
    db.comments = db.comments.filter((c) => c.postId !== args.id);
    db.likedPosts = db.likedPosts.filter((id) => id !== args.id);
    db.savedPosts = db.savedPosts.filter((id) => id !== args.id);
    save();
    return { ok: true };
  },
  async updateComment(args: { id: number; body: string }) {
    const db = load();
    const comment = db.comments.find((c) => c.id === args.id);
    if (!comment || (comment.userId !== "demo" && comment.authorName !== me(db).name)) {
      throw new Error("শুধু নিজের কমেন্ট এডিট করা যাবে");
    }
    comment.body = args.body;
    save();
    return { ok: true };
  },
  async deleteComment(args: { id: number }) {
    const db = load();
    const comment = db.comments.find((c) => c.id === args.id);
    if (!comment || (comment.userId !== "demo" && comment.authorName !== me(db).name)) {
      throw new Error("শুধু নিজের কমেন্ট ডিলিট করা যাবে");
    }
    db.comments = db.comments.filter((c) => c.id !== args.id);
    save();
    return { ok: true };
  },
  async getAdminData(_args: Record<string, never>): Promise<AdminData> {
    const db = load();
    const nameOf = (id: number) => db.members.find((m) => m.id === id)?.name ?? "সদস্য";
    const byStatus = (st: PostStatus) => db.posts.filter((p) => (p.status ?? "approved") === st).length;
    return {
      counts: {
        members: db.members.length, postsApproved: byStatus("approved"),
        postsPending: byStatus("pending"), postsHidden: byStatus("hidden"),
        postsRejected: byStatus("rejected"), comments: db.comments.length,
        questions: db.questions.length, answers: db.answers.length,
        stories: db.stories.length, banned: db.members.filter((m) => m.banned).length,
      },
      members: [...db.members].sort((a, b) => b.joinedAt.localeCompare(a.joinedAt)).map((m) => ({
        ...m, banned: Boolean(m.banned),
        postCount: db.posts.filter((p) => p.memberId === m.id).length,
      })),
      posts: [...db.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((p) => postOut(db, p)),
      comments: [...db.comments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((c) => ({
        id: c.id, postId: c.postId, authorName: c.authorName, body: c.body, createdAt: c.createdAt,
        postTitle: db.posts.find((p) => p.id === c.postId)?.title ?? "(মুছে ফেলা পোস্ট)",
      })),
      questions: [...db.questions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((q) => ({
        id: q.id, title: q.title, category: q.category, authorName: nameOf(q.memberId),
        answerCount: db.answers.filter((a) => a.questionId === q.id).length, createdAt: q.createdAt,
      })),
      answers: [...db.answers].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((a) => ({
        id: a.id, questionId: a.questionId, authorName: a.authorName, body: a.body, createdAt: a.createdAt,
        questionTitle: db.questions.find((q) => q.id === a.questionId)?.title ?? "(মুছে ফেলা প্রশ্ন)",
      })),
      stories: [...db.stories].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((st) => ({
        id: st.id, text: st.text, gradient: st.gradient, imageUrl: st.imageUrl,
        authorName: nameOf(st.memberId), createdAt: st.createdAt,
      })),
      settings: db.settings ?? { announcement: "", maintenance: false },
    };
  },
  async adminUpdateMember(args: { id: number; role?: string; pointsDelta?: number; banned?: boolean }) {
    const db = load();
    const m = db.members.find((x) => x.id === args.id);
    if (!m) throw new Error("সদস্য পাওয়া যায়নি");
    if (m.id === me(db).id && (args.banned || (args.role && args.role !== "অ্যাডমিন"))) {
      throw new Error("নিজের অ্যাডমিন ক্ষমতা নিজে সরানো বা নিজেকে ban করা যাবে না");
    }
    if (args.role) m.role = args.role;
    if (args.pointsDelta) m.points = Math.max(0, m.points + args.pointsDelta);
    if (args.banned !== undefined) m.banned = args.banned;
    save();
    return { ok: true };
  },
  async adminDelete(args: { kind: "comment" | "question" | "answer" | "story"; id: number }) {
    const db = load();
    if (args.kind === "comment") db.comments = db.comments.filter((c) => c.id !== args.id);
    if (args.kind === "question") {
      db.questions = db.questions.filter((q) => q.id !== args.id);
      db.answers = db.answers.filter((a) => a.questionId !== args.id);
    }
    if (args.kind === "answer") db.answers = db.answers.filter((a) => a.id !== args.id);
    if (args.kind === "story") db.stories = db.stories.filter((st) => st.id !== args.id);
    save();
    return { ok: true };
  },
  async adminSetFeatured(args: { id: number; featured: boolean }) {
    const db = load();
    const post = db.posts.find((p) => p.id === args.id);
    if (!post) throw new Error("পোস্ট পাওয়া যায়নি");
    post.featured = args.featured;
    save();
    return { ok: true };
  },
  async adminSaveSettings(args: SiteSettings) {
    const db = load();
    db.settings = { announcement: args.announcement.trim(), maintenance: args.maintenance };
    save();
    return { ok: true };
  },
};

// ---------------------------------------------------------------------
// Supabase mode: shared data for all visitors via the PostgREST API.
// Browsing uses the anon key; writes carry the logged-in user's access
// token, so RLS (auth.uid() = user_id) decides what is allowed.
// ---------------------------------------------------------------------

// Personal state that stays in this browser, separate per account.
type Personal = { savedPosts: number[]; following: string[]; notifications: Notification[] };
const PERSONAL_KEY = "dalimbd-personal-v1";
let personalCache: Personal | null = null;
let personalCacheKey = "";
function personalKey(): string {
  return `${PERSONAL_KEY}:${currentUid() ?? "guest"}`;
}
function loadPersonal(): Personal {
  const key = personalKey();
  if (personalCache && personalCacheKey === key) return personalCache;
  personalCacheKey = key;
  try {
    const raw = localStorage.getItem(key);
    if (raw) { personalCache = JSON.parse(raw) as Personal; return personalCache; }
  } catch { /* fall through */ }
  personalCache = { savedPosts: [], following: [], notifications: [] };
  return personalCache;
}
function savePersonal() {
  try { localStorage.setItem(personalKey(), JSON.stringify(personalCache)); } catch { /* ignore */ }
}
function notifyPersonal(kind: string, title: string, body = "", postId: number | null = null) {
  const p = loadPersonal();
  p.notifications.unshift({ id: Date.now(), kind, title, body, postId, isRead: false, createdAt: nowIso() });
  p.notifications = p.notifications.slice(0, 50);
  savePersonal();
}

async function sb<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${currentSession?.access_token ?? earlySession?.token ?? SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Supabase ${res.status}: ${text.slice(0, 200)}`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
const sbGet = <T,>(path: string) => sb<T>(path);
// Fetch only the columns the UI needs (cover photos are big base64 and
// used to ride along on every home load). If an install has not run a
// newer SQL update yet, a named column may not exist — fall back to
// select=* so the site keeps working exactly as before.
async function sbGetLight<T>(lightPath: string, fullPath: string): Promise<T> {
  try { return await sbGet<T>(lightPath); }
  catch { return sbGet<T>(fullPath); }
}
const MEMBER_COLS =
  "id,user_id,name,username,role,bio,color,points,joined_at,banned,avatar_url";
const POST_COLS =
  "id,member_id,user_id,category,title,excerpt,body,thumb_text,gradient,image_url,views,base_likes,featured,created_at,status";
const STORY_COLS = "id,member_id,user_id,text,gradient,image_url,created_at";
const QUESTION_COLS = "id,member_id,user_id,title,category,base_votes,views,created_at";
async function sbInsert<T>(table: string, row: Record<string, unknown>): Promise<T> {
  const rows = await sb<T[]>(table, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(row),
  });
  return rows[0]!;
}
async function sbRpc(fn: string, args: Record<string, unknown>) {
  try {
    await sb(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });
  } catch { /* counters are best-effort; never block the page */ }
}

type MemberRow = {
  id: number; user_id: string | null; name: string; username: string;
  role: string; bio: string; color: string; points: number; joined_at: string;
  banned?: boolean | null;
  avatar_url?: string | null; cover_url?: string | null;
};
type PostRow = {
  id: number; member_id: number; user_id: string | null; category: string;
  title: string; excerpt: string; body: string; thumb_text: string;
  gradient: string; image_url: string | null; views: number;
  base_likes: number; featured: boolean; created_at: string;
  status?: PostStatus | null;
};
type CommentRow = {
  id: number; post_id: number; user_id: string | null;
  author_name: string; body: string; created_at: string;
};
type QuestionRow = {
  id: number; member_id: number; user_id: string | null; title: string;
  category: string; base_votes: number; views: number; created_at: string;
};
type AnswerRow = {
  id: number; question_id: number; user_id: string | null;
  author_name: string; body: string; created_at: string;
};
type StoryRow = {
  id: number; member_id: number; user_id: string | null; text: string;
  gradient: string; image_url: string | null; created_at: string;
};
type LikeRow = { post_id: number; user_id: string | null };

const toMember = (r: MemberRow): Member => ({
  id: r.id, userId: r.user_id ?? null, name: r.name, username: r.username,
  role: r.role, bio: r.bio, color: r.color, points: r.points, joinedAt: r.joined_at,
  banned: Boolean(r.banned),
  avatarUrl: r.avatar_url ?? null, coverUrl: r.cover_url ?? null,
});
const toPost = (r: PostRow): Post => ({
  id: r.id, memberId: r.member_id, userId: r.user_id ?? null,
  category: r.category, title: r.title,
  excerpt: r.excerpt, body: r.body, thumbText: r.thumb_text, gradient: r.gradient,
  imageUrl: r.image_url, views: r.views, baseLikes: r.base_likes,
  featured: r.featured, createdAt: r.created_at,
  status: (r.status ?? "approved") as PostStatus,
});
const toComment = (r: CommentRow): Comment => ({
  id: r.id, postId: r.post_id, userId: r.user_id ?? null,
  authorName: r.author_name, body: r.body, createdAt: r.created_at,
});

// Toggle a row in a (entity_id, user_id) table; returns the new state.
// Login is required — RLS also rejects anonymous writes.
async function toggleUserRow(table: string, column: string, id: number): Promise<boolean> {
  const profile = await requireProfile();
  const uid = profile.userId!;
  const existing = await sbGet<unknown[]>(
    `${table}?${column}=eq.${id}&user_id=eq.${uid}&select=${column}`,
  );
  if (existing.length > 0) {
    await sb(`${table}?${column}=eq.${id}&user_id=eq.${uid}`, { method: "DELETE" });
    return false;
  }
  try {
    await sbInsert(table, { [column]: id, user_id: uid });
  } catch (e) {
    if (!(e instanceof Error) || !e.message.includes("409")) throw e;
  }
  return true;
}

// Site settings (announcement + maintenance). If the admin-panel SQL
// has not been run yet the table is missing — fall back to defaults
// instead of breaking the whole site.
async function fetchSettings(): Promise<SiteSettings> {
  try {
    const rows = await sbGet<Array<{ key: string; value: string }>>(
      "site_settings?select=key,value",
    );
    const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
    return { announcement: get("announcement"), maintenance: get("maintenance") === "on" };
  } catch {
    return { announcement: "", maintenance: false };
  }
}
async function requireAdmin(): Promise<Member> {
  const author = await requireProfile();
  if (!isAdminRole(author.role)) throw new Error("শুধু অ্যাডমিন এই কাজ করতে পারবেন");
  return author;
}
function requireNotBanned(author: Member) {
  if (author.banned) throw new Error(BANNED_MSG);
}

const HOME_CACHE_KEY = "dalimbd-home-cache-v1";
export function cachedHome(): Awaited<ReturnType<typeof supabaseApi.getHome>> | null {
  try {
    const raw = window.localStorage.getItem(HOME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Awaited<ReturnType<typeof supabaseApi.getHome>>;
    return Array.isArray(parsed?.posts) ? parsed : null;
  } catch { return null; }
}
export function clearHomeCache() {
  try { window.localStorage.removeItem(HOME_CACHE_KEY); } catch { /* ignore */ }
}

const supabaseApi = {
  async getHome(_args: Record<string, never>) {
    // Do NOT wait for auth before fetching: the stored token (above)
    // already gives these queries the right identity, and the profile
    // is derived from the members rows below. Auth restores/refreshes
    // in the background; if the token had expired, its completion
    // invalidates and refetches with the fresh session.
    void getAuthState().catch(() => undefined);
    const uid = currentUid() ?? earlySession?.uid ?? null;
    // Everything in parallel, only the columns the UI uses. Members
    // come without cover_url (a big base64 photo per member); the
    // profile page fetches its own cover via getMemberCover().
    // Story likes live in story_likes (update-2026-12-25.sql); if that
    // SQL has not run yet the table is missing — fall back to no likes
    // instead of breaking the home feed.
    const [memberRows, postRows, commentRows, questionRows, answerRows, storyRows, likeRows, voteRows, storyLikeRows, settings] =
      await Promise.all([
        sbGetLight<MemberRow[]>(
          `members?select=${MEMBER_COLS}&order=points.desc`,
          "members?select=*&order=points.desc"),
        sbGetLight<PostRow[]>(
          `posts?select=${POST_COLS}&order=created_at.desc`,
          "posts?select=*&order=created_at.desc"),
        sbGet<Array<{ post_id: number }>>("comments?select=post_id"),
        sbGetLight<QuestionRow[]>(
          `questions?select=${QUESTION_COLS}&order=created_at.desc`,
          "questions?select=*&order=created_at.desc"),
        sbGet<Array<{ question_id: number }>>("answers?select=question_id"),
        sbGetLight<StoryRow[]>(
          `stories?select=${STORY_COLS}&created_at=gte.${encodeURIComponent(new Date(Date.now() - STORY_TTL_MS).toISOString())}&order=created_at.asc&limit=60`,
          `stories?select=*&created_at=gte.${encodeURIComponent(new Date(Date.now() - STORY_TTL_MS).toISOString())}&order=created_at.asc&limit=60`),
        sbGet<LikeRow[]>("post_likes?select=post_id,user_id"),
        sbGet<Array<{ question_id: number; user_id: string | null }>>("question_votes?select=question_id,user_id"),
        sbGet<Array<{ story_id: number; user_id: string | null }>>(
          "story_likes?select=story_id,user_id",
        ).catch(() => [] as Array<{ story_id: number; user_id: string | null }>),
        fetchSettings(),
      ]);
    const myRow = uid ? memberRows.find((m) => m.user_id === uid) : undefined;
    const myProfile = myRow ? toMember(myRow) : (myProfileCache && myProfileCache.userId === uid ? myProfileCache : null);
    const personal = loadPersonal();
    const myStoryLikes = uid
      ? storyLikeRows.filter((l) => l.user_id === uid).map((l) => l.story_id) : [];
    const myLikes = uid ? likeRows.filter((l) => l.user_id === uid).map((l) => l.post_id) : [];
    const myVotes = uid ? voteRows.filter((v) => v.user_id === uid).map((v) => v.question_id) : [];
    // Assemble the same Db shape the local mode uses, so postOut/memberOut
    // produce byte-identical output for the UI. baseLikes absorbs the
    // shared like total; postOut then adds back my own like if present.
    const db: Db = {
      members: memberRows.map(toMember),
      posts: postRows.map((r) => {
        const total = likeRows.filter((l) => l.post_id === r.id).length;
        const mine = myLikes.includes(r.id) ? 1 : 0;
        return { ...toPost(r), baseLikes: r.base_likes + total - mine };
      }),
      comments: commentRows.map((c, i) => ({
        id: i + 1, postId: c.post_id, authorName: "", body: "", createdAt: "",
      })),
      questions: questionRows.map((r) => {
        const total = voteRows.filter((v) => v.question_id === r.id).length;
        const mine = myVotes.includes(r.id) ? 1 : 0;
        return {
          id: r.id, memberId: r.member_id, userId: r.user_id ?? null,
          title: r.title, category: r.category,
          baseVotes: r.base_votes + total - mine, views: r.views, createdAt: r.created_at,
        };
      }),
      answers: answerRows.map((a, i) => ({
        id: i + 1, questionId: a.question_id, authorName: "", body: "", createdAt: "",
      })),
      stories: storyRows.map((r) => {
        const total = storyLikeRows.filter((l) => l.story_id === r.id).length;
        const mine = myStoryLikes.includes(r.id) ? 1 : 0;
        return {
          id: r.id, memberId: r.member_id, userId: r.user_id ?? null,
          text: r.text, gradient: r.gradient,
          imageUrl: r.image_url, createdAt: r.created_at,
          baseLikes: total - mine,
        };
      }),
      notifications: personal.notifications,
      likedPosts: myLikes, savedPosts: personal.savedPosts,
      votedQuestions: myVotes, likedComments: [], likedStories: myStoryLikes,
      following: personal.following, nextId: 0,
      myMemberId: myProfile?.id ?? null,
    };
    // RLS already hid other people's pending/rejected/hidden posts.
    // The public feed shows approved only; the author additionally
    // gets their own posts (any status) and an admin gets the
    // moderation queues.
    const allVisible = db.posts.map((p) => postOut(db, p));
    const posts = allVisible.filter((p) => p.status === "approved")
      .sort((a, b) => Number(b.featured) - Number(a.featured));
    const admin = Boolean(myProfile && isAdminRole(myProfile.role));
    const byStatus = (st: PostStatus) => admin
      ? allVisible.filter((p) => p.status === st) : [];
    const members = db.members.map((m) => memberOut(db, m));
    const byId = new Map(members.map((m) => [m.id, m]));
    const result = {
      posts,
      myPosts: myProfile
        ? allVisible.filter((p) => p.author.id === myProfile.id) : [],
      pendingPosts: byStatus("pending"),
      hiddenPosts: byStatus("hidden"),
      rejectedPosts: byStatus("rejected"),
      featured: posts.filter((p) => p.featured).slice(0, 6),
      mostLiked: [...posts].sort((a, b) => b.likes - a.likes).slice(0, 3),
      questions: db.questions.map((q) => ({
        id: q.id, title: q.title, category: q.category,
        votes: q.baseVotes + (db.votedQuestions.includes(q.id) ? 1 : 0),
        voted: db.votedQuestions.includes(q.id), views: q.views,
        answerCount: db.answers.filter((a) => a.questionId === q.id).length,
        createdAt: q.createdAt,
        author: byId.get(q.memberId) ?? memberOut(db, me(db)),
      })),
      stories: db.stories.map((s) => storyOut(db, s, byId)),
      categories: CATEGORIES.map((name) => ({
        name, count: posts.filter((p) => p.category === name).length,
      })),
      members,
      stats: {
        posts: posts.length, members: db.members.length,
        questions: db.questions.length, comments: db.comments.length,
      },
      notifications: db.notifications.slice(0, 30),
      unreadCount: db.notifications.filter((n) => !n.isRead).length,
      me: (myProfile
        ? members.find((m) => m.id === myProfile.id) ?? null
        : null) as AuthProfile | null,
      announcement: settings.announcement,
      maintenance: settings.maintenance,
    };
    // Persist for instant first paint on the next visit; the live
    // query still refetches in the background and replaces it.
    try {
      const json = JSON.stringify(result);
      if (json.length < 2_500_000) window.localStorage.setItem(HOME_CACHE_KEY, json);
    } catch { /* storage full/unavailable — cache is best-effort */ }
    return result;
  },

  // Cover photos are fetched only when a profile opens, not with the
  // whole member list on every home load.
  async getMemberCover(args: { username: string }) {
    try {
      const rows = await sbGet<Array<{ cover_url: string | null }>>(
        `members?username=eq.${encodeURIComponent(args.username)}&select=cover_url&limit=1`,
      );
      return { coverUrl: rows[0]?.cover_url ?? null };
    } catch {
      return { coverUrl: null };
    }
  },

  async getPost(args: { id: number }) {
    void getAuthState().catch(() => undefined);
    const uid = currentUid() ?? earlySession?.uid ?? null;
    const [postRows, commentRows, memberRows, likeRows] = await Promise.all([
      sbGet<PostRow[]>(`posts?id=eq.${args.id}&select=*&limit=1`),
      sbGet<CommentRow[]>(`comments?post_id=eq.${args.id}&select=id,post_id,user_id,author_name,body,created_at&order=created_at.asc`),
      sbGetLight<MemberRow[]>(`members?select=${MEMBER_COLS}`, "members?select=*"),
      sbGet<LikeRow[]>(`post_likes?post_id=eq.${args.id}&select=post_id,user_id`),
    ]);
    const row = postRows[0];
    // Pending/rejected/hidden post the viewer may not see: RLS returns
    // no post row, and its comments must not leak either.
    const comments = row ? commentRows.map(toComment) : [];
    const commentLikes = comments.length
      ? await sbGet<Array<{ comment_id: number; user_id: string | null }>>(
          `comment_likes?comment_id=in.(${comments.map((c) => c.id).join(",")})&select=comment_id,user_id`,
        )
      : [];
    const myCommentLikes = uid ? commentLikes.filter((l) => l.user_id === uid).map((l) => l.comment_id) : [];
    let post = null;
    if (row) {
      const mine = uid !== null && likeRows.some((l) => l.user_id === uid);
      const personal = loadPersonal();
      const db: Db = {
        members: memberRows.map(toMember),
        posts: [{ ...toPost(row), baseLikes: row.base_likes + likeRows.length - (mine ? 1 : 0) }],
        comments, questions: [], answers: [], stories: [],
        notifications: [], likedPosts: mine ? [row.id] : [],
        savedPosts: personal.savedPosts, votedQuestions: [],
        likedComments: myCommentLikes, following: personal.following, nextId: 0,
        myMemberId: memberRows.find((m) => m.user_id === uid)?.id ?? null,
      };
      if (!viewedThisSession.has(row.id)) {
        viewedThisSession.add(row.id);
        db.posts[0]!.views += 1;
        void sbRpc("increment_post_views", { p_post_id: row.id });
      }
      post = postOut(db, db.posts[0]!);
    }
    return {
      post,
      comments: comments.map((c) => ({
        ...c,
        userId: c.userId ?? null,
        isMine: uid !== null && c.userId === uid,
        likes: commentLikes.filter((l) => l.comment_id === c.id).length,
        liked: myCommentLikes.includes(c.id),
      })),
    };
  },

  async toggleLike(args: { postId: number }) {
    return { liked: await toggleUserRow("post_likes", "post_id", args.postId) };
  },
  async toggleSave(args: { postId: number }) {
    const p = loadPersonal();
    const saved = toggle(p.savedPosts, args.postId);
    savePersonal();
    return { saved };
  },
  async addComment(args: { postId: number; body: string }) {
    const author = await requireProfile(); requireNotBanned(author);
    const row = await sbInsert<CommentRow>("comments", {
      post_id: args.postId, user_id: author.userId,
      author_name: author.name, body: args.body,
    });
    notifyPersonal("comment", "আপনি একটি পোস্টে কমেন্ট করেছেন", args.body.slice(0, 90), args.postId);
    return { id: row.id };
  },

  async createPost(args: {
    title: string; category: string; body: string;
    thumbText?: string; gradient?: string; image?: ImageIn;
  }) {
    const author = await requireProfile(); requireNotBanned(author);
    const row = await sbInsert<PostRow>("posts", {
      member_id: author.id, user_id: author.userId,
      category: args.category, title: args.title,
      excerpt: args.body.replace(/\s+/g, " ").slice(0, 140), body: args.body,
      thumb_text: args.thumbText ?? "", gradient: args.gradient ?? "violet",
      image_url: imageUrl(args.image),
    });
    // The database trigger set the status: admin -> approved/live,
    // everyone else -> pending until an admin approves. +20 points
    // are added by a trigger when the post becomes approved.
    const status = (row.status ?? "pending") as PostStatus;
    notifyPersonal("post",
      status === "approved"
        ? "আপনার পোস্ট প্রকাশিত হয়েছে"
        : "পোস্ট পাঠানো হয়েছে — অ্যাডমিন অনুমোদন করলে প্রকাশিত হবে",
      args.title, row.id);
    return { id: row.id, status };
  },
  async askQuestion(args: { title: string; category?: string }) {
    const author = await requireProfile(); requireNotBanned(author);
    const row = await sbInsert<QuestionRow>("questions", {
      member_id: author.id, user_id: author.userId, title: args.title,
      category: args.category ?? "General Discussion",
    });
    notifyPersonal("question", "আপনার প্রশ্ন প্রকাশিত হয়েছে", args.title);
    return { id: row.id };
  },
  async getAnswers(args: { questionId: number }) {
    const auth = await getAuthState();
    const uid = auth.user?.id ?? null;
    const rows = await sbGet<AnswerRow[]>(
      `answers?question_id=eq.${args.questionId}&select=*&order=created_at.asc`,
    );
    return {
      answers: rows.map((r) => ({
        id: r.id, questionId: r.question_id, userId: r.user_id ?? null,
        isMine: uid !== null && r.user_id === uid,
        authorName: r.author_name,
        body: r.body, createdAt: r.created_at, likes: 0, liked: false,
      })),
    };
  },
  async addAnswer(args: { questionId: number; body: string }) {
    const author = await requireProfile(); requireNotBanned(author);
    const row = await sbInsert<AnswerRow>("answers", {
      question_id: args.questionId, user_id: author.userId,
      author_name: author.name, body: args.body,
    });
    // +10 points are added by a database trigger (see schema.sql).
    return { id: row.id };
  },
  async voteQuestion(args: { questionId: number }) {
    return { voted: await toggleUserRow("question_votes", "question_id", args.questionId) };
  },
  async addStory(args: { text?: string; gradient?: string; image?: ImageIn }) {
    const author = await requireProfile(); requireNotBanned(author);
    const row = await sbInsert<StoryRow>("stories", {
      member_id: author.id, user_id: author.userId, text: args.text ?? "",
      gradient: args.gradient ?? "violet", image_url: imageUrl(args.image),
    });
    return { id: row.id };
  },
  async toggleStoryLike(args: { storyId: number }) {
    try {
      return { liked: await toggleUserRow("story_likes", "story_id", args.storyId) };
    } catch (e) {
      if (e instanceof Error && /story_likes|404|PGRST205|42P01/.test(e.message)) {
        throw new Error("স্টোরিতে লাইক চালু করতে Supabase-এ update-2026-12-25.sql ফাইলটা একবার রান করুন");
      }
      throw e;
    }
  },
  async deleteStory(args: { id: number }) {
    const author = await requireProfile();
    const rows = await sb<unknown[]>(
      `stories?id=eq.${args.id}&user_id=eq.${author.userId}`,
      { method: "DELETE", headers: { Prefer: "return=representation" } },
    );
    if (!rows[0]) throw new Error("শুধু নিজের স্টোরি ডিলিট করা যাবে");
    return { ok: true };
  },

  async updateProfile(args: {
    name: string; bio: string; username?: string;
    avatar?: ImageIn | null; cover?: ImageIn | null;
  }) {
    const author = await requireProfile();
    const patch: Record<string, string | null> = { name: args.name, bio: args.bio };
    if (args.username) patch.username = sanitizeUsername(args.username);
    const wantsImages = args.avatar !== undefined || args.cover !== undefined;
    if (args.avatar !== undefined) patch.avatar_url = imageUrl(args.avatar ?? undefined);
    if (args.cover !== undefined) patch.cover_url = imageUrl(args.cover ?? undefined);
    const doPatch = (body: Record<string, string | null>) =>
      sb<MemberRow[]>(`members?user_id=eq.${author.userId}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(body),
      });
    let rows: MemberRow[];
    let imageWarning = "";
    try {
      rows = await doPatch(patch);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("409") || msg.includes("duplicate")) {
        throw new Error("এই ইউজারনেম আগেই অন্য কেউ নিয়েছে — অন্য নাম দিন");
      }
      // avatar_url/cover_url columns arrive with update-2026-12-25.sql.
      // Until Dalim runs it, save name/bio/username and warn in Bengali
      // instead of failing the whole profile edit.
      if (wantsImages && /avatar_url|cover_url|PGRST204|42703|column/.test(msg)) {
        const { avatar_url: _a, cover_url: _c, ...rest } = patch;
        rows = await doPatch(rest);
        imageWarning = "নাম/বায়ো সেভ হয়েছে, কিন্তু ছবি সেভ হয়নি — Supabase-এ update-2026-12-25.sql ফাইলটা একবার রান করুন";
      } else {
        throw e;
      }
    }
    if (!rows[0]) throw new Error("শুধু নিজের প্রোফাইল এডিট করা যাবে");
    myProfileCache = toMember(rows[0]);
    if (authState.profile) {
      authState = { ...authState, profile: { ...authState.profile, ...myProfileCache } };
      emitAuth();
    }
    return { ok: true, imageWarning };
  },
  async toggleFollow(args: { username: string }) {
    const author = await requireProfile();
    if (args.username === author.username) return { following: false };
    const p = loadPersonal();
    const i = p.following.indexOf(args.username);
    if (i >= 0) p.following.splice(i, 1);
    else p.following.push(args.username);
    savePersonal();
    return { following: i < 0 };
  },
  async markNotificationsRead(_args: Record<string, never>) {
    loadPersonal().notifications.forEach((n) => { n.isRead = true; });
    savePersonal();
    return { ok: true };
  },
  async clearNotifications(_args: Record<string, never>) {
    loadPersonal().notifications = [];
    savePersonal();
    return { ok: true };
  },
  async toggleCommentLike(args: { commentId: number }) {
    return { liked: await toggleUserRow("comment_likes", "comment_id", args.commentId) };
  },
  // Edit/delete are filtered by user_id AND enforced by RLS, so even a
  // tampered request cannot touch someone else's post or comment.
  async updatePost(args: { id: number; title: string; body: string }) {
    const author = await requireProfile();
    const rows = await sb<PostRow[]>(
      `posts?id=eq.${args.id}&user_id=eq.${author.userId}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          title: args.title, body: args.body,
          excerpt: args.body.replace(/\s+/g, " ").slice(0, 140),
        }),
      },
    );
    if (!rows[0]) throw new Error("শুধু নিজের পোস্ট এডিট করা যাবে");
    const status = (rows[0].status ?? "approved") as PostStatus;
    notifyPersonal("post",
      status === "pending"
        ? "পোস্ট আপডেট হয়েছে — আবার অ্যাডমিনের অনুমোদনের অপেক্ষায়"
        : "আপনার পোস্ট আপডেট হয়েছে",
      args.title, args.id);
    return { ok: true, status };
  },
  // Admin moderation: approve/reject/hide/unhide/delete any post.
  // RLS + the guard trigger allow status changes only for admins.
  async moderatePost(args: { id: number; action: "approve" | "reject" | "hide" | "unhide" | "delete" }) {
    await requireAdmin();
    if (args.action === "delete") {
      const rows = await sb<PostRow[]>(`posts?id=eq.${args.id}`, {
        method: "DELETE", headers: { Prefer: "return=representation" },
      });
      if (!rows[0]) throw new Error("পোস্ট ডিলিট করা যায়নি");
      return { ok: true };
    }
    const status: PostStatus = args.action === "approve" || args.action === "unhide"
      ? "approved" : args.action === "reject" ? "rejected" : "hidden";
    const rows = await sb<PostRow[]>(`posts?id=eq.${args.id}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status }),
    });
    if (!rows[0]) throw new Error("পোস্টের অবস্থা বদলানো যায়নি");
    return { ok: true };
  },
  async deletePost(args: { id: number }) {
    const author = await requireProfile();
    const rows = await sb<PostRow[]>(
      `posts?id=eq.${args.id}&user_id=eq.${author.userId}`,
      { method: "DELETE", headers: { Prefer: "return=representation" } },
    );
    if (!rows[0]) throw new Error("শুধু নিজের পোস্ট ডিলিট করা যাবে");
    const p = loadPersonal();
    p.savedPosts = p.savedPosts.filter((id) => id !== args.id);
    savePersonal();
    return { ok: true };
  },
  async updateComment(args: { id: number; body: string }) {
    const author = await requireProfile();
    const rows = await sb<CommentRow[]>(
      `comments?id=eq.${args.id}&user_id=eq.${author.userId}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ body: args.body }),
      },
    );
    if (!rows[0]) throw new Error("শুধু নিজের কমেন্ট এডিট করা যাবে");
    return { ok: true };
  },
  async deleteComment(args: { id: number }) {
    const author = await requireProfile();
    const rows = await sb<CommentRow[]>(
      `comments?id=eq.${args.id}&user_id=eq.${author.userId}`,
      { method: "DELETE", headers: { Prefer: "return=representation" } },
    );
    if (!rows[0]) throw new Error("শুধু নিজের কমেন্ট ডিলিট করা যাবে");
    return { ok: true };
  },
  async getAdminData(_args: Record<string, never>): Promise<AdminData> {
    await requireAdmin();
    const [memberRows, postRows, commentRows, questionRows, answerRows, storyRows, settings] =
      await Promise.all([
        sbGet<MemberRow[]>("members?select=*&order=joined_at.desc"),
        sbGet<PostRow[]>("posts?select=*&order=created_at.desc"),
        sbGet<CommentRow[]>("comments?select=*&order=created_at.desc&limit=500"),
        sbGet<QuestionRow[]>("questions?select=*&order=created_at.desc"),
        sbGet<AnswerRow[]>("answers?select=*&order=created_at.desc&limit=500"),
        sbGet<StoryRow[]>("stories?select=*&order=created_at.desc&limit=200"),
        fetchSettings(),
      ]);
    const members = memberRows.map(toMember);
    const nameOf = (id: number) => members.find((m) => m.id === id)?.name ?? "সদস্য";
    const db: Db = {
      members, posts: postRows.map(toPost), comments: commentRows.map(toComment),
      questions: [], answers: [], stories: [], notifications: [],
      likedPosts: [], savedPosts: [], votedQuestions: [], likedComments: [],
      following: [], nextId: 0, myMemberId: null,
    };
    const byStatus = (st: PostStatus) =>
      postRows.filter((r) => (r.status ?? "approved") === st).length;
    return {
      counts: {
        members: members.length, postsApproved: byStatus("approved"),
        postsPending: byStatus("pending"), postsHidden: byStatus("hidden"),
        postsRejected: byStatus("rejected"), comments: commentRows.length,
        questions: questionRows.length, answers: answerRows.length,
        stories: storyRows.length, banned: members.filter((m) => m.banned).length,
      },
      members: members.map((m) => ({
        ...m, banned: Boolean(m.banned),
        postCount: postRows.filter((r) => r.member_id === m.id).length,
      })),
      posts: db.posts.map((post) => postOut(db, post)),
      comments: commentRows.map((c) => ({
        id: c.id, postId: c.post_id, authorName: c.author_name, body: c.body,
        createdAt: c.created_at,
        postTitle: postRows.find((r) => r.id === c.post_id)?.title ?? "(মুছে ফেলা পোস্ট)",
      })),
      questions: questionRows.map((q) => ({
        id: q.id, title: q.title, category: q.category, authorName: nameOf(q.member_id),
        answerCount: answerRows.filter((a) => a.question_id === q.id).length,
        createdAt: q.created_at,
      })),
      answers: answerRows.map((a) => ({
        id: a.id, questionId: a.question_id, authorName: a.author_name, body: a.body,
        createdAt: a.created_at,
        questionTitle: questionRows.find((q) => q.id === a.question_id)?.title ?? "(মুছে ফেলা প্রশ্ন)",
      })),
      stories: storyRows.map((st) => ({
        id: st.id, text: st.text, gradient: st.gradient, imageUrl: st.image_url,
        authorName: nameOf(st.member_id), createdAt: st.created_at,
      })),
      settings,
    };
  },
  async adminUpdateMember(args: { id: number; role?: string; pointsDelta?: number; banned?: boolean }) {
    const meAdmin = await requireAdmin();
    if (args.id === meAdmin.id && (args.banned || (args.role && args.role !== "অ্যাডমিন"))) {
      throw new Error("নিজের অ্যাডমিন ক্ষমতা নিজে সরানো বা নিজেকে ban করা যাবে না");
    }
    const patch: Record<string, unknown> = {};
    if (args.role) patch.role = args.role;
    if (args.banned !== undefined) patch.banned = args.banned;
    if (args.pointsDelta) {
      const rows = await sbGet<MemberRow[]>(`members?id=eq.${args.id}&select=*&limit=1`);
      if (!rows[0]) throw new Error("সদস্য পাওয়া যায়নি");
      patch.points = Math.max(0, rows[0].points + args.pointsDelta);
    }
    let rows: MemberRow[];
    try {
      rows = await sb<MemberRow[]>(`members?id=eq.${args.id}`, {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify(patch),
      });
    } catch (e) {
      if (e instanceof Error && e.message.includes("banned")) {
        throw new Error("Ban চালু করতে আগে Supabase-এ admin-panel-update.sql রান করুন");
      }
      throw e;
    }
    if (!rows[0]) throw new Error("সদস্য আপডেট করা যায়নি — admin-panel-update.sql রান করা হয়েছে কিনা দেখুন");
    if (args.id === meAdmin.id) myProfileCache = toMember(rows[0]);
    return { ok: true };
  },
  async adminDelete(args: { kind: "comment" | "question" | "answer" | "story"; id: number }) {
    await requireAdmin();
    const table = { comment: "comments", question: "questions", answer: "answers", story: "stories" }[args.kind];
    const rows = await sb<unknown[]>(`${table}?id=eq.${args.id}`, {
      method: "DELETE", headers: { Prefer: "return=representation" },
    });
    if (!rows[0]) throw new Error("ডিলিট করা যায়নি — admin-panel-update.sql রান করা হয়েছে কিনা দেখুন");
    return { ok: true };
  },
  async adminSetFeatured(args: { id: number; featured: boolean }) {
    await requireAdmin();
    const rows = await sb<PostRow[]>(`posts?id=eq.${args.id}`, {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ featured: args.featured }),
    });
    if (!rows[0]) throw new Error("পিন করা যায়নি — admin-panel-update.sql রান করা হয়েছে কিনা দেখুন");
    return { ok: true };
  },
  async adminSaveSettings(args: SiteSettings) {
    await requireAdmin();
    try {
      for (const [key, value] of [
        ["announcement", args.announcement.trim()],
        ["maintenance", args.maintenance ? "on" : "off"],
      ] as const) {
        await sb("site_settings?on_conflict=key", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ key, value, updated_at: nowIso() }),
        });
      }
    } catch {
      throw new Error("সেটিংস সেভ হয়নি — আগে Supabase-এ admin-panel-update.sql রান করুন");
    }
    return { ok: true };
  },
};

export const api = supabaseEnabled ? supabaseApi : localApi;
