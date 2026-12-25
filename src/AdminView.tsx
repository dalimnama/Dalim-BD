// Admin panel — loaded lazily (React.lazy in App.tsx) so ordinary
// visitors never download this code in the initial bundle.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Ban, Check, CheckCheck, Clock, Eye, EyeOff, Flame, FileText, HelpCircle,
  LayoutDashboard, Megaphone, MessageCircle, Pin, Search, ShieldCheck, Sparkles,
  Trash2, UserPlus, Users, X, type LucideIcon,
} from "lucide-react";
import { api, demoMode } from "./api";
import {
  Avatar, PostThumbImg, StatusBadge, bn, grad, timeAgo, useAuth,
  type HomeData, type Member, type Post,
} from "./shared";

export default function AdminView({ data, onPost, onProfile, flash, invalidate }: {
  data: HomeData; onPost: (id: number) => void; onProfile: (u: string) => void;
  flash: (m: string) => void; invalidate: () => void;
}) {
  const { auth } = useAuth();
  type Tab = "dashboard" | "posts" | "members" | "comments" | "qa" | "stories" | "settings";
  const [tab, setTab] = useState<Tab>("dashboard");
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [postFilter, setPostFilter] = useState<"all" | Post["status"]>("all");
  const [postSearch, setPostSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [maintenance, setMaintenance] = useState<boolean | null>(null);

  const admin = useQuery({ queryKey: ["admin"], queryFn: () => api.getAdminData({}) });
  const ad = admin.data;
  const done = (msg: string) => { setConfirmKey(null); flash(msg); invalidate(); };
  const fail = (e: unknown) => flash(e instanceof Error ? e.message : "কাজটি করা যায়নি, আবার চেষ্টা করুন");

  const moderate = useMutation({
    mutationFn: (args: { id: number; action: "approve" | "reject" | "hide" | "unhide" | "delete" }) =>
      api.moderatePost(args),
    onSuccess: (_r, args) => done(
      args.action === "approve" ? "পোস্ট অনুমোদিত হয়েছে — এখন সবার জন্য live"
      : args.action === "reject" ? "পোস্ট বাতিল করা হয়েছে"
      : args.action === "hide" ? "পোস্ট লুকানো হয়েছে"
      : args.action === "unhide" ? "পোস্ট আবার দেখানো হচ্ছে" : "পোস্ট ডিলিট হয়েছে"),
    onError: fail,
  });
  const updateMember = useMutation({
    mutationFn: (args: { id: number; role?: string; pointsDelta?: number; banned?: boolean }) =>
      api.adminUpdateMember(args),
    onSuccess: (_r, args) => done(
      args.banned === true ? "সদস্যকে ban করা হয়েছে"
      : args.banned === false ? "Ban তুলে নেওয়া হয়েছে"
      : args.role ? `Role বদলে "${args.role}" করা হয়েছে` : "পয়েন্ট আপডেট হয়েছে"),
    onError: fail,
  });
  const adminDelete = useMutation({
    mutationFn: (args: { kind: "comment" | "question" | "answer" | "story"; id: number }) =>
      api.adminDelete(args),
    onSuccess: () => done("ডিলিট হয়েছে"),
    onError: fail,
  });
  const setFeatured = useMutation({
    mutationFn: (args: { id: number; featured: boolean }) => api.adminSetFeatured(args),
    onSuccess: (_r, args) => done(args.featured ? "পোস্ট পিন করা হয়েছে — হোমে আগে দেখাবে" : "পিন সরানো হয়েছে"),
    onError: fail,
  });
  const saveSettings = useMutation({
    mutationFn: (args: { announcement: string; maintenance: boolean }) => api.adminSaveSettings(args),
    onSuccess: () => done("সেটিংস সেভ হয়েছে"),
    onError: fail,
  });
  const busy = moderate.isPending || updateMember.isPending || adminDelete.isPending
    || setFeatured.isPending || saveSettings.isPending;

  const btn = "flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-bold shadow-sm transition active:scale-95 disabled:opacity-60";
  const confirmBtn = (key: string, label: string, run: () => void) => confirmKey === key ? (<>
    <button type="button" disabled={busy} onClick={run} className={`${btn} bg-rose-600 text-white`}>
      নিশ্চিত {label}
    </button>
    <button type="button" onClick={() => setConfirmKey(null)} className={`${btn} bg-[var(--surface2)]`}>না</button>
  </>) : (
    <button type="button" onClick={() => setConfirmKey(key)} className={`${btn} bg-rose-500/10 text-rose-600`}>
      <Trash2 size={15} aria-hidden /> {label}
    </button>
  );

  const postRow = (post: Post) => (
    <article key={post.id} className={`card-shadow rise relative flex gap-3 overflow-hidden rounded-3xl bg-[var(--surface)] p-3 pl-4 ring-1 transition hover:shadow-md sm:gap-4 sm:p-4 sm:pl-5 ${post.status === "pending" ? "ring-amber-400/60" : "ring-[var(--border)]"}`}>
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${
        post.status === "pending" ? "from-amber-400 to-orange-500"
        : post.status === "approved" ? "from-emerald-400 to-teal-500"
        : post.status === "hidden" ? "from-slate-400 to-slate-500"
        : "from-rose-500 to-red-500"}`} />
      <button type="button" aria-label={post.title} onClick={() => onPost(post.id)}
        className="relative w-24 shrink-0 overflow-hidden rounded-2xl sm:w-40">
        <PostThumbImg post={post} alt={`${post.category} — ${post.thumbText}`}
          className="h-full min-h-[96px] w-full object-cover" />
        <span aria-hidden className="absolute left-1.5 top-1.5 max-w-[92%] truncate rounded-full bg-violet-700/90 px-2 py-0.5 text-[10px] font-bold text-white">{post.category}</span>
      </button>
      <div className="min-w-0 flex-1 py-0.5">
        <button type="button" onClick={() => onPost(post.id)} className="text-left">
          <h3 className="line-clamp-2 text-[16px] font-bold leading-snug sm:text-lg">
            {post.featured ? "📌 " : ""}{post.title}
          </h3>
        </button>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--dim)]">
          <button type="button" onClick={() => onProfile(post.author.username)}
            className="flex items-center gap-1.5 font-medium text-[var(--text)]">
            <Avatar member={post.author} size={22} />{post.author.name}
          </button>
          <span>{timeAgo(post.createdAt)}</span>
          <StatusBadge status={post.status} showLive />
          {post.featured && (
            <span className="rounded-full bg-amber-400/25 px-2.5 py-0.5 text-xs font-bold text-amber-700">📌 পিন করা</span>
          )}
          <span>👁 {bn(post.views)} · ❤️ {bn(post.likes)} · 💬 {bn(post.commentCount)}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {post.status === "pending" && (<>
            <button type="button" disabled={busy} onClick={() => moderate.mutate({ id: post.id, action: "approve" })}
              className={`${btn} bg-emerald-600 text-white`}><Check size={15} aria-hidden /> অনুমোদন</button>
            <button type="button" disabled={busy} onClick={() => moderate.mutate({ id: post.id, action: "reject" })}
              className={`${btn} bg-rose-600 text-white`}><X size={15} aria-hidden /> বাতিল</button>
          </>)}
          {post.status === "approved" && (
            <button type="button" disabled={busy} onClick={() => moderate.mutate({ id: post.id, action: "hide" })}
              className={`${btn} bg-amber-500/15 text-amber-700`}><EyeOff size={15} aria-hidden /> লুকান</button>
          )}
          {(post.status === "hidden" || post.status === "rejected") && (
            <button type="button" disabled={busy} onClick={() => moderate.mutate({ id: post.id, action: "approve" })}
              className={`${btn} bg-emerald-600 text-white`}><Eye size={15} aria-hidden /> live করুন</button>
          )}
          <button type="button" disabled={busy}
            onClick={() => setFeatured.mutate({ id: post.id, featured: !post.featured })}
            className={`${btn} ${post.featured ? "bg-amber-400 text-amber-950" : "bg-[var(--surface2)]"}`}>
            <Pin size={15} aria-hidden /> {post.featured ? "পিন সরান" : "পিন করুন"}
          </button>
          {confirmBtn(`post-${post.id}`, "ডিলিট", () => moderate.mutate({ id: post.id, action: "delete" }))}
        </div>
      </div>
    </article>
  );

  const tabs: Array<{ id: Tab; label: string; icon: LucideIcon; badge?: number }> = [
    { id: "dashboard", label: "ড্যাশবোর্ড", icon: LayoutDashboard },
    { id: "posts", label: "পোস্ট", icon: FileText, badge: ad?.counts.postsPending ?? data.pendingPosts.length },
    { id: "members", label: "সদস্য", icon: Users },
    { id: "comments", label: "কমেন্ট", icon: MessageCircle },
    { id: "qa", label: "Q&A", icon: HelpCircle },
    { id: "stories", label: "স্টোরি", icon: Sparkles },
    { id: "settings", label: "সেটিংস", icon: Megaphone },
  ];

  const statCard = (label: string, value: number, Icon: LucideIcon, grad: string, highlight = false) => (
    <div className={`group relative overflow-hidden rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-md ${highlight ? "ring-2 ring-amber-400/70" : "ring-[var(--border)]"}`}>
      <span aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${grad}`} />
      <span className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br ${grad} text-white shadow-md`}>
        <Icon size={20} aria-hidden />
      </span>
      <p className="mt-2.5 text-[26px] font-extrabold leading-none tracking-tight">{bn(value)}</p>
      <p className="mt-1 text-[13px] font-medium text-[var(--dim)]">{label}</p>
    </div>
  );
  const empty = (text: string) => (
    <div className="rounded-3xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-[var(--dim)]">
      <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-500 text-white shadow-lg shadow-violet-700/25">
        <Sparkles size={26} aria-hidden />
      </span>
      <p className="font-medium">{text}</p>
    </div>
  );
  const sectionTitle = (Icon: LucideIcon, text: string) => (
    <h2 className="mb-3 mt-8 flex items-center gap-2.5 text-lg font-extrabold sm:text-xl">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-700/10 text-[var(--accent)]">
        <Icon size={17} aria-hidden />
      </span>
      {text}
    </h2>
  );
  const listRow = (key: string, title: string, meta: string, body: string, del: () => void) => (
    <article key={key} className="card-shadow rise relative overflow-hidden rounded-3xl bg-[var(--surface)] p-4 pl-5 ring-1 ring-[var(--border)]">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-violet-600 to-blue-500" />
      <h3 className="line-clamp-2 font-bold leading-snug">{title}</h3>
      <p className="mt-1 inline-block rounded-full bg-[var(--surface2)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--dim)]">{meta}</p>
      {body && <p className="mt-1.5 line-clamp-3 text-sm text-[var(--dim)]">{body}</p>}
      <div className="mt-3 flex flex-wrap gap-2">{confirmBtn(key, "ডিলিট", del)}</div>
    </article>
  );

  const filteredPosts = (ad?.posts ?? []).filter((p) =>
    (postFilter === "all" || p.status === postFilter)
    && (!postSearch.trim()
      || p.title.toLowerCase().includes(postSearch.trim().toLowerCase())
      || p.author.name.toLowerCase().includes(postSearch.trim().toLowerCase())));
  const filteredMembers = (ad?.members ?? []).filter((m) =>
    !memberSearch.trim()
    || m.name.toLowerCase().includes(memberSearch.trim().toLowerCase())
    || m.username.toLowerCase().includes(memberSearch.trim().toLowerCase()));
  const settingsAnnouncement = announcement ?? ad?.settings.announcement ?? "";
  const settingsMaintenance = maintenance ?? ad?.settings.maintenance ?? false;

  return (
    <main className="mx-auto max-w-6xl px-3 py-5 pb-10 sm:px-4 sm:py-6">
      {/* Admin hero strip */}
      <section className="relative overflow-hidden rounded-[28px] p-5 text-white shadow-lg shadow-violet-900/25 sm:p-6"
        style={{ background: "var(--header-gradient)" }}>
        <span aria-hidden className="hero-aurora -right-16 -top-24 h-64 w-64 bg-fuchsia-300/40" />
        <span aria-hidden className="hero-aurora hero-aurora-b -bottom-28 left-[38%] h-56 w-56 bg-cyan-300/30" />
        <span aria-hidden className="absolute -right-10 -top-14 h-44 w-44 rounded-[36px] bg-white/10 ring-1 ring-white/20" />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:gap-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[18px] bg-amber-400 text-amber-950 shadow-lg shadow-amber-900/30 ring-1 ring-white/40 sm:h-14 sm:w-14 sm:rounded-[20px]">
                <ShieldCheck size={28} aria-hidden />
              </span>
              <h1 className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[22px] font-extrabold leading-tight tracking-tight sm:text-[26px]">
                অ্যাডমিন প্যানেল
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold ring-1 ring-white/30">/admin</span>
                {demoMode && (
                  <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-amber-950">🧪 ডেমো মোড</span>
                )}
              </h1>
            </div>
            <p className="mt-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-200">Dalim BD · Control Room</p>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-white/85">
              স্বাগতম{auth.profile ? `, ${auth.profile.name.split(" ")[0]}` : ""}! পুরো সাইট এখান থেকেই control করুন।
              {demoMode ? " ডেটা শুধু এই ব্রাউজারেই থাকবে।" : ""}
            </p>
          </div>
          {ad && (
            <div className="grid shrink-0 grid-cols-3 gap-2 md:flex">
              <span className="rounded-2xl bg-white/15 px-2 py-2.5 text-center ring-1 ring-white/25 backdrop-blur-sm md:px-4">
                <span className="block text-lg font-extrabold leading-none">{bn(ad.counts.members)}</span>
                <span className="mt-1 block whitespace-nowrap text-[11px] font-medium text-white/80">সদস্য</span>
              </span>
              <span className="rounded-2xl bg-white/15 px-2 py-2.5 text-center ring-1 ring-white/25 backdrop-blur-sm md:px-4">
                <span className="block text-lg font-extrabold leading-none">{bn(ad.counts.postsApproved)}</span>
                <span className="mt-1 block whitespace-nowrap text-[11px] font-medium text-white/80">live পোস্ট</span>
              </span>
              <span className={`rounded-2xl px-2 py-2.5 text-center ring-1 backdrop-blur-sm md:px-4 ${ad.counts.postsPending > 0 ? "bg-rose-600 ring-rose-300/50" : "bg-white/15 ring-white/25"}`}>
                <span className="block text-lg font-extrabold leading-none">{bn(ad.counts.postsPending)}</span>
                <span className="mt-1 block whitespace-nowrap text-[11px] font-medium text-white/85">অপেক্ষায়</span>
              </span>
            </div>
          )}
        </div>
      </section>

      <nav aria-label="অ্যাডমিন মেনু"
        className="no-scrollbar sticky top-[68px] z-30 mt-4 flex gap-1.5 overflow-x-auto rounded-[22px] bg-[var(--surface)]/92 p-1.5 shadow-lg shadow-violet-900/10 ring-1 ring-[var(--border)] backdrop-blur-xl sm:top-[76px]">
        {tabs.map(({ id, label, icon: Icon, badge }) => (
          <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-sm font-bold transition active:scale-95 sm:flex-1 sm:justify-center ${
              tab === id
                ? "bg-gradient-to-r from-violet-700 to-blue-600 text-white shadow-md shadow-violet-700/30"
                : "text-[var(--dim)] hover:bg-[var(--surface2)] hover:text-[var(--text)]"}`}>
            <Icon size={17} aria-hidden /> {label}
            {badge ? (
              <span className={`rounded-full px-1.5 text-[11px] font-extrabold ${tab === id ? "bg-white text-rose-600" : "bg-rose-600 text-white"}`}>{bn(badge)}</span>
            ) : null}
          </button>
        ))}
      </nav>

      {admin.isPending && <div className="skeleton mt-6 h-64 rounded-3xl" aria-label="লোড হচ্ছে" />}
      {admin.error && (
        <div className="mt-6 rounded-3xl bg-[var(--surface)] p-8 text-center shadow-sm">
          <p className="mb-3">অ্যাডমিন ডেটা লোড করা যায়নি। Supabase-এ
            <b> admin-panel-update.sql</b> রান করা হয়েছে কিনা দেখুন।</p>
          <button type="button" onClick={() => void admin.refetch()}
            className="rounded-full bg-violet-700 px-5 py-2 font-semibold text-white">আবার চেষ্টা করুন</button>
        </div>
      )}

      {ad && tab === "dashboard" && (<>
        {ad.counts.postsPending > 0 && (
          <button type="button"
            onClick={() => { setPostFilter("pending"); setTab("posts"); }}
            className="rise mt-5 flex w-full items-center gap-3 rounded-3xl bg-gradient-to-r from-amber-500 to-orange-500 p-4 text-left text-white shadow-lg shadow-amber-600/25 transition hover:brightness-105 active:scale-[0.99]">
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/40">
              <Clock size={22} aria-hidden />
              <span aria-hidden className="absolute -right-1 -top-1 h-3 w-3 animate-pulse rounded-full bg-rose-600 ring-2 ring-white" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold">{bn(ad.counts.postsPending)}টি পোস্ট অনুমোদনের অপেক্ষায়</span>
              <span className="block text-sm text-white/85">চাপ দিলেই pending পোস্টগুলো review করতে পারবেন</span>
            </span>
            <span aria-hidden className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-sm font-extrabold text-amber-700">Review</span>
          </button>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {statCard("মোট সদস্য", ad.counts.members, Users, "from-violet-600 to-blue-500")}
          {statCard("live পোস্ট", ad.counts.postsApproved, CheckCheck, "from-emerald-500 to-teal-500")}
          {statCard("অনুমোদনের অপেক্ষায়", ad.counts.postsPending, Clock, "from-amber-500 to-orange-500", ad.counts.postsPending > 0)}
          {statCard("লুকানো পোস্ট", ad.counts.postsHidden, EyeOff, "from-slate-500 to-slate-600")}
          {statCard("বাতিল পোস্ট", ad.counts.postsRejected, X, "from-rose-500 to-red-500")}
          {statCard("কমেন্ট", ad.counts.comments, MessageCircle, "from-sky-500 to-blue-600")}
          {statCard("প্রশ্ন", ad.counts.questions, HelpCircle, "from-fuchsia-500 to-violet-600")}
          {statCard("উত্তর", ad.counts.answers, Sparkles, "from-amber-400 to-yellow-500")}
          {statCard("স্টোরি", ad.counts.stories, Flame, "from-pink-500 to-rose-500")}
          {statCard("ban করা সদস্য", ad.counts.banned, Ban, "from-red-600 to-rose-700")}
        </div>
        {sectionTitle(Clock, "সাম্প্রতিক pending পোস্ট")}
        {ad.posts.filter((p) => p.status === "pending").length === 0
          ? empty("এখন কোনো পোস্ট অনুমোদনের অপেক্ষায় নেই। 🎉")
          : <div className="space-y-3">
              {ad.posts.filter((p) => p.status === "pending").slice(0, 5).map(postRow)}
            </div>}
        {sectionTitle(UserPlus, "নতুন সদস্য")}
        <div className="space-y-2">
          {ad.members.slice(0, 5).map((m) => (
            <button key={m.id} type="button" onClick={() => onProfile(m.username)}
              className="flex w-full items-center gap-3 rounded-3xl bg-[var(--surface)] p-3 text-left shadow-sm ring-1 ring-[var(--border)] transition hover:-translate-y-0.5 hover:shadow-md hover:ring-violet-300">
              <Avatar member={m as Member} size={40} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-bold">{m.name}</span>
                  {m.role === "অ্যাডমিন" && (
                    <span className="shrink-0 rounded-full bg-amber-400/25 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">অ্যাডমিন</span>
                  )}
                  {m.banned && (
                    <span className="shrink-0 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-extrabold text-rose-600">🚫 ban</span>
                  )}
                </span>
                <span className="block truncate text-sm text-[var(--dim)]">@{m.username} · {m.role}</span>
              </span>
              <span className="shrink-0 rounded-full bg-violet-700/10 px-2.5 py-1 text-[13px] font-bold text-[var(--accent)]">{bn(m.points)} পয়েন্ট</span>
            </button>
          ))}
        </div>
      </>)}

      {ad && tab === "posts" && (<>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {([["all", "সব"], ["pending", "⏳ অপেক্ষায়"], ["approved", "✅ live"],
             ["hidden", "🙈 লুকানো"], ["rejected", "❌ বাতিল"]] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setPostFilter(id)}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                postFilter === id ? "bg-violet-700 text-white" : "bg-[var(--surface)] shadow-sm"}`}>
              {label}
            </button>
          ))}
          <label className="relative min-w-[180px] flex-1">
            <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input value={postSearch} onChange={(e) => setPostSearch(e.target.value)}
              placeholder="পোস্ট বা লেখক খুঁজুন…" aria-label="পোস্ট খুঁজুন"
              className="w-full rounded-full bg-[var(--surface)] py-2 pl-10 pr-4 shadow-sm outline-none ring-violet-500 focus:ring-2" />
          </label>
        </div>
        <div className="mt-4 space-y-3">
          {filteredPosts.length === 0 ? empty("এই filter-এ কোনো পোস্ট নেই।")
            : filteredPosts.map(postRow)}
        </div>
      </>)}

      {ad && tab === "members" && (<>
        <label className="relative mt-6 block">
          <Search size={17} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
          <input value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)}
            placeholder="সদস্যের নাম বা username খুঁজুন…" aria-label="সদস্য খুঁজুন"
            className="w-full rounded-full bg-[var(--surface)] py-2.5 pl-11 pr-4 shadow-sm outline-none ring-violet-500 focus:ring-2" />
        </label>
        <div className="mt-4 space-y-3">
          {filteredMembers.length === 0 ? empty("কোনো সদস্য পাওয়া যায়নি।")
            : filteredMembers.map((m) => {
              const isSelf = auth.profile?.id === m.id;
              return (
                <article key={m.id} className={`card-shadow rise rounded-3xl bg-[var(--surface)] p-4 ring-1 ${m.banned ? "opacity-75 ring-rose-400/50" : m.role === "অ্যাডমিন" ? "ring-amber-400/60" : "ring-[var(--border)]"}`}>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => onProfile(m.username)} aria-label={m.name}
                      className={m.role === "অ্যাডমিন" ? "rounded-full ring-2 ring-amber-400 ring-offset-2 ring-offset-[var(--surface)]" : ""}>
                      <Avatar member={m as Member} size={44} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 font-bold">
                        <span className="truncate">{m.name}</span>
                        {isSelf && (
                          <span className="shrink-0 rounded-full bg-violet-700 px-2 py-0.5 text-[11px] font-extrabold text-white">আপনি</span>
                        )}
                        {m.role === "অ্যাডমিন" ? (
                          <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-400/25 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
                            <ShieldCheck size={12} aria-hidden /> অ্যাডমিন
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[11px] font-bold text-[var(--dim)]">সদস্য</span>
                        )}
                        {m.banned && (
                          <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold text-white">🚫 ban</span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-[var(--dim)]">
                        @{m.username} · {bn(m.points)} পয়েন্ট · {bn(m.postCount)} পোস্ট
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {m.role === "অ্যাডমিন" ? (
                      <button type="button" disabled={busy || isSelf}
                        title={isSelf ? "নিজের অ্যাডমিন ক্ষমতা সরানো যাবে না" : undefined}
                        onClick={() => updateMember.mutate({ id: m.id, role: "সদস্য" })}
                        className={`${btn} bg-[var(--surface2)]`}>
                        <ShieldCheck size={15} aria-hidden /> অ্যাডমিন সরান
                      </button>
                    ) : (
                      <button type="button" disabled={busy}
                        onClick={() => updateMember.mutate({ id: m.id, role: "অ্যাডমিন" })}
                        className={`${btn} bg-violet-700 text-white`}>
                        <ShieldCheck size={15} aria-hidden /> অ্যাডমিন করুন
                      </button>
                    )}
                    <button type="button" disabled={busy}
                      onClick={() => updateMember.mutate({ id: m.id, pointsDelta: 50 })}
                      className={`${btn} bg-emerald-500/10 text-emerald-700`}>+৫০ পয়েন্ট</button>
                    <button type="button" disabled={busy}
                      onClick={() => updateMember.mutate({ id: m.id, pointsDelta: -50 })}
                      className={`${btn} bg-amber-500/10 text-amber-700`}>−৫০ পয়েন্ট</button>
                    {m.banned ? (
                      <button type="button" disabled={busy}
                        onClick={() => updateMember.mutate({ id: m.id, banned: false })}
                        className={`${btn} bg-emerald-600 text-white`}>
                        <Check size={15} aria-hidden /> ban তুলুন
                      </button>
                    ) : (
                      <button type="button" disabled={busy || isSelf}
                        title={isSelf ? "নিজেকে ban করা যাবে না" : undefined}
                        onClick={() => updateMember.mutate({ id: m.id, banned: true })}
                        className={`${btn} bg-rose-500/10 text-rose-600`}>
                        <Ban size={15} aria-hidden /> ban করুন
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
        </div>
      </>)}

      {ad && tab === "comments" && (
        <div className="mt-6 space-y-3">
          {ad.comments.length === 0 ? empty("কোনো কমেন্ট নেই।")
            : ad.comments.map((c) => listRow(
              `comment-${c.id}`, c.body,
              `${c.authorName} · ${timeAgo(c.createdAt)} · পোস্ট: ${c.postTitle}`, "",
              () => adminDelete.mutate({ kind: "comment", id: c.id })))}
        </div>
      )}

      {ad && tab === "qa" && (<>
        {sectionTitle(HelpCircle, `প্রশ্ন (${bn(ad.questions.length)})`)}
        <div className="space-y-3">
          {ad.questions.length === 0 ? empty("কোনো প্রশ্ন নেই।")
            : ad.questions.map((q) => listRow(
              `question-${q.id}`, q.title,
              `${q.authorName} · ${q.category} · ${bn(q.answerCount)} উত্তর · ${timeAgo(q.createdAt)}`, "",
              () => adminDelete.mutate({ kind: "question", id: q.id })))}
        </div>
        {sectionTitle(Sparkles, `উত্তর (${bn(ad.answers.length)})`)}
        <div className="space-y-3">
          {ad.answers.length === 0 ? empty("কোনো উত্তর নেই।")
            : ad.answers.map((a) => listRow(
              `answer-${a.id}`, a.body,
              `${a.authorName} · ${timeAgo(a.createdAt)} · প্রশ্ন: ${a.questionTitle}`, "",
              () => adminDelete.mutate({ kind: "answer", id: a.id })))}
        </div>
      </>)}

      {ad && tab === "stories" && (
        <div className="mt-6 space-y-3">
          {ad.stories.length === 0 ? empty("কোনো স্টোরি নেই।")
            : ad.stories.map((st) => listRow(
              `story-${st.id}`, st.text || "(ছবির স্টোরি)",
              `${st.authorName} · ${timeAgo(st.createdAt)}`, "",
              () => adminDelete.mutate({ kind: "story", id: st.id })))}
        </div>
      )}

      {ad && tab === "settings" && (
        <div className="mt-6 space-y-4">
          <section className="relative overflow-hidden rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--border)]">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-600 to-blue-500" />
            <h2 className="flex items-center gap-2.5 text-lg font-extrabold">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-blue-500 text-white shadow-md">
                <Megaphone size={18} aria-hidden />
              </span>
              ঘোষণা (announcement)
            </h2>
            <p className="mt-1 text-sm text-[var(--dim)]">
              লিখলে সাইটের উপরে banner হিসেবে সবাই দেখবে। খালি রাখলে দেখাবে না।
            </p>
            <textarea value={settingsAnnouncement} rows={3}
              onChange={(e) => setAnnouncement(e.target.value)}
              placeholder="যেমন: ঈদ উপলক্ষে নতুন ক্যাটাগরি এসেছে!"
              aria-label="ঘোষণার লেখা"
              className="mt-3 w-full rounded-2xl bg-[var(--surface2)] px-4 py-3 outline-none ring-violet-500 focus:ring-2" />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy}
                onClick={() => saveSettings.mutate({ announcement: settingsAnnouncement, maintenance: settingsMaintenance })}
                className={`${btn} bg-violet-700 text-white`}>ঘোষণা সেভ করুন</button>
              <button type="button" disabled={busy}
                onClick={() => { setAnnouncement(""); saveSettings.mutate({ announcement: "", maintenance: settingsMaintenance }); }}
                className={`${btn} bg-[var(--surface2)]`}>ঘোষণা মুছুন</button>
            </div>
          </section>
          <section className="relative overflow-hidden rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--border)]">
            <span aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${settingsMaintenance ? "from-rose-500 to-red-500" : "from-slate-400 to-slate-500"}`} />
            <h2 className="flex items-center gap-2.5 text-lg font-extrabold">
              <span className={`flex h-9 w-9 items-center justify-center rounded-2xl text-white shadow-md ${settingsMaintenance ? "bg-gradient-to-br from-rose-500 to-red-600" : "bg-gradient-to-br from-slate-500 to-slate-600"}`}>
                <ShieldCheck size={18} aria-hidden />
              </span>
              Maintenance mode
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${settingsMaintenance ? "bg-rose-600 text-white" : "bg-emerald-500/15 text-emerald-700"}`}>
                {settingsMaintenance ? "🔴 চালু" : "🟢 বন্ধ"}
              </span>
            </h2>
            <p className="mt-1 text-sm text-[var(--dim)]">
              চালু থাকলে সাধারণ visitor-রা শুধু রক্ষণাবেক্ষণের বার্তা দেখবে;
              আপনি অ্যাডমিন হিসেবে সাইট ও এই প্যানেল ব্যবহার করতে পারবেন।
            </p>
            <button type="button" disabled={busy} aria-pressed={settingsMaintenance}
              onClick={() => {
                const next = !settingsMaintenance;
                setMaintenance(next);
                saveSettings.mutate({ announcement: settingsAnnouncement, maintenance: next });
              }}
              className={`mt-3 flex items-center gap-2 rounded-full px-5 py-2.5 font-bold disabled:opacity-60 ${
                settingsMaintenance ? "bg-rose-600 text-white" : "bg-[var(--surface2)]"}`}>
              {settingsMaintenance ? "🔴 Maintenance চালু — বন্ধ করুন" : "⚪ Maintenance বন্ধ — চালু করুন"}
            </button>
          </section>
        </div>
      )}
    </main>
  );
}

