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
    { name: "Dalim Chandra Nama", username: "dalim", role: "অ্যাডমিন", bio: "AI Automation Specialist — n8n, AI Agents আর ওয়ার্কফ্লো অটোমেশন নিয়ে কাজ করি। Brizon AI-এর প্রতিষ্ঠাতা।", color: "#6d28d9", points: 420 },
    { name: "রাকিব হাসান", username: "rakib", role: "মডারেটর", bio: "Android টিপস আর কাস্টম রম নিয়ে লিখি।", color: "#2563eb", points: 315 },
    { name: "তানজিলা আক্তার", username: "tanjila", role: "টপ কন্ট্রিবিউটর", bio: "Facebook আর YouTube গ্রোথ নিয়ে গাইড লিখি।", color: "#db2777", points: 288 },
    { name: "সাকিব রহমান", username: "sakib", role: "সদস্য", bio: "প্রোগ্রামিং শিখছি, প্রতিদিন নতুন কিছু শেয়ার করি।", color: "#059669", points: 176 },
    { name: "মেহেদী হাসান", username: "mehedi", role: "সদস্য", bio: "ইন্টারনেট অফার আর মোবাইল রিভিউ।", color: "#ea580c", points: 149 },
    { name: "নুসরাত জাহান", username: "nusrat", role: "সদস্য", bio: "অনলাইন আর্নিং আর ফ্রিল্যান্সিং টিপস।", color: "#0891b2", points: 132 },
  ].map((m, i) => ({ ...m, id: i + 1, joinedAt: iso(400 * 24) }));

  // memberIdx, category, title, thumbText, gradient, views, likes,
  // featured, hoursAgo, excerpt, body — real-life seed posts, varied
  // tone/length, realistic small like/view counts.
  const postSeed: Array<[number, string, string, string, string, number, number, boolean, number, string, string]> = [
    [0, "Technology Updates", "রাতে ঘুমানোর আগেই অর্ডারগুলো Google Sheet-এ সাজানো পেলাম — আমার n8n অটোমেশনের গল্প", "ঘুমালেও কাজ চলে", "violet", 186, 11, true, 3, "পেজে অর্ডার এলে আগে নিজে Sheet-এ তুলতে হতো। এখন n8n নিজেই সব গুছিয়ে রাখে, আমি শুধু সকালে চেক করি।", "আসসালামু আলাইকুম সবাইকে। আজ নিজের একটা ছোট্ট অভিজ্ঞতা শেয়ার করি।\n\nআগে পেজে অর্ডার এলে রাতে বসে বসে নাম, ঠিকানা, ফোন নম্বর Google Sheet-এ তুলতে হতো। একদিন ভাবলাম, এই একঘেয়ে কাজটা তো অটোমেশন দিয়ে করানো যায়। n8n দিয়ে একটা ওয়ার্কফ্লো বানালাম — কাস্টমার অর্ডার কনফার্ম করলেই তথ্যগুলো নিজে নিজে Sheet-এ সারি ধরে বসে যায়, আর আমার ফোনে একটা নোটিফিকেশন আসে।\n\nপ্রথম সপ্তাহে দুই-একবার ভুল হয়েছে, ঠিকানা আধা উঠেছে। তারপর ফিল্ডগুলো ঠিক করে দিলাম। এখন প্রায় এক মাস ধরে চলছে, রাতে ঘুম থেকে উঠে দেখি সব অর্ডার সাজানো।\n\nযারা অটোমেশন শিখতে চান, আমার পরামর্শ — বড় কিছু দিয়ে শুরু করবেন না। নিজের প্রতিদিনের একটা বিরক্তিকর কাজ বেছে নিন, সেটাই আগে অটোমেট করুন। শেখাও হবে, কাজেও লাগবে। কারো প্রশ্ন থাকলে কমেন্টে জানাবেন।"],
    [1, "Android Tips", "মায়ের ফোনটা এত স্লো ছিল যে কল ধরতেই দেরি হতো — যেভাবে ঠিক করলাম", "ফোন আবার ফাস্ট", "blue", 142, 8, true, 5, "নতুন ফোন কেনার দরকার পড়েনি। কয়েকটা সেটিংস আর অপ্রয়োজনীয় অ্যাপ সরাতেই পুরনো ফোনটা আবার চলনসই হয়ে গেল।", "মায়ের ফোনটা নিয়ে অনেকদিন ধরে অভিযোগ শুনছিলাম — WhatsApp খুলতে দেরি, কল এলে স্ক্রিন জ্বলতে দেরি। ভাবছিলাম নতুন ফোন কিনতে হবে। তার আগে একটু ঘেঁটে দেখলাম।\n\nপ্রথমেই দেখি স্টোরেজ প্রায় ভরা, আর এমন সব অ্যাপ ইন্সটল করা যেগুলো কেউ ব্যবহারই করে না। সেগুলো সরালাম, WhatsApp-এর পুরনো ভিডিওগুলো ব্যাকআপ নিয়ে মুছে দিলাম। তারপর Settings থেকে অ্যানিমেশন স্কেল কমিয়ে দিলাম, আর যেসব অ্যাপ ব্যাকগ্রাউন্ডে চলত সেগুলোর অটো-স্টার্ট বন্ধ করলাম।\n\nফলাফল? ফোনটা এখন আগের চেয়ে অনেকটাই দ্রুত। মা খুশি, আমিও বাঁচলাম নতুন ফোনের খরচ থেকে।\n\nআপনাদের বাসায়ও পুরনো ফোন থাকলে আগে এই কাজগুলো করে দেখুন। বেশিরভাগ সময় ফোন নষ্ট হয় না, জঞ্জাল জমে স্লো হয়।"],
    [2, "Facebook tricks", "পেজের রিচ হঠাৎ অর্ধেক হয়ে গিয়েছিল — তিন সপ্তাহে যেভাবে ফিরে পেলাম", "রিচ ফিরে পেলাম", "pink", 231, 12, true, 8, "বুস্ট ছাড়াই রিচ ফিরেছে। কাজ করেছে নিয়মিত পোস্ট, কমেন্টের উত্তর আর ভিডিওর প্রথম তিন সেকেন্ড।", "গত মাসে আমার পেজের রিচ হঠাৎ অর্ধেকে নেমে গিয়েছিল। প্রথমে ভেবেছিলাম অ্যালগরিদম বদলে গেছে, আমার কিছু করার নেই। পরে বসে নিজের পোস্টগুলোই বিশ্লেষণ করলাম।\n\nদেখলাম সমস্যা আমারই — পোস্ট অনিয়মিত, কমেন্টের উত্তর দিতাম দেরি করে, আর ভিডিওর শুরুটা ছিল ধীর। তিনটা জিনিস বদলালাম: প্রতিদিন নির্দিষ্ট সময়ে পোস্ট, কমেন্ট এলে প্রথম ঘণ্টার মধ্যে উত্তর, আর ভিডিওর প্রথম তিন সেকেন্ডেই মূল কথাটা বলে ফেলা।\n\nতিন সপ্তাহ পর রিচ আগের জায়গায় ফিরেছে, কোনো বুস্ট ছাড়াই।\n\nশিক্ষাটা হলো — রিচ কমলে আগে নিজের কনটেন্টের দিকে তাকান। বেশিরভাগ সময় উত্তর ওখানেই থাকে।"],
    [5, "Online Earning", "প্রথম ফ্রিল্যান্সিং অর্ডার পেতে আমার ৪৭ দিন লেগেছিল — যা শিখলাম", "প্রথম অর্ডারের গল্প", "green", 167, 9, true, 12, "প্রতিদিন প্রপোজাল পাঠিয়েও কাজ আসছিল না। বদলটা এসেছিল প্রোফাইল আর নমুনা কাজে মন দেওয়ার পর।", "অনেকে জিজ্ঞেস করেন, ফ্রিল্যান্সিংয়ে প্রথম অর্ডার পেতে কতদিন লাগে। আমার লেগেছিল ৪৭ দিন।\n\nপ্রথম এক মাস শুধু প্রপোজাল পাঠিয়েছি, একটাও উত্তর আসেনি। পরে বুঝলাম, ক্লায়েন্ট আমার প্রোফাইলে গিয়ে দেখার মতো কিছু পাচ্ছে না — নমুনা কাজ নেই, পরিচিতি আধা লেখা। এক সপ্তাহ সময় নিয়ে তিনটা নমুনা কাজ বানালাম, প্রোফাইলটা গুছিয়ে লিখলাম। তারপর থেকে উত্তর আসতে শুরু করল।\n\nপ্রথম অর্ডারটা ছিল ছোট, কিন্তু ওই একটা রিভিউই পরের কাজগুলোর দরজা খুলে দিয়েছে।\n\nযারা শুরু করছেন — প্রপোজালের সংখ্যার চেয়ে প্রোফাইলের মান বেশি জরুরি। আর হাল ছাড়বেন না, সবারই সময় লাগে।"],
    [2, "Youtube", "ভিউ আসছিল না বলে চ্যানেল ছেড়ে দিতে চেয়েছিলাম — তারপর থাম্বনেইল বদলালাম", "থাম্বনেইলই আসল", "red", 198, 10, true, 16, "একই ভিডিও, শুধু থাম্বনেইল আর টাইটেল বদলে ক্লিক বেড়ে গেল। ছোট চ্যানেলের জন্য আমার অভিজ্ঞতা।", "ছয় মাস ধরে ভিডিও দিচ্ছিলাম, ভিউ দুই অঙ্কেই আটকে ছিল। একসময় মনে হলো, আমার দ্বারা হবে না।\n\nশেষ চেষ্টা হিসেবে পুরনো ভিডিওগুলোর থাম্বনেইল বদলে দিলাম — বড় লেখা, কম শব্দ, মুখের স্পষ্ট ছবি। টাইটেলগুলোও ছোট করলাম, যাতে মোবাইলে পুরোটা দেখা যায়। অবাক কাণ্ড, দুই সপ্তাহের মধ্যে কয়েকটা পুরনো ভিডিওতে ভিউ বাড়তে শুরু করল।\n\nবুঝলাম, ভিডিও ভালো হলেও মানুষ ক্লিক না করলে কেউ দেখবে না। থাম্বনেইল আর টাইটেলই দরজা।\n\nছোট চ্যানেল যাদের, ভিডিওর পাশাপাশি এই দুটোতে সময় দিন। ফল পাবেন ইনশাআল্লাহ।"],
    [3, "Programming", "কোডিং শিখতে গিয়ে তিনবার হাল ছেড়েছিলাম — চতুর্থবার যেভাবে টিকে গেলাম", "হাল ছাড়িনি শেষে", "teal", 121, 7, true, 21, "টিউটোরিয়াল দেখে মনে হতো সব পারি, নিজে লিখতে গেলেই আটকে যেতাম। ছোট প্রজেক্ট বানানোই আমাকে বাঁচিয়েছে।", "সত্যি বলতে প্রোগ্রামিং শিখতে গিয়ে আমি তিনবার হাল ছেড়েছি। টিউটোরিয়াল দেখলে মনে হতো সব বুঝেছি, কিন্তু নিজে কোড লিখতে বসলেই মাথা ফাঁকা।\n\nচতুর্থবার নিয়ম বদলালাম — প্রতিদিন মাত্র এক ঘণ্টা, কিন্তু নিজে কিছু বানাব। প্রথমে ক্যালকুলেটর, তারপর ছোট্ট একটা টু-ডু অ্যাপ, তারপর নিজের খরচের হিসাব রাখার পেজ। ভুল হতো, খুঁজে বের করতাম, আবার চেষ্টা করতাম।\n\nতিন মাস পর টের পেলাম, এখন নতুন জিনিস শিখতে ভয় লাগে না।\n\nযারা শিখছেন, টিউটোরিয়ালের পেছনে না ছুটে ছোট ছোট জিনিস বানান। ওটাই আসল শেখা।"],
    [4, "Internet Offers", "মাসে ৫০০ টাকার নিচে ইন্টারনেট — আমি যেভাবে খরচ কমালাম", "খরচ কমল অর্ধেক", "orange", 154, 6, false, 26, "আগে যখন-তখন প্যাক কিনতাম। এখন মাসের শুরুতে হিসাব করে কিনি, আর বাসায় ওয়াইফাই শেয়ার করি।", "আগে আমার মোবাইল ইন্টারনেটে মাসে প্রায় ৯০০ টাকা যেত। যখন ডেটা শেষ, তখনই ছোট প্যাক কিনতাম — ওই ছোট প্যাকগুলোই সবচেয়ে দামি পড়ে।\n\nএখন মাসের শুরুতে একটা বড় প্যাক কিনি, যেটার মেয়াদ পুরো মাস। বাসায় থাকলে ওয়াইফাই ব্যবহার করি, আর ভিডিও ডাউনলোডের কাজগুলো ওয়াইফাইতেই সেরে ফেলি। অ্যাপ আপডেটও শুধু ওয়াইফাইতে।\n\nএতে মাসের খরচ নেমে এসেছে ৫০০ টাকার নিচে, ডেটাও শেষ হয় না মাঝপথে।\n\nআপনারাও এক মাস হিসাব করে দেখুন, কোথায় ডেটা যাচ্ছে। ছোট্ট অভ্যাস বদলেই অনেকটা বাঁচে।"],
    [1, "Android Custom Rom", "কাস্টম রম দিয়ে পুরনো ফোনে নতুন প্রাণ — তবে সাবধানতা জরুরি", "পুরনো ফোন, নতুন রূপ", "indigo", 98, 5, false, 33, "আপডেট বন্ধ হয়ে যাওয়া ফোনে কাস্টম রম দিয়ে আবার স্মুথ অভিজ্ঞতা পেলাম। কিন্তু ঝুঁকিগুলো জেনে নেওয়া উচিত।", "আমার পুরনো ফোনটায় দুই বছর ধরে কোনো আপডেট আসে না। ফেলে না দিয়ে কাস্টম রম দিয়ে দেখলাম কেমন চলে।\n\nফলাফল ভালো — ফোনটা আগের চেয়ে হালকা আর দ্রুত মনে হচ্ছে, নতুন অ্যান্ড্রয়েডের ফিচারও পেলাম। তবে সত্যি কথা হলো, কাজটা ঝুঁকির। ভুল হলে ফোন ব্রিক হতে পারে, ব্যাংকিং অ্যাপও অনেক রমে চলতে চায় না।\n\nতাই আমার পরামর্শ: প্রধান ফোনে নয়, পুরনো অতিরিক্ত ফোন থাকলে সেটায় চেষ্টা করুন। আগে পুরো ব্যাকআপ নিন, আর নিজের মডেলের জন্য ঠিকঠাক গাইড পড়ে নিন।\n\nকারো অভিজ্ঞতা থাকলে শেয়ার করুন, কোন রম ব্যবহার করছেন?"],
    [3, "Tools", "ছাত্রজীবনে যে ফ্রি টুলগুলো সত্যিই কাজে লেগেছে", "পড়াশোনার সঙ্গী", "cyan", 87, 4, false, 40, "সব টুল লাগে না। নোট, পিডিএফ আর মনোযোগ — এই তিন কাজের জন্য আমার ব্যবহার করা ফ্রি টুলগুলো।", "ছাত্রদের জন্য টুলের তালিকা অনেক বড়, কিন্তু সত্যি কাজে লাগে হাতে গোনা কয়েকটা। আমার ব্যবহার করা তিনটা বলি।\n\nনোটের জন্য আমি সাধারণ নোট অ্যাপই ব্যবহার করি, তবে ক্লাসের ছবি তুলে সাজিয়ে রাখি যাতে পরীক্ষার আগে খুঁজে পাই। পিডিএফের কাজে অনলাইন টুল দিয়ে মার্জ আর কমপ্রেস করি — অ্যাসাইনমেন্ট জমা দেওয়ার সময় খুব কাজে লাগে। আর পড়ার সময় ফোনের ফোকাস মোড চালু রাখি, নোটিফিকেশন বন্ধ থাকলে মনোযোগ থাকে।\n\nদামি সফটওয়্যার কেনার আগে ফ্রি বিকল্পগুলো ভালো করে ব্যবহার করে দেখুন। বেশিরভাগ কাজ ওতেই হয়ে যায়।\n\nআপনারা কোন টুল ছাড়া চলতে পারেন না? কমেন্টে জানান।"],
    [5, "Blogger", "নিজের ব্লগ খুললাম এক সন্ধ্যায় — খরচ শূন্য, শেখা অনেক", "আমার ব্লগের শুরু", "amber", 76, 3, false, 48, "ডোমেইন-হোস্টিং ছাড়াই শুরু করা যায়। আগে লেখার অভ্যাস, পরে বিনিয়োগ — আমার যাত্রাটা এমনই ছিল।", "অনেকদিন ধরে ভাবছিলাম নিজের একটা ব্লগ থাকবে। খরচের কথা ভেবে পিছিয়ে যাচ্ছিলাম। পরে জানলাম, ফ্রিতেই শুরু করা যায়।\n\nএক সন্ধ্যায় বসে ব্লগটা খুললাম, প্রথম লেখা দিলাম নিজের শেখার অভিজ্ঞতা নিয়ে। পাঠক প্রথমে ছিল হাতে গোনা, কিন্তু লিখতে লিখতে বুঝলাম কোন বিষয়ে মানুষ আগ্রহী।\n\nএখনো বড় কিছু হয়নি, তবে নিজের একটা জায়গা থাকার আনন্দটাই আলাদা। পরে পাঠক বাড়লে নিজের ডোমেইন নেব।\n\nযারা শুরু করতে চান, নিখুঁত হওয়ার অপেক্ষা করবেন না। আজই প্রথম লেখাটা দিয়ে দিন।"],
    [4, "Apps review", "এক মাস ধরে ব্যবহার করে বলছি — এই অ্যাপগুলো সত্যিই কাজের", "এক মাসের রিভিউ", "purple", 112, 6, false, 57, "ডাউনলোড করে ভুলে যাওয়া অ্যাপ নয়। প্রতিদিন ব্যবহার করি এমন কয়েকটা অ্যাপের সৎ রিভিউ।", "ফোনে অ্যাপ জমাতে জমাতে একসময় দেখলাম, ব্যবহার করি মাত্র কয়েকটা। গত এক মাসে যেগুলো প্রতিদিন কাজে লেগেছে সেগুলোর কথাই বলি।\n\nখরচের হিসাব রাখার অ্যাপটা আমার সবচেয়ে বড় উপকার করেছে — মাস শেষে বুঝতে পারি টাকা কোথায় গেল। স্ক্যানার অ্যাপ দিয়ে কাগজপত্রের ছবি তুলে পিডিএফ বানাই, অফিসের কাজে লাগে। আর ঘুমের আগে নীল আলো কমানোর অ্যাপটা চোখের জন্য ভালো লেগেছে।\n\nসব অ্যাপ সবার জন্য নয়। নিজের দরকার বুঝে রাখুন, বাকিগুলো মুছে ফেলুন — ফোনও হালকা থাকবে।"],
    [0, "Guidelines", "DalimBD-তে পোস্ট করার আগে এই কয়টা কথা মনে রাখুন", "কমিউনিটির নিয়ম", "slate", 264, 12, false, 70, "ভালো পোস্ট মানে নিজের অভিজ্ঞতা, পরিষ্কার ভাষা আর অন্যের উপকার। ছোট্ট কিছু নিয়ম সবার জন্য।", "আসসালামু আলাইকুম। DalimBD আমাদের সবার জায়গা। জায়গাটা সুন্দর রাখতে কয়েকটা সহজ নিয়ম মনে রাখলেই হবে।\n\nনিজের অভিজ্ঞতা থেকে লিখুন — কপি করা লেখা বা অন্যের ছবি নিজের বলে চালাবেন না। শিরোনাম পরিষ্কার রাখুন, যাতে পড়ে বোঝা যায় পোস্টে কী আছে। কাউকে ছোট করে কথা বলবেন না, মতের অমিল হলে ভদ্রভাবে বলুন।\n\nস্প্যাম, ভুয়া অফার বা প্রতারণামূলক লিংক দিলে পোস্ট মুছে দেওয়া হবে। নতুন সদস্যদের পোস্ট অনুমোদনের পর প্রকাশিত হয়, একটু ধৈর্য রাখবেন।\n\nভালো পোস্ট করুন, অন্যকে সাহায্য করুন — এই কমিউনিটি আমাদের সবার। ধন্যবাদ।"],
    [2, "LifeStyle", "ভোরে ওঠার অভ্যাসটা আমার কাজের দিন বদলে দিয়েছে", "ভোরের এক ঘণ্টা", "rose", 69, 4, false, 82, "আগে রাত জেগে কাজ করতাম, সারাদিন ঝিমাতাম। এখন ভোরের শান্ত এক ঘণ্টাই আমার সবচেয়ে কাজের সময়।", "আমি ছিলাম রাত জাগা মানুষ। কাজ শেষ করে ঘুমাতে ঘুমাতে রাত দুইটা, সকালে উঠতে দেরি, সারাদিন শরীর ভার।\n\nএক মাস আগে জোর করে অভ্যাস বদলালাম — রাত এগারোটার মধ্যে ঘুম, ভোরে উঠে এক ঘণ্টা নিজের জন্য। হাঁটা, চা, আর দিনের কাজের পরিকল্পনা। প্রথম সপ্তাহ কষ্ট হয়েছে, তারপর থেকে শরীর নিজেই অভ্যস্ত হয়ে গেছে।\n\nএখন দিনের কাজ আগের চেয়ে গোছানো, মেজাজও ভালো থাকে।\n\nসবার রুটিন এক হবে না, তবে ঘুমের সময়টা ঠিক রাখলে অনেক কিছুই সহজ হয়ে যায়।"],
    [0, "Technology Updates", "AI বিপ্লব নিয়ে এত কথা — আমাদের মতো সাধারণ মানুষের জন্য আসল মানে কী?", "AI যুগে আমরা", "violet", 243, 12, true, 6, "AI চাকরি খেয়ে ফেলবে, নাকি নতুন সুযোগ আনবে? মাঠে কাজ করতে গিয়ে যা দেখছি, সেটাই লিখলাম।", "চারদিকে শুধু AI-এর কথা। কেউ বলছে চাকরি শেষ, কেউ বলছে সোনার সুযোগ। মাঝখানে আমরা সাধারণ মানুষ, বুঝতে পারছি না কোনটা সত্যি।\n\nনিজে অটোমেশনের কাজ করতে গিয়ে যা দেখছি — AI মানুষের জায়গা নিচ্ছে না, নিচ্ছে একঘেয়ে কাজগুলোর জায়গা। যে দোকানদার আগে রাত জেগে হিসাব মেলাতেন, এখন সিস্টেম সেটা করে দেয়, তিনি সময় পান কাস্টমারের দিকে মন দিতে।\n\nভয় পাওয়ার বদলে শেখাটাই বুদ্ধিমানের কাজ। পুরো AI বিশেষজ্ঞ হতে হবে না — নিজের কাজে AI কীভাবে লাগানো যায়, সেটুকু জানলেই এগিয়ে থাকা যায়।\n\nআপনারা কী ভাবছেন? AI নিয়ে আপনার সবচেয়ে বড় চিন্তা বা আশা কোনটা? কমেন্টে জানান, আলোচনা হোক।"],
  ];
  const posts: Post[] = postSeed.map(([mi, category, title, thumbText, gradient, views, likes, featured, hoursAgo, excerpt, body], i) => ({
    id: i + 1, memberId: mi + 1, category, title, thumbText, gradient, views,
    baseLikes: likes, featured, imageUrl: null, createdAt: iso(hoursAgo), status: "approved" as PostStatus,
    excerpt, body,
  }));

  const comments: Comment[] = [
    [1, "রাকিব হাসান", "ভাই, Sheet-এ অর্ডার তোলার কাজটা আমিও হাতে করি। ওয়ার্কফ্লোটা বানাতে কতক্ষণ লেগেছিল?", 2],
    [1, "নুসরাত জাহান", "শেষের পরামর্শটা সবচেয়ে কাজের — ছোট কাজ দিয়ে শুরু করা। ধন্যবাদ ভাই।", 1],
    [14, "সাকিব রহমান", "একমত। ভয় না পেয়ে শেখাটাই আসল। আমি এখন প্রতিদিন একটু করে AI টুল ব্যবহার শিখছি।", 3],
    [14, "তানজিলা আক্তার", "পেজের মেসেজের উত্তর দিতে AI সাহায্য নিচ্ছি, সময় অনেক বাঁচে। তবে নিজে চেক করে পাঠাই।", 2],
    [3, "মেহেদী হাসান", "কমেন্টের উত্তর তাড়াতাড়ি দেওয়ার টিপসটা আমার পেজেও কাজ করেছে।", 5],
    [2, "সাকিব রহমান", "মায়ের ফোনের গল্পটা পড়ে নিজের বাসার কথা মনে পড়ল। আজই পরিষ্কার করে দেব।", 4],
    [5, "রাকিব হাসান", "থাম্বনেইলে বড় লেখা — এটা আমিও টের পেয়েছি। ভালো পোস্ট।", 9],
    [6, "নুসরাত জাহান", "তিনবার হাল ছাড়ার কথাটা সৎভাবে বলেছেন, ভালো লাগল। আমিও ছোট প্রজেক্ট দিয়ে শুরু করব।", 12],
    [12, "তানজিলা আক্তার", "নতুন সবার এই পোস্টটা পড়া উচিত। গুছিয়ে লেখা।", 30],
    [4, "মেহেদী হাসান", "৪৭ দিনের ধৈর্যটাই আসল শিক্ষা। অনেকেই দুই সপ্তাহে হাল ছেড়ে দেয়।", 8],
  ].map(([postId, authorName, body, hoursAgo], i) => ({
    id: i + 1, postId: postId as number, authorName: authorName as string,
    body: body as string, createdAt: iso(hoursAgo as number),
  }));

  const questions: Question[] = ([
    [4, "নিজের ওয়েবসাইটের জন্য হোস্টিং কিনতে গিয়ে কোনটা আগে দেখব — দাম নাকি সাপোর্ট?", "General Discussion", 3, 41, 6],
    [5, "ফোনের স্টোরেজ ভরে গেছে, WhatsApp-এর ছবি-ভিডিও না হারিয়ে জায়গা খালি করব কীভাবে?", "Tips & Tricks", 2, 37, 10],
    [6, "ফ্রিল্যান্সিং শুরু করতে চাই, কিন্তু কোন স্কিলটা শিখলে তাড়াতাড়ি কাজ পাওয়া যাবে?", "General Discussion", 5, 88, 24],
    [2, "রাতে চার্জে দিয়ে ঘুমালে ব্যাটারির ক্ষতি হয় কি? অনেক কথা শুনি, আসলটা কী?", "Tips & Tricks", 4, 64, 38],
    [3, "পেজে ভিডিও দিলে ভিউ আসে, কিন্তু ছবির পোস্টে রিচ কম — কেন এমন হয়?", "General Discussion", 2, 45, 52],
    [4, "n8n শিখতে চাই একদম শুরু থেকে। কোডিং না জানলেও কি পারা যাবে?", "Programming", 6, 97, 66],
  ] as Array<[number, string, string, number, number, number]>).map(
    ([memberId, title, category, baseVotes, views, hoursAgo], i) => ({
      id: i + 1, memberId, title, category, baseVotes, views, createdAt: iso(hoursAgo),
    }),
  );

  const answers: Answer[] = [
    {"id": 1, "questionId": 1, "authorName": "Dalim Chandra Nama", "body": "সাপোর্ট আর আপটাইম আগে দেখুন। সাইট ডাউন হলে সস্তা হোস্টিংয়ের লাভ থাকে না। ব্যাকআপ সুবিধা আছে কিনা সেটাও জিজ্ঞেস করে নেবেন।", "createdAt": iso(5)},
    {"id": 2, "questionId": 6, "authorName": "রাকিব হাসান", "body": "পারা যাবে। n8n-এর বেশিরভাগ কাজ ড্র্যাগ-ড্রপ দিয়েই হয়। ছোট একটা ওয়ার্কফ্লো বানিয়ে শুরু করুন, যেমন ফর্মের তথ্য Sheet-এ পাঠানো। আটকালে এখানে প্রশ্ন করুন।", "createdAt": iso(50)},
    {"id": 3, "questionId": 3, "authorName": "তানজিলা আক্তার", "body": "আগে একটা স্কিল ঠিক করে তিন মাস মন দিয়ে শিখুন। সব একসাথে শিখতে গেলে কোনোটাই হয় না। নমুনা কাজ বানিয়ে তারপর প্রোফাইল খুলুন।", "createdAt": iso(18)},
    {"id": 4, "questionId": 2, "authorName": "মেহেদী হাসান", "body": "আধুনিক ফোনে চার্জ পূর্ণ হলে নিজে থেকেই চার্জ নেওয়া কমিয়ে দেয়, তাই বড় ক্ষতি হয় না। তবে ফোন গরম হলে কভার খুলে রাখা ভালো।", "createdAt": iso(30)},
    {"id": 5, "questionId": 5, "authorName": "সাকিব রহমান", "body": "ভিডিওতে মানুষ বেশি সময় থাকে বলে প্ল্যাটফর্ম সেটা বেশি মানুষকে দেখায়। ছবির পোস্টে প্রশ্ন রাখুন যাতে কমেন্ট আসে, রিচ বাড়বে।", "createdAt": iso(40)},
  ];

  const stories: Story[] = ([
    [1, "আজ রাতে নতুন অটোমেশন ওয়ার্কফ্লো টেস্ট করছি 🤖", "violet", 1],
    [2, "পুরনো ফোনটা আবার ফাস্ট হয়ে গেছে!", "blue", 2],
    [3, "আজকের ভিডিওর থাম্বনেইল বানানো শেষ", "pink", 3],
    [4, "নিজের বানানো অ্যাপটা আজ প্রথম চলল", "teal", 4],
    [5, "মাসের ইন্টারনেট খরচ এবার অর্ধেক", "orange", 6],
    [6, "প্রথম অর্ডারের গল্পটা পোস্ট করলাম", "green", 8],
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
  async getHome(_args: Record<string, never>, _onPartial?: (partial: never) => void) {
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
export function cachedHome(): Awaited<ReturnType<typeof localApi.getHome>> | null {
  try {
    const raw = window.localStorage.getItem(HOME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Awaited<ReturnType<typeof localApi.getHome>>;
    return Array.isArray(parsed?.posts) ? parsed : null;
  } catch { return null; }
}
export function clearHomeCache() {
  try { window.localStorage.removeItem(HOME_CACHE_KEY); } catch { /* ignore */ }
}

const supabaseApi = {
  async getHome(
    _args: Record<string, never>,
    onPartial?: (partial: Awaited<ReturnType<typeof localApi.getHome>>) => void,
  ) {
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
    const queries = [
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
      ] as const;
    // Progressive rendering: as soon as the core (members + posts)
    // lands, hand the UI a partial home so hero/posts show while
    // stories/Q&A/likes are still on their way. A slow secondary
    // query can no longer hold the whole page hostage.
    const assemble = (
      memberRows: MemberRow[], postRows: PostRow[],
      commentRows: Array<{ post_id: number }>, questionRows: QuestionRow[],
      answerRows: Array<{ question_id: number }>, storyRows: StoryRow[],
      likeRows: LikeRow[],
      voteRows: Array<{ question_id: number; user_id: string | null }>,
      storyLikeRows: Array<{ story_id: number; user_id: string | null }>,
      settings: SiteSettings,
    ) => {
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
    return result;
    };
    if (onPartial) {
      void Promise.all([queries[0], queries[1]])
        .then(([m, p]) => onPartial(assemble(
          m, p, [], [], [], [], [], [], [],
          { announcement: "", maintenance: false },
        )))
        .catch(() => undefined);
    }
    const rows = await Promise.all(queries);
    const result = assemble(...rows);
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
