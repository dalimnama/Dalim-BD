import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp, Award, Ban, Bell, BellRing, Bookmark, Check, CheckCheck, ChevronDown, ChevronLeft,
  ChevronRight, Clock, Edit3, Eye, EyeOff, Flame, Heart, Home, ImagePlus, LayoutGrid, List,
  FileText, HelpCircle, LayoutDashboard, LogIn, LogOut, Megaphone, Menu, MessageCircle, Moon, PencilLine, Pin, Plus, Search, Send, ShieldCheck, Sparkles, Sun, ThumbsUp,
  Trash2, TrendingUp, Trophy, User, UserCheck, UserPlus, Users, X,
  type LucideIcon,
} from "lucide-react";
import catAi from "./assets/cat-ai";
import catAndroid from "./assets/cat-android";
import catApps from "./assets/cat-apps";
import catBlogger from "./assets/cat-blogger";
import catCommunity from "./assets/cat-community";
import catEarning from "./assets/cat-earning";
import catFacebook from "./assets/cat-facebook";
import catInternet from "./assets/cat-internet";
import catLifestyle from "./assets/cat-lifestyle";
import catProgramming from "./assets/cat-programming";
import catRom from "./assets/cat-rom";
import catTools from "./assets/cat-tools";
import catWindows from "./assets/cat-windows";
import catYoutube from "./assets/cat-youtube";
import {
  api, demoMode, getAuthState, resetPassword, signIn, signInWithGoogle,
  signOut, signUp, subscribeAuth, type ApiResponse, type AuthState,
} from "./api";


type HomeData = ApiResponse<typeof api, "getHome">;
type Post = HomeData["posts"][number];
type Member = HomeData["members"][number];
type Question = HomeData["questions"][number];
type Story = HomeData["stories"][number];
type View =
  | { kind: "home" }
  | { kind: "post"; id: number }
  | { kind: "community" }
  | { kind: "categories" }
  | { kind: "profile"; username: string }
  | { kind: "create" }
  | { kind: "members" }
  | { kind: "saved" }
  | { kind: "notifications" }
  | { kind: "admin" }
  | { kind: "auth" };

// Login state shared with every view. Browsing is public; actions that
// write (post/comment/like/story/question/answer/vote/follow/save) call
// requireAuth() first — in demo mode it always passes (labelled in UI).
type AuthCtxValue = {
  auth: AuthState;
  loggedIn: boolean;
  requireAuth: () => boolean;
  openAuth: () => void;
};
const AuthCtx = createContext<AuthCtxValue>({
  auth: { mode: demoMode ? "demo" : "supabase", loading: false, user: null, profile: null },
  loggedIn: false, requireAuth: () => true, openAuth: () => {},
});
const useAuth = () => useContext(AuthCtx);

const GRADIENTS: Record<string, string> = {
  violet: "linear-gradient(135deg,#4c1d95,#9333ea 55%,#ec4899)",
  blue: "linear-gradient(135deg,#1e3a8a,#2563eb 55%,#06b6d4)",
  pink: "linear-gradient(135deg,#831843,#db2777 55%,#f97316)",
  green: "linear-gradient(135deg,#064e3b,#059669 55%,#84cc16)",
  red: "linear-gradient(135deg,#7f1d1d,#dc2626 55%,#f97316)",
  teal: "linear-gradient(135deg,#134e4a,#0d9488 55%,#22d3ee)",
  orange: "linear-gradient(135deg,#7c2d12,#ea580c 55%,#facc15)",
  indigo: "linear-gradient(135deg,#312e81,#4f46e5 55%,#9333ea)",
  cyan: "linear-gradient(135deg,#164e63,#0891b2 55%,#34d399)",
  amber: "linear-gradient(135deg,#78350f,#d97706 55%,#f43f5e)",
  purple: "linear-gradient(135deg,#581c87,#7c3aed 55%,#2563eb)",
  slate: "linear-gradient(135deg,#1e293b,#475569 55%,#6d28d9)",
  rose: "linear-gradient(135deg,#881337,#e11d48 55%,#fb923c)",
  sky: "linear-gradient(135deg,#0c4a6e,#0284c7 55%,#818cf8)",
};
const grad = (g: string) => GRADIENTS[g] ?? GRADIENTS.violet;

const CATEGORY_IMAGES: Record<string, string> = {
  "Technology Updates": catAi as string,
  "Android Tips": catAndroid as string,
  "Facebook tricks": catFacebook as string,
  "Online Earning": catEarning as string,
  "Youtube": catYoutube as string,
  "Tools": catTools as string,
  "LifeStyle": catLifestyle as string,
  "Guidelines": catCommunity as string,
  "Programming": catProgramming as string,
  "Internet Offers": catInternet as string,
  "Android Custom Rom": catRom as string,
  "Apps review": catApps as string,
  "Blogger": catBlogger as string,
  "Windows PC": catWindows as string,
};
const catImage = (category: string) => CATEGORY_IMAGES[category] ?? (catAi as string);

type PickedImage = { dataBase64: string; mimeType: "image/jpeg"; previewUrl: string };

/** Reads a picked photo, shrinks it to at most 1280px and returns JPEG base64. */
function pickImage(file: File, maxDim = 1280, quality = 0.85): Promise<PickedImage> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) { reject(new Error("ছবির ফাইল দিন")); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d) { reject(new Error("ছবি পড়া যায়নি")); return; }
      ctx2d.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      resolve({ dataBase64: dataUrl.split(",")[1] ?? "", mimeType: "image/jpeg", previewUrl: dataUrl });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("ছবি পড়া যায়নি")); };
    img.src = url;
  });
}
const bn = (n: number) => n.toLocaleString("bn-BD");
function timeAgo(iso: string): string {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 3600) return `${bn(Math.max(1, Math.floor(s / 60)))} মিনিট আগে`;
  if (s < 86400) return `${bn(Math.floor(s / 3600))} ঘণ্টা আগে`;
  if (s < 86400 * 30) return `${bn(Math.floor(s / 86400))} দিন আগে`;
  return new Date(iso).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" });
}
const initial = (name: string) => name.trim().charAt(0) || "D";
const readMins = (body: string) => Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 160));
function levelOf(points: number) {
  if (points >= 1000) return { label: "লেজেন্ড", next: null as number | null, floor: 1000 };
  if (points >= 700) return { label: "এক্সপার্ট", next: 1000, floor: 700 };
  if (points >= 400) return { label: "অভিজ্ঞ", next: 700, floor: 400 };
  if (points >= 150) return { label: "সক্রিয় সদস্য", next: 400, floor: 150 };
  return { label: "নতুন সদস্য", next: 150, floor: 0 };
}

function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className="inline-flex items-baseline gap-[0.3em] whitespace-nowrap text-[24px] font-extrabold leading-none tracking-tight sm:text-[27px]">
      <span className={onDark ? "text-[var(--header-text)]" : "text-[var(--text)]"}>Dalim</span>
      <span className={onDark ? "text-violet-200" : "text-[var(--accent)]"}>BD</span>
      <span aria-hidden className={`-ml-[0.18em] h-[5px] w-[5px] shrink-0 self-end rounded-full ${onDark ? "bg-fuchsia-300" : "bg-fuchsia-500"}`} />
    </span>
  );
}

function Avatar({ member, size = 28 }: {
  member: { name: string; color: string; avatarUrl?: string | null }; size?: number;
}) {
  if (member.avatarUrl) {
    return (
      <img src={member.avatarUrl} alt="" aria-hidden draggable={false}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }} />
    );
  }
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ width: size, height: size, background: member.color, fontSize: size * 0.45 }}>
      {initial(member.name)}
    </span>
  );
}

function Thumb({ post, tall = false }: { post: Post; tall?: boolean }) {
  return (
    <div className={`relative w-full overflow-hidden ${tall ? "aspect-[16/9]" : "aspect-[16/8]"}`}
      style={{ background: grad(post.gradient) }}>
      <img src={post.imageUrl ?? catImage(post.category)} alt={`${post.category} — ${post.thumbText}`}
        className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
      <span aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(0,0,0,.18) 0%,rgba(0,0,0,0) 38%,rgba(0,0,0,.72) 100%)" }} />
      <span aria-hidden className="absolute left-3 top-3 rounded-full bg-violet-700/90 px-2.5 py-0.5 text-[11px] font-bold text-white">{post.category}</span>
      {post.featured && (
        <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
          <Pin size={11} aria-hidden /> পিন করা
        </span>
      )}
      <p className="absolute inset-x-0 bottom-0 px-4 pb-3 text-left text-lg font-bold leading-snug text-white drop-shadow sm:text-xl">{post.thumbText}</p>
    </div>
  );
}

/* ---------------- Stories (Facebook-style) ---------------- */
const SEEN_STORIES_KEY = "dalimbd-seen-stories";
function loadSeenStories(): Set<number> {
  try {
    const raw = localStorage.getItem(SEEN_STORIES_KEY);
    return new Set(raw ? (JSON.parse(raw) as number[]) : []);
  } catch { return new Set(); }
}
function markStorySeen(id: number) {
  try {
    const seen = loadSeenStories();
    seen.add(id);
    localStorage.setItem(SEEN_STORIES_KEY, JSON.stringify([...seen].slice(-300)));
  } catch { /* storage blocked */ }
}
type StoryGroup = {
  author: Story["author"]; stories: Story[]; unseen: boolean; latest: string;
};
// Group stories per member (oldest→newest inside a group, like Facebook).
// Order: own group first, then unseen, then seen — newest first in each.
function groupStories(stories: Story[], seen: Set<number>): StoryGroup[] {
  const map = new Map<number, StoryGroup>();
  for (const st of stories) {
    const g = map.get(st.author.id);
    if (g) { g.stories.push(st); g.latest = st.createdAt; }
    else map.set(st.author.id, { author: st.author, stories: [st], unseen: false, latest: st.createdAt });
  }
  const groups = [...map.values()];
  groups.forEach((g) => { g.unseen = g.stories.some((st) => !seen.has(st.id)); });
  return groups.sort((a, b) =>
    Number(b.author.isMe) - Number(a.author.isMe)
    || Number(b.unseen) - Number(a.unseen)
    || b.latest.localeCompare(a.latest));
}

/* Fade-up reveal as sections/cards scroll into view, one after another.
   Lightweight IntersectionObserver; reduced-motion shows content at once. */
function Reveal({ children, delay = 0, className = "" }: {
  children: ReactNode; delay?: number; className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || !("IntersectionObserver" in window)) { setShown(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect(); }
    }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal ${shown ? "reveal-in" : ""} ${className}`}
      style={{ ["--reveal-delay" as string]: `${delay}ms` }}>
      {children}
    </div>
  );
}

const STORY_DURATION = 5000;
function StoryViewer({ groups, startAuthorId, onClose, flash, invalidate }: {
  groups: StoryGroup[]; startAuthorId: number;
  onClose: () => void; flash: (m: string) => void; invalidate: () => void;
}) {
  const { requireAuth } = useAuth();
  const [gIdx, setGIdx] = useState(() =>
    Math.max(0, groups.findIndex((g) => g.author.id === startAuthorId)));
  const [sIdx, setSIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dir, setDir] = useState<1 | -1>(1);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [likeState, setLikeState] = useState<Record<number, { liked: boolean; likes: number }>>({});
  const holdTimer = useRef<number | null>(null);
  const heldRef = useRef(false);
  const touchX = useRef<number | null>(null);

  const group = groups[gIdx];
  const story = group?.stories[Math.min(sIdx, group.stories.length - 1)];

  const goNext = () => {
    if (!group) return;
    setDir(1); setConfirmDelete(false);
    if (sIdx < group.stories.length - 1) setSIdx(sIdx + 1);
    else if (gIdx < groups.length - 1) { setGIdx(gIdx + 1); setSIdx(0); }
    else onClose();
  };
  const goPrev = () => {
    setDir(-1); setConfirmDelete(false);
    if (sIdx > 0) setSIdx(sIdx - 1);
    else if (gIdx > 0) { setGIdx(gIdx - 1); setSIdx(groups[gIdx - 1]!.stories.length - 1); }
    else setProgress(0);
  };

  // Mark seen + restart the timer whenever the visible story changes.
  useEffect(() => {
    if (story) markStorySeen(story.id);
    setProgress(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id]);

  useEffect(() => {
    if (!story || paused || confirmDelete) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      setProgress((pr) => {
        const next = pr + dt / STORY_DURATION;
        if (next >= 1) { window.setTimeout(goNext, 0); return 1; }
        return next;
      });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id, paused, confirmDelete, gIdx, sIdx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gIdx, sIdx, groups]);

  const like = useMutation({
    mutationFn: (id: number) => api.toggleStoryLike({ storyId: id }),
    onSuccess: (r, id) => {
      setLikeState((m) => {
        const cur = m[id] ?? { liked: story?.liked ?? false, likes: story?.likes ?? 0 };
        return { ...m, [id]: { liked: r.liked, likes: Math.max(0, cur.likes + (r.liked ? 1 : -1)) } };
      });
      invalidate();
    },
    onError: (e) => flash(e instanceof Error ? e.message : "লাইক করা যায়নি"),
  });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteStory({ id }),
    onSuccess: () => { flash("স্টোরি ডিলিট হয়েছে"); invalidate(); onClose(); },
    onError: (e) => flash(e instanceof Error ? e.message : "ডিলিট করা যায়নি"),
  });

  if (!group || !story) return null;
  const likeInfo = likeState[story.id] ?? { liked: story.liked, likes: story.likes };
  const isTextStory = !story.imageUrl;

  const pressStart = () => {
    heldRef.current = false;
    holdTimer.current = window.setTimeout(() => { heldRef.current = true; setPaused(true); }, 220);
  };
  const pressEnd = () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    if (heldRef.current) setPaused(false);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`${group.author.name}-এর স্টোরি`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 backdrop-blur-sm sm:p-4"
      onClick={onClose}>
      <div key={story.id}
        className={`relative h-full w-full overflow-hidden bg-black text-white shadow-2xl sm:aspect-[9/16] sm:h-auto sm:max-h-[92vh] sm:max-w-[420px] sm:rounded-[28px] ${dir === 1 ? "story-in-right" : "story-in-left"}`}
        style={isTextStory ? { background: grad(story.gradient) } : undefined}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={pressStart} onPointerUp={pressEnd} onPointerLeave={pressEnd}
        onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => {
          const x = e.changedTouches[0]?.clientX;
          if (touchX.current !== null && x !== undefined) {
            const dx = x - touchX.current;
            if (dx < -48) goNext();
            else if (dx > 48) goPrev();
          }
          touchX.current = null;
        }}>
        {!isTextStory && (
          <img src={story.imageUrl!} alt={`${group.author.name}-এর স্টোরির ছবি`}
            className="story-zoom absolute inset-0 h-full w-full object-cover" draggable={false} />
        )}
        <span aria-hidden className="absolute inset-0"
          style={{ background: "linear-gradient(180deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,0) 26%,rgba(0,0,0,0) 58%,rgba(0,0,0,.72) 100%)" }} />

        {/* Progress bars — one per story of this member */}
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1.5 pt-safe">
          {group.stories.map((st, i) => (
            <span key={st.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
              <span className="block h-full rounded-full bg-white"
                style={{ width: `${i < sIdx ? 100 : i === sIdx ? Math.min(100, progress * 100) : 0}%` }} />
            </span>
          ))}
        </div>

        {/* Author header */}
        <div className="absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 px-4 pb-2 pt-8">
          <span className="rounded-full p-[2.5px]" style={{ background: "linear-gradient(135deg,#7c3aed,#2563eb)" }}>
            <span className="block rounded-full border-2 border-black/40">
              <Avatar member={group.author} size={38} />
            </span>
          </span>
          <div className="min-w-0">
            <p className="truncate font-bold leading-tight drop-shadow">
              {group.author.name}{story.isMine ? " (আপনি)" : ""}
            </p>
            <p className="text-xs text-white/85">{timeAgo(story.createdAt)}</p>
          </div>
          {paused && <span className="ml-1 rounded-full bg-black/45 px-2.5 py-1 text-xs font-semibold">বিরতি</span>}
          <button type="button" aria-label="স্টোরি বন্ধ করুন" onClick={onClose}
            className="ml-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/35 backdrop-blur transition hover:bg-black/55 active:scale-95">
            <X size={20} aria-hidden />
          </button>
        </div>

        {/* Tap zones: left = previous, right = next */}
        <button type="button" aria-label="আগের স্টোরি"
          className="absolute inset-y-0 left-0 z-10 w-[30%] cursor-default"
          onClick={() => { if (!heldRef.current) goPrev(); }} />
        <button type="button" aria-label="পরের স্টোরি"
          className="absolute inset-y-0 right-0 z-10 w-[30%] cursor-default"
          onClick={() => { if (!heldRef.current) goNext(); }} />
        {gIdx > 0 && (
          <span aria-hidden className="absolute left-2 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-black/30 p-1.5 sm:block">
            <ChevronLeft size={18} />
          </span>
        )}
        {gIdx < groups.length - 1 && (
          <span aria-hidden className="absolute right-2 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-black/30 p-1.5 sm:block">
            <ChevronRight size={18} />
          </span>
        )}

        {/* Text / caption */}
        {story.text && (
          isTextStory ? (
            <div className="absolute inset-0 z-[5] flex items-center justify-center px-8">
              <p className="text-center text-[32px] font-bold leading-snug drop-shadow-lg">{story.text}</p>
            </div>
          ) : (
            <p className="absolute inset-x-5 bottom-24 z-[5] text-center text-xl font-bold leading-snug drop-shadow-lg">
              {story.text}
            </p>
          )
        )}

        {/* Bottom actions */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex items-center gap-2 px-4 pb-5 pb-safe">
          {confirmDelete ? (
            <>
              <p className="flex-1 text-sm font-semibold">স্টোরিটা ডিলিট করবেন?</p>
              <button type="button" onClick={() => setConfirmDelete(false)}
                className="rounded-full bg-white/20 px-4 py-2 text-sm font-bold backdrop-blur active:scale-95">না</button>
              <button type="button" disabled={del.isPending} onClick={() => del.mutate(story.id)}
                className="rounded-full bg-rose-600 px-4 py-2 text-sm font-bold active:scale-95">
                {del.isPending ? "মুছছে…" : "হ্যাঁ, ডিলিট"}
              </button>
            </>
          ) : (
            <>
              <button type="button" aria-label={likeInfo.liked ? "লাইক সরান" : "স্টোরিতে লাইক দিন"}
                aria-pressed={likeInfo.liked}
                onClick={() => { if (requireAuth()) like.mutate(story.id); }}
                className="flex items-center gap-1.5 rounded-full bg-black/35 py-2 pl-3 pr-4 font-bold backdrop-blur transition active:scale-95">
                <Heart size={20} aria-hidden fill={likeInfo.liked ? "#f43f5e" : "none"}
                  className={`${likeInfo.liked ? "heart-burst text-rose-500" : "text-white"}`} />
                {bn(likeInfo.likes)}
              </button>
              <span className="text-xs font-medium text-white/75">
                {bn(sIdx + 1)} / {bn(group.stories.length)}
              </span>
              {story.isMine && (
                <button type="button" aria-label="নিজের স্টোরি ডিলিট করুন"
                  onClick={() => setConfirmDelete(true)}
                  className="ml-auto flex items-center gap-1.5 rounded-full bg-black/35 px-3.5 py-2 text-sm font-bold backdrop-blur transition hover:bg-rose-600/80 active:scale-95">
                  <Trash2 size={16} aria-hidden /> ডিলিট
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>(() =>
    window.location.pathname.replace(/\/+$/, "") === "/admin"
      ? { kind: "admin" } : { kind: "home" });
  const [dark, setDark] = useState(() => localStorage.getItem("forum-theme") === "dark");
  const [search, setSearch] = useState("");
  const [openMenu, setOpenMenu] = useState<"cat" | "profile" | "mobile" | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [storyViewer, setStoryViewer] = useState<{ groups: StoryGroup[]; authorId: number } | null>(null);
  const [seenTick, setSeenTick] = useState(0);
  const [notice, setNotice] = useState("");
  const [auth, setAuth] = useState<AuthState>({
    mode: demoMode ? "demo" : "supabase", loading: !demoMode, user: null, profile: null,
  });
  const [scrollY, setScrollY] = useState(0);
  useEffect(() => {
    const onScroll = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => { localStorage.setItem("forum-theme", dark ? "dark" : "light"); }, [dark]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [view]);
  // /admin URL: entering the panel sets it, leaving clears it to /.
  // The auth view keeps /admin so login returns straight to the panel.
  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, "");
    if (view.kind === "admin" && path !== "/admin") {
      window.history.pushState(null, "", "/admin");
    } else if (view.kind !== "admin" && view.kind !== "auth" && path === "/admin") {
      window.history.pushState(null, "", "/");
    }
  }, [view]);
  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname.replace(/\/+$/, "");
      setView(path === "/admin" ? { kind: "admin" } : { kind: "home" });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Refetch every 30s so other visitors' new posts/likes appear without
  // a manual reload (Supabase mode). Design is unchanged.
  const home = useQuery({ queryKey: ["home"], queryFn: () => api.getHome({}), refetchInterval: 30_000 });
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["home"] });
    void queryClient.invalidateQueries({ queryKey: ["post"] });
    void queryClient.invalidateQueries({ queryKey: ["answers"] });
    void queryClient.invalidateQueries({ queryKey: ["admin"] });
  };
  const flash = (msg: string) => { setNotice(msg); window.setTimeout(() => setNotice(""), 2600); };

  // Keep login state in sync (initial load, login/logout, Google redirect).
  useEffect(() => {
    let alive = true;
    const apply = (next: AuthState) => {
      if (!alive) return;
      setAuth(next);
      invalidate();
    };
    void getAuthState().then(apply).catch(() => {
      if (alive) setAuth((a) => ({ ...a, loading: false }));
    });
    const unsub = subscribeAuth(apply);
    return () => { alive = false; unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loggedIn = demoMode || Boolean(auth.user);
  const isAdmin = Boolean(auth.profile?.isAdmin);
  const openAuth = () => { setOpenMenu(null); setView({ kind: "auth" }); };
  const requireAuth = (): boolean => {
    if (loggedIn) return true;
    flash("আগে লগইন করুন");
    openAuth();
    return false;
  };
  const goAdmin = () => { setOpenMenu(null); setView({ kind: "admin" }); };
  const banned = Boolean(auth.profile?.banned);
  const canWrite = (): boolean => {
    if (!requireAuth()) return false;
    if (banned) {
      flash("আপনার অ্যাকাউন্ট নিষিদ্ধ (banned) — পোস্ট/কমেন্ট করা যাবে না");
      return false;
    }
    return true;
  };
  const goCreate = () => { if (canWrite()) setView({ kind: "create" }); };
  const goMyProfile = () => {
    if (!requireAuth()) return;
    if (auth.profile) openProfile(auth.profile.username);
  };
  const doSignOut = () => {
    setOpenMenu(null);
    void signOut().then(() => { flash("লগআউট হয়েছে"); setView({ kind: "home" }); });
  };

  const like = useMutation({ mutationFn: (postId: number) => api.toggleLike({ postId }), onSuccess: invalidate, onError: () => flash("লাইক দেওয়া যায়নি, আবার চেষ্টা করুন") });
  const save = useMutation({ mutationFn: (postId: number) => api.toggleSave({ postId }), onSuccess: invalidate, onError: () => flash("সেভ করা যায়নি") });
  const follow = useMutation({ mutationFn: (username: string) => api.toggleFollow({ username }),
    onSuccess: (r) => { invalidate(); flash(r.following ? "ফলো করা হয়েছে" : "আনফলো করা হয়েছে"); },
    onError: () => flash("ফলো করা যায়নি") });
  const vote = useMutation({ mutationFn: (questionId: number) => api.voteQuestion({ questionId }), onSuccess: invalidate, onError: () => flash("ভোট দেওয়া যায়নি") });
  const guardedLike = (id: number) => { if (canWrite()) like.mutate(id); };
  const guardedSave = (id: number) => { if (requireAuth()) save.mutate(id); };
  const guardedFollow = (u: string) => { if (requireAuth()) follow.mutate(u); };
  const guardedVote = (id: number) => { if (canWrite()) vote.mutate(id); };

  const data = home.data;
  const maintenanceBlock = Boolean(data?.maintenance) && !isAdmin
    && view.kind !== "admin" && view.kind !== "auth";
  const filteredPosts = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.posts.filter((p) =>
      (!category || p.category === category) &&
      (!q || p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q) || p.author.name.toLowerCase().includes(q)));
  }, [data, category, search]);

  const openPost = (id: number) => setView({ kind: "post", id });
  const openProfile = (username: string) => setView({ kind: "profile", username });
  const goSearch = () => {
    setOpenMenu(null); setView({ kind: "home" });
    window.setTimeout(() => document.getElementById("big-search")?.focus(), 80);
  };
  const goCategory = (name: string | null) => { setCategory(name); setView({ kind: "home" }); };

  return (
    <AuthCtx.Provider value={{ auth, loggedIn, requireAuth, openAuth }}>
    <div className={`${dark ? "forum-dark" : ""} min-h-screen overflow-x-clip bg-[var(--bg)] text-[var(--text)]`}>
      {/* Header — reference style with dropdown menus */}
      {openMenu && (
        <button type="button" aria-label="মেনু বন্ধ করুন" onClick={() => setOpenMenu(null)}
          className="fixed inset-0 z-30 cursor-default bg-black/20" />
      )}
      {view.kind === "admin" ? (
      <header className="sticky top-0 z-40 pt-safe">
        <div className={`relative text-white transition-shadow duration-300 ${scrollY > 8 ? "shadow-[0_12px_32px_rgba(76,29,149,0.38)]" : "shadow-none"}`}
          style={{ background: "var(--header-gradient)" }}>
          <div className="relative mx-auto flex h-[60px] max-w-6xl items-center gap-2.5 px-3 sm:h-[68px] sm:px-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-amber-950 shadow-md shadow-amber-900/30 ring-1 ring-white/40">
              <ShieldCheck size={22} aria-hidden />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="flex items-center gap-2">
                <span className="truncate text-[17px] font-extrabold tracking-tight sm:text-lg">Dalim BD</span>
                <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-950">Admin</span>
                {data && data.pendingPosts.length > 0 && (
                  <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">{bn(data.pendingPosts.length)}টি অপেক্ষায়</span>
                )}
              </span>
              <span className="block truncate text-xs font-medium text-white/80">অ্যাডমিন প্যানেল — পুরো সাইট এখান থেকে control করুন</span>
            </span>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button type="button" aria-label={dark ? "লাইট মোড" : "ডার্ক মোড"} onClick={() => setDark((v) => !v)}
                className="hidden h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 transition hover:bg-white/25 active:scale-95 sm:flex">
                {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
              </button>
              {loggedIn && auth.profile && (
                <span className="hidden items-center gap-2 rounded-full bg-white/15 py-1 pl-1 pr-3 ring-1 ring-white/30 md:flex">
                  <Avatar member={auth.profile as Member} size={28} />
                  <span className="max-w-[110px] truncate text-sm font-semibold">{auth.profile.name.split(" ")[0]}</span>
                </span>
              )}
              <button type="button" aria-label="সাইটে ফিরুন (হোম)" onClick={() => { setOpenMenu(null); goCategory(null); }}
                className="flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 font-bold text-violet-700 shadow-md shadow-violet-900/25 transition hover:bg-violet-50 active:scale-95 sm:px-4">
                <Home size={17} aria-hidden />
                <span className="hidden sm:inline">সাইটে ফিরুন</span>
                <span className="sm:hidden">হোম</span>
              </button>
            </div>
          </div>
        </div>
      </header>
      ) : (
      <header className="sticky top-0 z-40 pt-safe">
        <div className={`relative text-white transition-shadow duration-300 ${scrollY > 8 ? "shadow-[0_12px_32px_rgba(76,29,149,0.38)]" : "shadow-none"}`}
          style={{ background: "var(--header-gradient)" }}>
          <div className="relative mx-auto flex h-[60px] max-w-6xl items-center gap-2 px-3 sm:h-[68px] sm:gap-2.5 sm:px-4">
            <button type="button" aria-label="মেনু খুলুন" aria-expanded={openMenu === "mobile"}
              onClick={() => setOpenMenu(openMenu === "mobile" ? null : "mobile")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 transition hover:bg-white/25 active:scale-95 lg:hidden">
              {openMenu === "mobile" ? <X size={21} aria-hidden /> : <Menu size={21} aria-hidden />}
            </button>
            <button type="button" aria-label="Dalim BD — প্রথম পাতা" onClick={() => { setOpenMenu(null); goCategory(null); }}
              className="shrink-0 rounded-full px-1 py-2 transition active:scale-[.98]">
              <Logo onDark />
            </button>

            <nav aria-label="প্রধান মেনু" className="mx-auto hidden items-center gap-1 whitespace-nowrap text-[15px] lg:flex">
              <button type="button" onClick={() => goCategory(null)}
                className={`flex items-center rounded-full px-4 py-2 transition ${view.kind === "home" && !category ? "bg-white font-bold text-violet-700 shadow-md shadow-violet-900/25" : "font-medium text-white/85 hover:bg-white/15 hover:text-white"}`}>হোম</button>
              <button type="button" onClick={() => goCategory("Android Tips")}
                className={`flex items-center rounded-full px-4 py-2 transition ${category === "Android Tips" ? "bg-white font-bold text-violet-700 shadow-md shadow-violet-900/25" : "font-medium text-white/85 hover:bg-white/15 hover:text-white"}`}>অ্যান্ড্রয়েড</button>
              <span className="relative flex">
                <button type="button" aria-label="Categories মেনু" aria-expanded={openMenu === "cat"}
                  onClick={() => setOpenMenu(openMenu === "cat" ? null : "cat")}
                  className={`flex items-center gap-1 rounded-full px-4 py-2 transition ${openMenu === "cat" || category ? "bg-white font-bold text-violet-700 shadow-md shadow-violet-900/25" : "font-medium text-white/85 hover:bg-white/15 hover:text-white"}`}>
                  Categories <ChevronDown size={15} aria-hidden className={openMenu === "cat" ? "rotate-180 transition" : "transition"} />
                </button>
                {openMenu === "cat" && data && (
                  <span className="absolute left-1/2 top-full z-50 mt-3 grid w-[480px] -translate-x-1/2 grid-cols-2 gap-1 rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] p-2 shadow-2xl">
                    {data.categories.map((c) => (
                      <button key={c.name} type="button" onClick={() => { setOpenMenu(null); goCategory(c.name); }}
                        className="flex items-center gap-2.5 rounded-2xl p-2 text-left transition hover:bg-[var(--surface2)]">
                        <img src={catImage(c.name)} alt="" className="h-10 w-14 shrink-0 rounded-xl object-cover" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{c.name}</span>
                          <span className="block text-xs text-[var(--dim)]">{bn(c.count)} পোস্ট</span>
                        </span>
                      </button>
                    ))}
                  </span>
                )}
              </span>
              <button type="button" onClick={() => setView({ kind: "community" })}
                className={`flex items-center rounded-full px-4 py-2 transition ${view.kind === "community" ? "bg-white font-bold text-violet-700 shadow-md shadow-violet-900/25" : "font-medium text-white/85 hover:bg-white/15 hover:text-white"}`}>কমিউনিটি</button>
              <button type="button" onClick={() => setView({ kind: "members" })}
                className={`flex items-center rounded-full px-4 py-2 transition ${view.kind === "members" ? "bg-white font-bold text-violet-700 shadow-md shadow-violet-900/25" : "font-medium text-white/85 hover:bg-white/15 hover:text-white"}`}>সদস্য</button>
            </nav>

            <span aria-hidden className="hidden h-7 w-px shrink-0 bg-white/25 lg:block" />
            <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0">
              <button type="button" aria-label={dark ? "লাইট মোড" : "ডার্ক মোড"} onClick={() => setDark((v) => !v)}
                className="hidden h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 transition hover:bg-white/25 active:scale-95 sm:flex">
                {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
              </button>
              <button type="button" aria-label={`নোটিফিকেশন${data && data.unreadCount ? `, ${bn(data.unreadCount)}টি নতুন` : ""}`}
                onClick={() => { if (requireAuth()) setView({ kind: "notifications" }); }}
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 transition hover:bg-white/25 active:scale-95">
                <Bell size={20} aria-hidden />
                {data && data.unreadCount > 0 && (
                  <span className="pop absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white ring-2 ring-violet-700">{bn(data.unreadCount)}</span>
                )}
              </button>
              <button type="button" aria-label="নতুন পোস্ট করুন" onClick={goCreate}
                className="hidden h-10 items-center gap-1.5 rounded-full bg-white px-4 font-bold text-violet-700 shadow-md shadow-violet-900/25 transition hover:bg-violet-50 active:scale-95 md:inline-flex">
                <PencilLine size={17} aria-hidden /> <span className="hidden xl:inline">পোস্ট করুন</span>
              </button>
              <span className="relative">
                <button type="button" aria-label={loggedIn ? "অ্যাকাউন্ট মেনু" : "লগইন করুন"}
                  aria-expanded={loggedIn ? openMenu === "profile" : undefined}
                  onClick={() => loggedIn
                    ? setOpenMenu(openMenu === "profile" ? null : "profile")
                    : openAuth()}
                  className="flex h-10 items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-white ring-1 ring-white/30 transition hover:bg-white/25 active:scale-95">
                  {loggedIn && auth.profile
                    ? <Avatar member={auth.profile as Member} size={24} />
                    : <LogIn size={19} aria-hidden />}
                  <span className="hidden max-w-[110px] truncate text-sm font-semibold sm:inline">
                    {loggedIn
                      ? (auth.profile?.name.split(" ")[0] ?? "প্রোফাইল") + (demoMode ? " (ডেমো)" : "")
                      : "লগইন"}
                  </span>
                  {loggedIn && <ChevronDown size={14} aria-hidden className={openMenu === "profile" ? "rotate-180 transition" : "transition"} />}
                </button>
                {openMenu === "profile" && (
                  <span className="absolute right-0 top-full z-50 mt-3 block w-64 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl">
                    <span className="block border-b border-[var(--border)] px-4 py-3.5 leading-tight">
                      <span className="block font-bold">{auth.profile?.name ?? "অতিথি"}</span>
                      <span className="mt-0.5 block text-xs text-[var(--dim)]">
                        {demoMode
                          ? "ডেমো মোড — ডেটা শুধু এই ব্রাউজারে"
                          : `@${auth.profile?.username ?? ""} · ${auth.profile?.role ?? ""}${auth.user?.email ? ` · ${auth.user.email}` : ""}`}
                      </span>
                    </span>
                    <span className="block p-2">
                      <button type="button" aria-label="সার্চ করুন" onClick={goSearch}
                        className="mb-1 flex w-full items-center gap-2.5 rounded-2xl bg-violet-700/10 px-3 py-2.5 text-left font-semibold text-[var(--accent)] transition hover:bg-violet-700/15">
                        <Search size={18} aria-hidden /> সার্চ করুন
                      </button>
                      {isAdmin && (
                        <button type="button" onClick={goAdmin}
                          className="mb-1 flex w-full items-center gap-2.5 rounded-2xl bg-amber-500/10 px-3 py-2.5 text-left font-bold text-amber-700 transition hover:bg-amber-500/15">
                          <ShieldCheck size={18} aria-hidden /> অ্যাডমিন প্যানেল
                          {data && data.pendingPosts.length > 0 && (
                            <span className="ml-auto rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">{bn(data.pendingPosts.length)}টি অপেক্ষায়</span>
                          )}
                        </button>
                      )}
                      {[
                        { label: "আমার প্রোফাইল", run: goMyProfile },
                        { label: "নতুন পোস্ট করুন", run: goCreate },
                        { label: "সেভ করা পোস্ট", run: () => { if (requireAuth()) setView({ kind: "saved" }); } },
                        { label: "নোটিফিকেশন", run: () => { if (requireAuth()) setView({ kind: "notifications" }); } },
                        { label: "শীর্ষ সদস্য ও লিডারবোর্ড", run: () => setView({ kind: "members" }) },
                        { label: "সব ক্যাটাগরি", run: () => setView({ kind: "categories" }) },
                      ].map((item) => (
                        <button key={item.label} type="button" onClick={() => { setOpenMenu(null); item.run(); }}
                          className="block w-full rounded-2xl px-3 py-2.5 text-left font-medium transition hover:bg-[var(--surface2)]">
                          {item.label}
                        </button>
                      ))}
                      <button type="button" onClick={() => setDark((v) => !v)}
                        className="flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left font-medium transition hover:bg-[var(--surface2)]">
                        {dark ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
                        {dark ? "লাইট মোড চালু করুন" : "ডার্ক মোড চালু করুন"}
                      </button>
                      {!demoMode && auth.user && (
                        <button type="button" onClick={doSignOut}
                          className="flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left font-semibold text-rose-600 transition hover:bg-rose-500/10">
                          <LogOut size={17} aria-hidden /> লগআউট করুন
                        </button>
                      )}
                    </span>
                  </span>
                )}
              </span>
            </div>
          </div>

          {openMenu === "mobile" && data && (
            <nav aria-label="মোবাইল মেনু" className="relative mx-auto max-h-[68vh] max-w-6xl overflow-y-auto rounded-b-[28px] border-b border-[var(--border)] bg-[var(--surface)] px-3.5 py-3.5 text-[var(--text)] shadow-[0_18px_36px_rgba(76,29,149,0.22)] lg:hidden">
              <div className="grid grid-cols-3 gap-2 text-center text-sm font-bold">
                {[
                  { label: "হোম", run: () => goCategory(null) },
                  { label: "কমিউনিটি", run: () => setView({ kind: "community" }) },
                  { label: "সদস্য", run: () => setView({ kind: "members" }) },
                  { label: "সেভ করা", run: () => { if (requireAuth()) setView({ kind: "saved" }); } },
                  { label: "নোটিফিকেশন", run: () => { if (requireAuth()) setView({ kind: "notifications" }); } },
                  { label: dark ? "লাইট মোড" : "ডার্ক মোড", run: () => setDark((v) => !v) },
                ].map((item) => (
                  <button key={item.label} type="button" onClick={() => { setOpenMenu(null); item.run(); }}
                    className="rounded-full bg-[var(--surface2)] px-2 py-2.5 font-semibold transition hover:bg-violet-100 hover:text-violet-700">{item.label}</button>
                ))}
              </div>
              <button type="button" onClick={() => { setOpenMenu(null); goCreate(); }}
                className="mt-2.5 w-full rounded-full bg-gradient-to-r from-violet-700 to-blue-600 py-3 font-bold text-white shadow-md shadow-violet-700/30 transition active:scale-[.98]">
                + নতুন পোস্ট করুন
              </button>
              {isAdmin && (
                <button type="button" onClick={goAdmin}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-amber-500/15 py-2.5 font-bold text-amber-700">
                  <ShieldCheck size={18} aria-hidden /> অ্যাডমিন প্যানেল
                  {data && data.pendingPosts.length > 0 && (
                    <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">{bn(data.pendingPosts.length)}টি অপেক্ষায়</span>
                  )}
                </button>
              )}
              {!demoMode && (auth.user ? (
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => { setOpenMenu(null); goMyProfile(); }}
                    className="flex-1 rounded-full bg-[var(--surface2)] py-2.5 font-bold">
                    আমার প্রোফাইল (@{auth.profile?.username})
                  </button>
                  <button type="button" onClick={doSignOut}
                    className="rounded-full bg-rose-500/10 px-5 py-2.5 font-bold text-rose-600">লগআউট</button>
                </div>
              ) : (
                <button type="button" onClick={openAuth}
                  className="mt-2 w-full rounded-full bg-[var(--surface2)] py-2.5 font-bold text-violet-700">
                  লগইন / নতুন অ্যাকাউন্ট খুলুন
                </button>
              ))}
              <p className="mb-2 mt-4 font-bold">Categories</p>
              <div className="grid grid-cols-2 gap-1.5">
                {data.categories.map((c) => (
                  <button key={c.name} type="button" onClick={() => { setOpenMenu(null); goCategory(c.name); }}
                    className="flex min-w-0 items-center gap-2 rounded-2xl p-1.5 text-left transition hover:bg-[var(--surface2)]">
                    <img src={catImage(c.name)} alt="" className="h-9 w-11 shrink-0 rounded-xl object-cover" />
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate text-sm font-semibold">{c.name}</span>
                      <span className="block text-xs text-[var(--dim)]">{bn(c.count)} পোস্ট</span>
                    </span>
                  </button>
                ))}
              </div>
            </nav>
          )}
        </div>
      </header>
      )}

      {demoMode && (
        <p role="status" className="bg-amber-400 px-4 py-2 text-center text-sm font-bold text-amber-950">
          🧪 ডেমো মোড — Supabase key দেওয়া নেই, তাই লগইন বন্ধ আর ডেটা শুধু এই ব্রাউজারেই থাকবে (সবার জন্য শেয়ার হবে না)।
        </p>
      )}

      {data?.announcement && (
        <p role="status" className="flex items-center justify-center gap-2 bg-violet-700 px-4 py-2 text-center text-sm font-bold text-white">
          <Megaphone size={16} aria-hidden /> {data.announcement}
        </p>
      )}
      {data?.maintenance && isAdmin && (
        <p role="status" className="bg-rose-600 px-4 py-2 text-center text-sm font-bold text-white">
          🔧 Maintenance mode চালু আছে — সাধারণ visitor-রা সাইট দেখতে পাচ্ছে না। /admin → সেটিংস থেকে বন্ধ করুন।
        </p>
      )}
      {banned && (
        <p role="alert" className="bg-rose-600 px-4 py-2 text-center text-sm font-bold text-white">
          🚫 আপনার অ্যাকাউন্ট নিষিদ্ধ (banned) করা হয়েছে — পোস্ট, কমেন্ট বা প্রশ্ন করা যাবে না।
        </p>
      )}

      {notice && (
        <p role="status" className={`rise fixed left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-slate-900/95 px-4 py-2.5 text-sm font-semibold text-white shadow-2xl lg:bottom-8 ${view.kind === "admin" ? "bottom-6" : "bottom-24"}`}>
          <CheckCheck size={17} className="text-emerald-400" aria-hidden />{notice}
        </p>
      )}

      {home.isPending && (
        <div className="mx-auto max-w-6xl px-4 py-8" aria-label="লোড হচ্ছে">
          <div className="skeleton h-44 rounded-3xl" />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1,2,3,4,5,6].map((i) => <div key={i} className="skeleton h-64 rounded-3xl" />)}
          </div>
        </div>
      )}
      {home.error && (
        <div className="px-4 py-16 text-center">
          <p className="mb-3">ফোরাম লোড করা যায়নি।</p>
          <button type="button" onClick={() => void home.refetch()} className="rounded-full bg-violet-700 px-5 py-2 font-semibold text-white">আবার চেষ্টা করুন</button>
        </div>
      )}

      {maintenanceBlock && (
        <main className="mx-auto max-w-xl px-4 py-20 text-center">
          <p className="text-6xl" aria-hidden>🔧</p>
          <h1 className="mt-4 text-2xl font-bold">সাইটে রক্ষণাবেক্ষণ চলছে</h1>
          <p className="mt-2 text-[var(--dim)]">
            Dalim BD-তে এখন কিছু কাজ চলছে। কিছুক্ষণ পরে আবার আসুন, ধন্যবাদ!
          </p>
          {!loggedIn && (
            <button type="button" onClick={openAuth}
              className="mt-6 rounded-full bg-violet-700 px-6 py-2.5 font-bold text-white">
              অ্যাডমিন লগইন
            </button>
          )}
        </main>
      )}
      {data && !maintenanceBlock && view.kind === "home" && (
        <HomeView data={data} posts={filteredPosts} category={category} search={search} onSearch={setSearch}
          onCategory={goCategory} onPost={openPost} onProfile={openProfile}
          onLike={guardedLike} onCommunity={() => setView({ kind: "community" })}
          onStory={(authorId) => setStoryViewer({
            groups: groupStories(data.stories, loadSeenStories()), authorId,
          })}
          seenTick={seenTick} onCreate={goCreate}
          onVote={guardedVote} onSave={guardedSave} onMembers={() => setView({ kind: "members" })} flash={flash} invalidate={invalidate} />
      )}
      {data && !maintenanceBlock && view.kind === "post" && (
        <PostView id={view.id} allPosts={data.posts} onPost={openPost} onProfile={openProfile}
          onLike={guardedLike} onSave={guardedSave}
          onFollow={guardedFollow} onHome={() => goCategory(null)}
          flash={flash} invalidate={invalidate} />
      )}
      {data && !maintenanceBlock && view.kind === "community" && (
        <CommunityView questions={data.questions} onProfile={openProfile}
          onVote={guardedVote} flash={flash} invalidate={invalidate} />
      )}
      {data && !maintenanceBlock && view.kind === "categories" && (
        <main className="mx-auto max-w-6xl px-4 py-6 pb-28">
          <h1 className="mb-4 text-2xl font-bold">সব ক্যাটাগরি</h1>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.categories.map((c) => (
              <button key={c.name} type="button" onClick={() => goCategory(c.name)}
                className="relative overflow-hidden rounded-2xl text-left shadow-sm">
                <img src={catImage(c.name)} alt={`${c.name} ক্যাটাগরির ছবি`} className="h-32 w-full object-cover" loading="lazy" />
                <span aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(0,0,0,0) 30%,rgba(0,0,0,.75) 100%)" }} />
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-between p-4 text-white">
                  <span className="font-bold">{c.name}</span>
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-sm font-semibold">{bn(c.count)} পোস্ট</span>
                </span>
              </button>
            ))}
          </div>
        </main>
      )}
      {data && !maintenanceBlock && view.kind === "profile" && (
        <ProfileView username={view.username} data={data} onPost={openPost} onSearch={goSearch}
          onLike={guardedLike} onFollow={guardedFollow} flash={flash} invalidate={invalidate} />
      )}
      {data && !maintenanceBlock && view.kind === "create" && (
        <CreatePost categories={data.categories.map((c) => c.name)}
          onDone={(id, status) => {
            invalidate();
            flash(status === "approved"
              ? "পোস্ট প্রকাশিত হয়েছে! +২০ পয়েন্ট"
              : "পোস্ট পাঠানো হয়েছে — অ্যাডমিন অনুমোদন করলে প্রকাশিত হবে");
            openPost(id);
          }} />
      )}
      {view.kind === "admin" && (
        auth.loading && !demoMode
          ? <p className="px-4 py-16 text-center text-[var(--dim)]">লোড হচ্ছে…</p>
          : isAdmin && data
            ? <AdminView data={data} onPost={openPost} onProfile={openProfile} flash={flash}
                invalidate={invalidate} />
            : !loggedIn
              ? (
                <main className="mx-auto max-w-xl px-4 py-20 text-center">
                  <ShieldCheck size={52} className="mx-auto text-amber-600" aria-hidden />
                  <h1 className="mt-3 text-2xl font-bold">অ্যাডমিন প্যানেল</h1>
                  <p className="mt-2 text-[var(--dim)]">এই পেজে ঢুকতে অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করুন।</p>
                  <button type="button" onClick={openAuth}
                    className="mt-6 rounded-full bg-violet-700 px-6 py-2.5 font-bold text-white">
                    লগইন করুন
                  </button>
                </main>
              )
              : (
                <main className="mx-auto max-w-xl px-4 py-20 text-center">
                  <Ban size={52} className="mx-auto text-rose-600" aria-hidden />
                  <h1 className="mt-3 text-2xl font-bold">অ্যাক্সেস নেই</h1>
                  <p className="mt-2 text-[var(--dim)]">
                    আপনি লগইন করা আছেন, কিন্তু আপনার অ্যাকাউন্ট অ্যাডমিন নয় —
                    এই প্যানেল শুধু অ্যাডমিনের জন্য।
                  </p>
                  <button type="button" onClick={() => goCategory(null)}
                    className="mt-6 rounded-full bg-violet-700 px-6 py-2.5 font-bold text-white">
                    হোমে ফিরুন
                  </button>
                </main>
              )
      )}

      {data && !maintenanceBlock && view.kind === "members" && (
        <MembersView data={data} onProfile={openProfile} onFollow={guardedFollow} />
      )}
      {data && !maintenanceBlock && view.kind === "saved" && (
        <SavedView data={data} onPost={openPost} onProfile={openProfile}
          onLike={guardedLike} onHome={() => goCategory(null)} />
      )}
      {view.kind === "auth" && (
        <AuthView flash={flash} invalidate={invalidate}
          onDone={() => setView(
            window.location.pathname.replace(/\/+$/, "") === "/admin"
              ? { kind: "admin" } : { kind: "home" })}
          onProfile={(u) => openProfile(u)} />
      )}
      {data && !maintenanceBlock && view.kind === "notifications" && (
        <NotificationsView data={data} onPost={openPost} flash={flash} invalidate={invalidate} />
      )}
      {storyViewer && (
        <StoryViewer groups={storyViewer.groups} startAuthorId={storyViewer.authorId}
          onClose={() => { setStoryViewer(null); setSeenTick((t) => t + 1); }}
          flash={flash} invalidate={invalidate} />
      )}

      {view.kind !== "admin" && (
      <footer className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-10 pb-28 text-center text-sm text-[var(--dim)] lg:pb-10">
        <div className="flex justify-center"><Logo /></div>
        <p className="mt-1">প্রশ্ন করুন, উত্তর দিন, পয়েন্ট অর্জন করুন — বাংলাদেশের টেক কমিউনিটি</p>
        {data && <p className="mt-2">{bn(data.stats.posts)} পোস্ট · {bn(data.stats.members)} সদস্য · {bn(data.stats.questions)} আলোচনা · {bn(data.stats.comments)} কমেন্ট</p>}
      </footer>
      )}

      {scrollY > 700 && (
        <button type="button" aria-label="উপরে ফিরুন" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className={`rise fixed right-4 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-violet-700 text-white shadow-xl shadow-violet-700/30 lg:bottom-8 ${view.kind === "admin" ? "bottom-6" : "bottom-24"}`}>
          <ArrowUp size={20} aria-hidden />
        </button>
      )}
      {/* Mobile bottom nav — minimal flat bar (অ্যাডমিন প্যানেলে লুকানো) */}
      {view.kind !== "admin" && (
      <nav aria-label="নিচের মেনু"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe shadow-[0_-6px_20px_rgba(23,35,59,0.05)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 px-2">
          <NavBtn label="হোম" active={view.kind === "home"} onClick={() => goCategory(null)} icon={Home} />
          <NavBtn label="কমিউনিটি" active={view.kind === "community"} onClick={() => setView({ kind: "community" })} icon={Users} />
          <button type="button" aria-label="নতুন পোস্ট করুন" aria-current={view.kind === "create" ? "page" : undefined}
            onClick={goCreate}
            className="group flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-2xl py-1.5 transition active:scale-95">
            <span className={`flex h-9 w-9 items-center justify-center rounded-[13px] text-white transition ${
              view.kind === "create" ? "bg-[#5b21b6]" : "bg-[#6d28d9] group-active:bg-[#5b21b6]"}`}>
              <Plus size={21} strokeWidth={2.5} aria-hidden />
            </span>
            <span className={`text-[11px] leading-none ${view.kind === "create" ? "font-bold text-[var(--accent)]" : "font-medium text-[var(--dim)]"}`}>পোস্ট</span>
          </button>
          <NavBtn label="নোটিফিকেশন" active={view.kind === "notifications"}
            onClick={() => { if (requireAuth()) setView({ kind: "notifications" }); }}
            badge={data?.unreadCount ?? 0} icon={Bell} />
          <NavBtn label={loggedIn ? "প্রোফাইল" : "লগইন"}
            active={view.kind === "profile" || view.kind === "saved" || view.kind === "auth"}
            onClick={() => loggedIn ? goMyProfile() : openAuth()}
            icon={loggedIn ? User : LogIn} />
        </div>
      </nav>
      )}
    </div>
    </AuthCtx.Provider>
  );
}

function AuthView({ flash, invalidate, onDone, onProfile }: {
  flash: (m: string) => void; invalidate: () => void;
  onDone: () => void; onProfile: (u: string) => void;
}) {
  const { auth } = useAuth();
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  if (demoMode) {
    return (
      <main className="mx-auto max-w-md px-4 py-10 pb-24">
        <section className="card-shadow rounded-3xl bg-[var(--surface)] p-6 text-center sm:p-8">
          <span className="text-4xl" aria-hidden>🧪</span>
          <h1 className="mt-3 text-2xl font-bold">ডেমো মোড চলছে</h1>
          <p className="mt-2 text-[var(--dim)]">
            Supabase-এর key (VITE_SUPABASE_URL ও VITE_SUPABASE_ANON_KEY) দেওয়া নেই,
            তাই লগইন/সাইনআপ বন্ধ। এখন সবকিছু শুধু এই ব্রাউজারেই চলছে —
            পোস্ট বা কমেন্ট অন্য কেউ দেখতে পাবে না। আসল লগইন চালু করতে
            README.md-এর ধাপগুলো অনুসরণ করুন।
          </p>
          <button type="button" onClick={onDone}
            className="mt-5 w-full rounded-full bg-violet-700 py-3 font-bold text-white">
            ডেমোতেই ঘুরে দেখুন
          </button>
        </section>
      </main>
    );
  }

  if (auth.user && auth.profile) {
    return (
      <main className="mx-auto max-w-md px-4 py-10 pb-24">
        <section className="card-shadow rounded-3xl bg-[var(--surface)] p-6 text-center sm:p-8">
          <span className="flex justify-center"><Avatar member={auth.profile as Member} size={72} /></span>
          <h1 className="mt-3 text-2xl font-bold">{auth.profile.name}</h1>
          <p className="text-[var(--dim)]">@{auth.profile.username} · {auth.user.email}</p>
          <button type="button" onClick={() => onProfile(auth.profile!.username)}
            className="mt-5 w-full rounded-full bg-violet-700 py-3 font-bold text-white">
            আমার প্রোফাইল দেখুন
          </button>
          <button type="button" onClick={() => void signOut().then(() => { flash("লগআউট হয়েছে"); invalidate(); })}
            className="mt-2.5 w-full rounded-full bg-rose-500/10 py-3 font-bold text-rose-600">
            লগআউট করুন
          </button>
        </section>
      </main>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(""); setInfo("");
    if (tab === "signup") {
      if (name.trim().length < 2) { setError("আপনার নাম লিখুন"); return; }
      if (!/^[a-z0-9_]{3,20}$/.test(username.trim().toLowerCase())) {
        setError("ইউজারনেম ৩–২০ অক্ষরের হবে — শুধু ইংরেজি ছোট হাতের অক্ষর, সংখ্যা আর _ চলবে");
        return;
      }
    }
    if (password.length < 6) { setError("পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে"); return; }
    setBusy(true);
    try {
      if (tab === "login") {
        await signIn(email.trim(), password);
        flash("স্বাগতম! লগইন হয়েছে");
        invalidate(); onDone();
      } else {
        const r = await signUp({
          name: name.trim(), username: username.trim().toLowerCase(),
          email: email.trim(), password,
        });
        if (r.needsEmailConfirm) {
          setInfo("অ্যাকাউন্ট তৈরি হয়েছে! ইমেইলে পাঠানো লিংকে ক্লিক করে নিশ্চিত করুন, তারপর লগইন করুন।");
          setTab("login");
        } else {
          flash("অ্যাকাউন্ট তৈরি হয়েছে — স্বাগতম!");
          invalidate(); onDone();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "কিছু একটা ভুল হয়েছে — আবার চেষ্টা করুন");
    } finally { setBusy(false); }
  };

  const forgot = async () => {
    setError(""); setInfo("");
    if (!email.trim()) { setError("আগে উপরে আপনার ইমেইল লিখুন"); return; }
    try {
      await resetPassword(email.trim());
      setInfo("পাসওয়ার্ড বদলানোর লিংক ইমেইলে পাঠানো হয়েছে।");
    } catch (err) {
      setError(err instanceof Error ? err.message : "লিংক পাঠানো যায়নি");
    }
  };

  const field = "mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-2.5 outline-none";
  return (
    <main className="mx-auto max-w-md px-4 py-8 pb-24">
      <section className="card-shadow overflow-hidden rounded-3xl bg-[var(--surface)]">
        <div className="px-6 pb-5 pt-7 text-center text-white sm:px-8" style={{ background: "var(--header-gradient)" }}>
          <div className="flex justify-center"><Logo onDark /></div>
          <h1 className="mt-3 text-2xl font-bold">
            {tab === "login" ? "আবার স্বাগতম!" : "কমিউনিটিতে যোগ দিন"}
          </h1>
          <p className="mt-1 text-sm text-white/85">
            পোস্ট, কমেন্ট আর লাইক দিতে লগইন লাগবে — পড়তে লাগবে না।
          </p>
        </div>
        <div className="p-6 sm:p-8">
          <div className="flex rounded-full bg-[var(--surface2)] p-1" role="group" aria-label="লগইন নাকি সাইনআপ">
            {([["login", "লগইন"], ["signup", "নতুন অ্যাকাউন্ট"]] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={tab === v}
                onClick={() => { setTab(v); setError(""); setInfo(""); }}
                className={`flex-1 rounded-full py-2 font-bold transition ${tab === v ? "bg-violet-700 text-white shadow" : "text-[var(--dim)]"}`}>
                {label}
              </button>
            ))}
          </div>
          <form className="mt-5 space-y-3.5" onSubmit={(e) => void submit(e)}>
            {tab === "signup" && (
              <>
                <div>
                  <label htmlFor="auth-name" className="text-sm font-bold">আপনার নাম</label>
                  <input id="auth-name" value={name} onChange={(e) => setName(e.target.value)}
                    placeholder="যেমন: রাকিব হাসান" autoComplete="name" className={field} />
                </div>
                <div>
                  <label htmlFor="auth-username" className="text-sm font-bold">ইউজারনেম</label>
                  <input id="auth-username" value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    placeholder="যেমন: rakib_123" autoComplete="username" className={field} />
                  <p className="mt-1 text-xs text-[var(--dim)]">প্রোফাইলে @{username || "username"} হিসেবে দেখাবে।</p>
                </div>
              </>
            )}
            <div>
              <label htmlFor="auth-email" className="text-sm font-bold">ইমেইল</label>
              <input id="auth-email" type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com" autoComplete="email" className={field} />
            </div>
            <div>
              <label htmlFor="auth-password" className="text-sm font-bold">পাসওয়ার্ড</label>
              <input id="auth-password" type="password" required value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="অন্তত ৬ অক্ষর"
                autoComplete={tab === "login" ? "current-password" : "new-password"}
                className={field} />
            </div>
            {error && <p role="alert" className="rounded-2xl bg-rose-500/10 px-4 py-2.5 font-medium text-rose-600">{error}</p>}
            {info && <p role="status" className="rounded-2xl bg-emerald-500/10 px-4 py-2.5 font-medium text-emerald-700">{info}</p>}
            <button type="submit" disabled={busy}
              className="w-full rounded-full bg-violet-700 py-3 text-lg font-bold text-white transition active:scale-[.98] disabled:opacity-60">
              {busy ? "অপেক্ষা করুন…" : tab === "login" ? "লগইন করুন" : "অ্যাকাউন্ট খুলুন"}
            </button>
          </form>
          {tab === "login" && (
            <button type="button" onClick={() => void forgot()}
              className="mt-3 w-full text-center text-sm font-semibold text-violet-600">
              পাসওয়ার্ড ভুলে গেছেন?
            </button>
          )}
          <div className="my-5 flex items-center gap-3 text-xs font-bold text-[var(--dim)]">
            <span className="h-px flex-1 bg-[var(--border)]" /> অথবা <span className="h-px flex-1 bg-[var(--border)]" />
          </div>
          <button type="button" disabled={busy}
            onClick={() => { setError(""); void signInWithGoogle().catch((err: unknown) =>
              setError(err instanceof Error ? err.message : "Google লগইন চালু করা যায়নি — README দেখুন")); }}
            className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] py-3 font-bold transition active:scale-[.98] disabled:opacity-60">
            <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-white font-extrabold text-[#4285f4] ring-1 ring-[var(--border)]">G</span>
            Google দিয়ে লগইন করুন
          </button>
          <p className="mt-3 text-center text-xs text-[var(--dim)]">
            Google লগইন কাজ না করলে সাইটের মালিককে Supabase-এ Google চালু করতে হবে (README-তে ধাপ আছে)।
          </p>
        </div>
      </section>
    </main>
  );
}

function NavBtn({ label, icon: Icon, active, onClick, badge = 0 }: {
  label: string; icon: LucideIcon; active: boolean; onClick: () => void; badge?: number;
}) {
  return (
    <button type="button" aria-label={badge ? `${label}, ${bn(badge)}টি নতুন নোটিফিকেশন` : label}
      aria-current={active ? "page" : undefined} onClick={onClick}
      className="flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 transition active:scale-95">
      <span className={`relative flex h-9 w-12 items-center justify-center rounded-full transition-colors duration-200 ${
        active
          ? "bg-[color-mix(in_srgb,var(--accent)_11%,transparent)] text-[var(--accent)]"
          : "text-[var(--dim)]"}`}>
        <Icon size={22} strokeWidth={active ? 2.4 : 1.9} aria-hidden />
        {badge > 0 && (
          <span className="absolute right-1 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[var(--surface)]">{bn(badge)}</span>
        )}
      </span>
      <span className={`whitespace-nowrap text-[11px] leading-none transition-colors ${
        active ? "font-bold text-[var(--accent)]" : "font-medium text-[var(--dim)]"}`}>{label}</span>
    </button>
  );
}

function StatusBadge({ status, showLive = false }: { status: Post["status"]; showLive?: boolean }) {
  if (status === "pending") return (
    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700">⏳ অনুমোদনের অপেক্ষায়</span>
  );
  if (status === "rejected") return (
    <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-bold text-rose-600">❌ অ্যাডমিন বাতিল করেছেন</span>
  );
  if (status === "hidden") return (
    <span className="rounded-full bg-slate-500/15 px-2.5 py-0.5 text-xs font-bold text-slate-600">🙈 লুকানো হয়েছে</span>
  );
  if (showLive) return (
    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-700">✅ live</span>
  );
  return null;
}

function PostCard({ post, onPost, onProfile, onLike, onSave, list = false }: {
  post: Post; onPost: (id: number) => void; onProfile: (u: string) => void;
  onLike: (id: number) => void; onSave?: (id: number) => void; list?: boolean;
}) {
  const meta = (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--dim)]">
      <button type="button" onClick={() => onProfile(post.author.username)} className="flex items-center gap-1.5 font-medium text-[var(--text)]">
        <Avatar member={post.author} size={22} />{post.author.name}
      </button>
      <span>{timeAgo(post.createdAt)}</span>
      <span className="flex items-center gap-1"><Clock size={14} aria-hidden />{bn(readMins(post.body))} মিনিট পড়া</span>
      <span className="flex items-center gap-1"><MessageCircle size={14} aria-hidden />{bn(post.commentCount)}</span>
      <span className="flex items-center gap-1"><Eye size={15} aria-hidden />{bn(post.views)}</span>
      <StatusBadge status={post.status} />
    </div>
  );
  const actions = post.status !== "approved" ? null : (
    <div className="mt-2 flex items-center gap-1">
      <button type="button" aria-label={`${post.title} — লাইক`} aria-pressed={post.liked} onClick={() => onLike(post.id)}
        className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold transition active:scale-95 ${post.liked ? "bg-rose-500/10 text-rose-600" : "text-[var(--dim)] hover:bg-[var(--surface2)]"}`}>
        <ThumbsUp size={16} aria-hidden fill={post.liked ? "currentColor" : "none"} />{bn(post.likes)}
      </button>
      <button type="button" aria-label={`${post.title} — কমেন্ট`} onClick={() => onPost(post.id)}
        className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold text-[var(--dim)] hover:bg-[var(--surface2)]">
        <MessageCircle size={16} aria-hidden />{bn(post.commentCount)}
      </button>
      {onSave && (
        <button type="button" aria-label={post.saved ? `${post.title} — সেভ সরান` : `${post.title} — সেভ করুন`}
          aria-pressed={post.saved} onClick={() => onSave(post.id)}
          className={`ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold transition active:scale-95 ${post.saved ? "bg-violet-100 text-violet-700" : "text-[var(--dim)] hover:bg-[var(--surface2)]"}`}>
          <Bookmark size={16} aria-hidden fill={post.saved ? "currentColor" : "none"} />{post.saved ? "সেভ হয়েছে" : "সেভ"}
        </button>
      )}
    </div>
  );
  if (list) {
    return (
      <article className="lift card-shadow flex h-full gap-3 overflow-hidden rounded-3xl bg-[var(--surface)] p-3 sm:gap-4 sm:p-4">
        <button type="button" aria-label={post.title} onClick={() => onPost(post.id)} className="relative w-28 shrink-0 overflow-hidden rounded-2xl sm:w-44">
          <img src={post.imageUrl ?? catImage(post.category)} alt={`${post.category} — ${post.thumbText}`}
            className="h-full min-h-[104px] w-full object-cover" loading="lazy" />
          <span aria-hidden className="absolute left-1.5 top-1.5 max-w-[92%] truncate rounded-full bg-violet-700/90 px-2 py-0.5 text-[10px] font-bold text-white">{post.category}</span>
        </button>
        <div className="min-w-0 flex-1 py-0.5">
          <button type="button" onClick={() => onPost(post.id)} className="text-left">
            <h3 className="line-clamp-2 text-[16px] font-bold leading-snug sm:text-lg">{post.title}</h3>
          </button>
          <p className="mt-1 line-clamp-2 hidden text-sm text-[var(--dim)] sm:block">{post.excerpt}</p>
          {meta}{actions}
        </div>
      </article>
    );
  }
  return (
    <article className="lift card-shadow h-full overflow-hidden rounded-3xl bg-[var(--surface)]">
      <button type="button" aria-label={post.title} onClick={() => onPost(post.id)} className="block w-full text-left">
        <Thumb post={post} />
      </button>
      <div className="p-4">
        <button type="button" onClick={() => onPost(post.id)} className="text-left">
          <h3 className="text-[17px] font-bold leading-snug">{post.title}</h3>
        </button>
        <p className="mt-1.5 line-clamp-2 text-sm text-[var(--dim)]">{post.excerpt}</p>
        {meta}{actions}
      </div>
    </article>
  );
}

function HomeView(props: {
  data: HomeData; posts: Post[]; category: string | null; search: string;
  onSearch: (q: string) => void;
  onCategory: (c: string | null) => void; onPost: (id: number) => void;
  onProfile: (u: string) => void; onLike: (id: number) => void;
  onCommunity: () => void; onStory: (authorId: number) => void; seenTick: number; onCreate: () => void;
  onVote: (id: number) => void; onSave: (id: number) => void; onMembers: () => void;
  flash: (m: string) => void; invalidate: () => void;
}) {
  const { data } = props;
  const { requireAuth } = useAuth();
  const [slide, setSlide] = useState(0);
  const [storyText, setStoryText] = useState("");
  const [storyPhoto, setStoryPhoto] = useState<PickedImage | null>(null);
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyError, setStoryError] = useState("");
  const [storyMode, setStoryMode] = useState<"photo" | "text">("photo");
  const [storyGradient, setStoryGradient] = useState("violet");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const storyGroups = useMemo(
    () => groupStories(data.stories, loadSeenStories()),
    [data.stories, props.seenTick],
  );
  const myGroup = storyGroups.find((g) => g.author.isMe);
  const [searchFocus, setSearchFocus] = useState(false);
  const [sort, setSort] = useState<"new" | "liked" | "viewed" | "discussed">("new");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [visible, setVisible] = useState(6);
  useEffect(() => { setVisible(6); }, [props.category, props.search, sort]);
  const sortedPosts = [...props.posts].sort((a, b) =>
    sort === "liked" ? b.likes - a.likes
    : sort === "viewed" ? b.views - a.views
    : sort === "discussed" ? b.commentCount - a.commentCount
    : +new Date(b.createdAt) - +new Date(a.createdAt));
  const featured = data.featured.length ? data.featured : data.posts.slice(0, 6);
  const current = featured[slide % Math.max(1, featured.length)];

  useEffect(() => {
    if (featured.length < 2) return;
    const t = window.setInterval(() => setSlide((s) => (s + 1) % featured.length), 6000);
    return () => window.clearInterval(t);
  }, [featured.length]);

  // Scroll-linked hero shapes: publish scroll progress (0→1 while the hero
  // leaves the screen) as a CSS variable; shape layers parallax/morph from it.
  const heroRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const startRectTop = el.getBoundingClientRect().top;
    let raf = 0;
    let ticking = false;
    const update = () => {
      ticking = false;
      const range = Math.max(1, el.offsetHeight + Math.max(0, startRectTop));
      const byWindow = window.scrollY / range;
      const byRect = (startRectTop - el.getBoundingClientRect().top) / range;
      const p = Math.min(1, Math.max(0, Math.max(byWindow, byRect)));
      el.style.setProperty("--hero-scroll", p.toFixed(4));
    };
    const onScroll = () => {
      if (!ticking) { ticking = true; raf = window.requestAnimationFrame(update); }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  const addStory = useMutation({
    mutationFn: () => api.addStory({
      text: storyText.trim(), gradient: storyGradient,
      ...(storyMode === "photo" && storyPhoto
        ? { image: { dataBase64: storyPhoto.dataBase64, mimeType: storyPhoto.mimeType } } : {}),
    }),
    onSuccess: () => { setStoryText(""); setStoryPhoto(null); setStoryOpen(false); props.flash("স্টোরি যোগ হয়েছে! ২৪ ঘণ্টা থাকবে"); props.invalidate(); },
    onError: () => props.flash("স্টোরি যোগ করা যায়নি"),
  });

  const showFeatured = Boolean(current && !props.category && !props.search);

  return (
    <main className="pb-10">
      {/* Hero — search, featured post and community stats in one panel */}
      <section ref={heroRef} aria-label="হিরো" className="relative rounded-b-[28px] text-white shadow-[0_24px_48px_rgba(76,29,149,0.28)] sm:rounded-b-[40px]"
        style={{ background: "var(--header-gradient)" }}>
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-b-[28px] sm:rounded-b-[40px]">
          {/* Far layer — drifts down slowly and grows as you scroll (parallax) */}
          <div className="hero-scroll-far absolute inset-0">
            <span className="hero-orb-a absolute -right-24 -top-32 h-80 w-80 rounded-full bg-white/10 blur-[1px]" />
            <span className="hero-orb-b absolute -bottom-40 -left-24 h-80 w-80 rounded-full bg-blue-400/20 blur-[1px]" />
            <span className="hero-orb-b absolute left-[34%] top-[-120px] hidden h-56 w-56 rounded-full bg-fuchsia-400/15 blur-md md:block" />
            <span className="hero-ring-spin absolute -right-10 -top-16 h-80 w-80 rounded-full border border-dashed border-white/25" />
            <span className="hero-ring-spin-rev absolute -bottom-24 left-[6%] hidden h-52 w-52 rounded-full border border-dashed border-white/20 sm:block" />
            <span className="hero-dots absolute left-[2%] top-[38%] hidden h-32 w-44 opacity-60 sm:block" />
          </div>
          {/* Mid layer — slides the other way; its blob morphs shape on scroll */}
          <div className="hero-scroll-mid absolute inset-0">
            <span className="hero-pulse-ring absolute left-[8%] top-8 h-16 w-16 rounded-full ring-2 ring-white/30" />
            <span className="hero-pulse-ring absolute bottom-16 right-[8%] hidden h-12 w-12 rounded-full ring-2 ring-amber-300/40 md:block" style={{ animationDelay: "2.4s" }} />
            <span className="hero-twinkle absolute left-[22%] top-10 hidden text-amber-300 sm:block"><Sparkles size={18} /></span>
            <span className="hero-twinkle absolute bottom-20 left-[52%] hidden text-white/80 md:block" style={{ animationDelay: "1.1s" }}><Sparkles size={15} /></span>
            <span className="hero-twinkle absolute right-[30%] top-16 hidden text-amber-200 lg:block" style={{ animationDelay: "2.2s" }}><Sparkles size={14} /></span>
          </div>
          {/* Near layer — moves fastest, like foreground 3D objects passing by */}
          <div className="hero-scroll-near absolute inset-0">
            {/* The one accent shape: a quiet glass squircle that floats gently
                and turns a little further as you scroll */}
            <span className="hero-single absolute right-[6%] top-8 h-16 w-16 sm:h-20 sm:w-20">
              <span className="hero-squircle block h-full w-full" />
            </span>
            <span className="absolute bottom-10 right-[38%] hidden h-24 w-24 lg:block">
              <span className="absolute inset-0 rounded-full ring-1 ring-white/15" />
              <span className="hero-orbit absolute inset-0">
                <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_12px_4px_rgba(252,211,77,0.65)]" />
              </span>
              <span className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow-[0_0_10px_3px_rgba(255,255,255,0.55)]" />
            </span>
          </div>
          {/* Light sweep passing across the hero */}
          <span className="hero-shine absolute inset-y-0 left-0 w-1/3" />
          <span className="absolute inset-x-0 bottom-0 h-px bg-white/25" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 pb-7 pt-8 sm:pb-10 sm:pt-12">
          <div className={`grid items-center gap-8 ${showFeatured ? "lg:grid-cols-[1.05fr_0.95fr] lg:gap-10" : "mx-auto max-w-3xl"}`}>
            {/* Headline + big search */}
            <div className={showFeatured ? "" : "text-center"}>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold ring-1 ring-white/30 sm:text-sm">
                <Sparkles size={15} aria-hidden className="hero-twinkle text-amber-300" /> বাংলাদেশের টেক কমিউনিটি
              </span>
              <h1 className="mt-4 text-4xl font-bold leading-[1.15] sm:text-5xl">
                কী খুঁজছেন <span className="relative inline-block text-amber-300">আজ?
                  <span aria-hidden className="hero-underline absolute inset-x-0 -bottom-1 h-[5px] rounded-full" />
                </span>
              </h1>
              <p className={`mt-3 max-w-xl text-[15px] leading-relaxed text-white/85 sm:text-base ${showFeatured ? "" : "mx-auto"}`}>
                টিপস, ট্রিকস, অফার আর গাইড — সব পোস্ট এক সার্চে। প্রশ্ন করুন, উত্তর দিন, পয়েন্ট অর্জন করুন।
              </p>

              <div className="relative mt-6">
                <label className="flex items-center gap-2 rounded-full bg-white p-1.5 shadow-[0_18px_40px_rgba(30,10,80,0.35)] ring-4 ring-white/15 transition focus-within:ring-white/35">
                  <Search size={22} className="ml-3 shrink-0 text-violet-700" aria-hidden />
                  <input id="big-search" aria-label="বড় সার্চে পোস্ট খুঁজুন" value={props.search}
                    onChange={(e) => props.onSearch(e.target.value)}
                    onFocus={() => setSearchFocus(true)} onBlur={() => window.setTimeout(() => setSearchFocus(false), 180)}
                    placeholder="খুঁজুন… যেমন: Android, Facebook, AI, YouTube"
                    className="w-full min-w-0 bg-transparent py-2 text-base text-slate-900 outline-none placeholder:text-slate-400 sm:text-lg" />
                  {props.search && (
                    <button type="button" aria-label="সার্চ মুছুন" onClick={() => props.onSearch("")}
                      className="shrink-0 rounded-full p-1.5 text-slate-500 hover:bg-slate-100"><X size={18} aria-hidden /></button>
                  )}
                  <span aria-hidden className="shrink-0 rounded-full bg-violet-700 px-4 py-2.5 font-bold text-white sm:px-6">খুঁজুন</span>
                </label>

                {searchFocus && (
                  <div className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-3xl bg-[var(--surface)] text-left text-[var(--text)] shadow-2xl ring-1 ring-black/5">
                    <p className="px-4 pb-1 pt-3 text-sm font-bold text-[var(--dim)]">
                      {props.search.trim() ? `“${props.search.trim()}” — ফলাফল` : "জনপ্রিয় পোস্ট"}
                    </p>
                    {(props.search.trim() ? props.posts : data.mostLiked).slice(0, 6).map((post) => (
                      <button key={post.id} type="button" onClick={() => props.onPost(post.id)}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--surface2)]">
                        <img src={post.imageUrl ?? catImage(post.category)} alt="" className="h-12 w-[72px] shrink-0 rounded-xl object-cover" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{post.title}</span>
                          <span className="block text-xs text-[var(--dim)]">{post.category} · {post.author.name} · {bn(post.views)} বার দেখা</span>
                        </span>
                      </button>
                    ))}
                    {props.search.trim() && props.posts.length === 0 && (
                      <p className="px-4 py-4 text-[var(--dim)]">কোনো পোস্ট মিলল না — অন্য শব্দে চেষ্টা করুন।</p>
                    )}
                    <div className="h-2" />
                  </div>
                )}
              </div>

              <div className={`mt-4 flex flex-wrap items-center gap-2 text-sm ${showFeatured ? "" : "justify-center"}`}>
                <span className="flex items-center gap-1 font-semibold text-white/90"><TrendingUp size={15} aria-hidden /> জনপ্রিয়:</span>
                {["Android", "Facebook", "YouTube", "AI", "ফ্রিল্যান্সিং", "ইন্টারনেট"].map((tag) => (
                  <button key={tag} type="button" onClick={() => props.onSearch(tag)}
                    className="rounded-full bg-white/15 px-3.5 py-1.5 font-medium ring-1 ring-white/30 transition hover:bg-white hover:text-violet-700">{tag}</button>
                ))}
              </div>
            </div>

            {/* Featured post card */}
            {showFeatured && current && (
              <div className="hero-card-3d rise rounded-[28px] bg-white/10 p-2 shadow-[0_24px_50px_rgba(30,10,80,0.35)] ring-1 ring-white/25 backdrop-blur-sm">
                <article key={current.id} aria-label="ফিচার্ড পোস্ট" className="hero-card-tilt rise overflow-hidden rounded-[22px] bg-white text-slate-900">
                  <button type="button" aria-label={current.title} onClick={() => props.onPost(current.id)} className="block w-full">
                    <Thumb post={current} tall />
                  </button>
                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-amber-700">
                        <Flame size={13} aria-hidden /> ফিচার্ড
                      </span>
                      <span className="rounded-full bg-violet-100 px-2.5 py-1 text-violet-700">{current.category}</span>
                      <span className="ml-auto text-slate-400">{bn((slide % featured.length) + 1)} / {bn(featured.length)}</span>
                    </div>
                    <h2 className="mt-3 line-clamp-2 text-xl font-bold leading-snug sm:text-2xl">{current.title}</h2>
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-500">{current.excerpt}</p>
                    <div className="mt-4 flex items-center gap-2.5">
                      <Avatar member={current.author} size={32} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{current.author.name}</span>
                        <span className="block text-xs text-slate-400">
                          {new Date(current.createdAt).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}
                          {" · "}{bn(current.views)} বার দেখা
                        </span>
                      </span>
                      <button type="button" onClick={() => props.onPost(current.id)}
                        className="ml-auto shrink-0 rounded-full bg-violet-700 px-4 py-2 text-sm font-bold text-white shadow-md shadow-violet-700/30 transition hover:bg-violet-800 active:scale-95">
                        আরো পড়ুন ›
                      </button>
                    </div>
                    <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3.5">
                      <button type="button" aria-label="আগের ফিচার্ড পোস্ট" onClick={() => setSlide((s) => (s - 1 + featured.length) % featured.length)}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-violet-100 hover:text-violet-700 active:scale-95">
                        <ChevronLeft size={18} aria-hidden />
                      </button>
                      <div className="flex flex-1 items-center justify-center gap-1.5">
                        {featured.map((p, i) => (
                          <button key={p.id} type="button" aria-label={`ফিচার্ড পোস্ট ${bn(i + 1)}`} onClick={() => setSlide(i)}
                            className={`h-2 min-h-0 rounded-full transition-all ${i === slide % featured.length ? "w-7 bg-violet-700" : "w-2 bg-slate-300 hover:bg-violet-300"}`} />
                        ))}
                      </div>
                      <button type="button" aria-label="পরের ফিচার্ড পোস্ট" onClick={() => setSlide((s) => (s + 1) % featured.length)}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-violet-100 hover:text-violet-700 active:scale-95">
                        <ChevronRight size={18} aria-hidden />
                      </button>
                    </div>
                  </div>
                </article>
              </div>
            )}
          </div>

          {/* Stats + community CTA */}
          <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-stretch">
            <section aria-label="কমিউনিটির পরিসংখ্যান"
              className="grid flex-1 grid-cols-4 divide-x divide-white/15 rounded-3xl bg-white/10 py-3.5 text-center ring-1 ring-white/20 backdrop-blur-sm">
              {[
                { label: "পোস্ট", value: data.stats.posts, icon: <PencilLine size={17} aria-hidden /> },
                { label: "সদস্য", value: data.stats.members, icon: <Users size={17} aria-hidden /> },
                { label: "আলোচনা", value: data.stats.questions, icon: <MessageCircle size={17} aria-hidden /> },
                { label: "কমেন্ট", value: data.stats.comments, icon: <Heart size={17} aria-hidden /> },
              ].map((st, i) => (
                <div key={st.label} className="px-1">
                  <p className="flex items-center justify-center gap-1.5 text-lg font-bold">
                    <span className="hero-bob text-amber-300" style={{ animationDelay: `${i * 0.45}s` }}>{st.icon}</span>{bn(st.value)}
                  </p>
                  <p className="text-xs text-white/75">{st.label}</p>
                </div>
              ))}
            </section>
            <div className="flex items-center justify-between gap-3 rounded-3xl bg-white/10 px-5 py-3.5 ring-1 ring-white/20 backdrop-blur-sm lg:w-[340px]">
              <p className="flex items-center gap-2 text-sm font-medium leading-snug">
                <Flame size={18} aria-hidden className="shrink-0 text-amber-300" />
                কমিউনিটিতে প্রশ্ন করুন, পয়েন্ট অর্জন করুন
              </p>
              <button type="button" onClick={props.onCommunity}
                className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-bold text-violet-700 shadow-md transition hover:bg-amber-300 hover:text-violet-900 active:scale-95">
                যোগ দিন ›
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4">
        {/* Stories — Facebook-style cards, one smooth-scrolling row */}
        <section aria-label="স্টোরি" className="mt-5">
          <div className="story-row -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 pt-1">
            {/* Create card */}
            <button type="button" aria-label="নিজের স্টোরি তৈরি করুন"
              onClick={() => { if (requireAuth()) setStoryOpen((v) => !v); }}
              className="story-card group relative h-[176px] w-[104px] shrink-0 overflow-hidden rounded-2xl bg-[var(--surface)] text-left shadow-md ring-1 ring-[var(--border)] sm:h-[196px] sm:w-[116px]">
              <span className="absolute inset-x-0 top-0 flex h-[68%] items-center justify-center overflow-hidden"
                style={{ background: data.me ? `linear-gradient(150deg, ${data.me.color}, #1d4ed8)` : "linear-gradient(150deg,#6d28d9,#1d4ed8)" }}>
                {data.me && <Avatar member={data.me} size={56} />}
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" />
              </span>
              <span className="absolute inset-x-0 bottom-0 flex h-[38%] flex-col items-center justify-end pb-2.5">
                <span className="absolute -top-4 flex h-9 w-9 items-center justify-center rounded-full bg-violet-700 text-white shadow-lg ring-4 ring-[var(--surface)] transition group-active:scale-90">
                  <Plus size={20} aria-hidden strokeWidth={3} />
                </span>
                <span className="px-1 text-center text-[13px] font-bold leading-tight">স্টোরি তৈরি করুন</span>
              </span>
            </button>

            {storyGroups.map((g) => {
              const latest = g.stories[g.stories.length - 1]!;
              return (
                <button key={g.author.id} type="button"
                  aria-label={`${g.author.name}-এর স্টোরি দেখুন${g.unseen ? " (নতুন)" : ""}`}
                  onClick={() => props.onStory(g.author.id)}
                  className="story-card relative h-[176px] w-[104px] shrink-0 overflow-hidden rounded-2xl text-left shadow-md ring-1 ring-black/5 sm:h-[196px] sm:w-[116px]"
                  style={latest.imageUrl ? undefined : { background: grad(latest.gradient) }}>
                  {latest.imageUrl ? (
                    <img src={latest.imageUrl} alt={`${g.author.name}-এর স্টোরির ছবি`}
                      className="story-card-img absolute inset-0 h-full w-full object-cover" loading="lazy" draggable={false} />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center px-2.5 pb-8">
                      <span className="line-clamp-4 text-center text-[15px] font-bold leading-snug text-white drop-shadow">
                        {latest.text}
                      </span>
                    </span>
                  )}
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/10" />
                  <span className="absolute left-2 top-2 rounded-full p-[3px] shadow-md"
                    style={{
                      background: g.unseen
                        ? "linear-gradient(135deg,#7c3aed,#2563eb 60%,#06b6d4)"
                        : "rgba(148,163,184,.85)",
                    }}>
                    <span className="block rounded-full border-2 border-white">
                      <Avatar member={g.author} size={34} />
                    </span>
                  </span>
                  {g.stories.length > 1 && (
                    <span className="absolute right-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur">
                      {bn(g.stories.length)}টি
                    </span>
                  )}
                  <span className="absolute inset-x-0 bottom-0 px-2.5 pb-2.5">
                    <span className="block truncate text-[13px] font-bold leading-tight text-white drop-shadow">
                      {g.author.isMe ? "আপনার স্টোরি" : g.author.name}
                    </span>
                    <span className="block text-[11px] font-medium text-white/85">
                      {timeAgo(latest.createdAt)}
                    </span>
                  </span>
                </button>
              );
            })}
            {storyGroups.length === 0 && (
              <div className="flex h-[176px] flex-1 items-center justify-center rounded-2xl bg-[var(--surface)] px-6 text-center shadow-sm ring-1 ring-[var(--border)] sm:h-[196px]">
                <p className="text-sm font-medium text-[var(--dim)]">
                  এখনো কোনো স্টোরি নেই — প্রথম স্টোরিটা আপনিই দিন!
                </p>
              </div>
            )}
          </div>
          {myGroup && (
            <p className="mt-1.5 text-xs font-medium text-[var(--dim)]">
              আপনার {bn(myGroup.stories.length)}টি স্টোরি চলছে — ২৪ ঘণ্টা পর নিজে নিজে চলে যাবে
            </p>
          )}

          {storyOpen && (
            <form className="rise mt-3 rounded-3xl bg-[var(--surface)] p-4 shadow-md ring-1 ring-[var(--border)]"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (storyMode === "photo" && !storyPhoto) { setStoryError("আগে একটি ছবি বেছে নিন"); return; }
                if (storyMode === "text" && !storyText.trim()) { setStoryError("স্টোরিতে কিছু লিখুন"); return; }
                setStoryError(""); addStory.mutate();
              }}>
              <div className="flex flex-wrap items-start gap-4">
                {/* Live preview, 9:16 like the viewer */}
                <div className="relative aspect-[9/16] w-[132px] shrink-0 overflow-hidden rounded-2xl text-white shadow-lg sm:w-[150px]"
                  style={storyMode === "text" || !storyPhoto ? { background: grad(storyGradient) } : undefined}>
                  {storyMode === "photo" && storyPhoto && (
                    <img src={storyPhoto.previewUrl} alt="স্টোরির প্রিভিউ" className="absolute inset-0 h-full w-full object-cover" />
                  )}
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25" />
                  {data.me && (
                    <span className="absolute left-2 top-2 flex items-center gap-1.5">
                      <Avatar member={data.me} size={22} />
                      <span className="text-[11px] font-bold drop-shadow">{data.me.name.split(" ")[0]}</span>
                    </span>
                  )}
                  {storyText.trim() && (
                    storyMode === "text" ? (
                      <span className="absolute inset-0 flex items-center justify-center px-3">
                        <span className="line-clamp-6 text-center text-lg font-bold leading-snug drop-shadow">{storyText.trim()}</span>
                      </span>
                    ) : (
                      <span className="absolute inset-x-2 bottom-3 line-clamp-3 text-center text-sm font-bold leading-snug drop-shadow">
                        {storyText.trim()}
                      </span>
                    )
                  )}
                  {storyMode === "photo" && !storyPhoto && (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-3 text-center">
                      <ImagePlus size={26} aria-hidden />
                      <span className="text-xs font-semibold">ছবি বেছে নিলে এখানে প্রিভিউ দেখাবে</span>
                    </span>
                  )}
                </div>

                <div className="min-w-[220px] flex-1">
                  <div className="flex rounded-full bg-[var(--surface2)] p-1" role="group" aria-label="স্টোরির ধরন">
                    {([["photo", "ছবির স্টোরি"], ["text", "লেখার স্টোরি"]] as const).map(([mode, label]) => (
                      <button key={mode} type="button" aria-pressed={storyMode === mode}
                        onClick={() => { setStoryMode(mode); setStoryError(""); }}
                        className={`flex-1 rounded-full py-2 text-sm font-bold transition active:scale-[.98] ${storyMode === mode ? "bg-violet-700 text-white shadow" : "text-[var(--dim)]"}`}>
                        {label}
                      </button>
                    ))}
                  </div>

                  {storyMode === "photo" ? (
                    <>
                      <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50 px-4 py-3.5 font-bold text-violet-700 transition hover:bg-violet-100">
                        <ImagePlus size={19} aria-hidden />
                        {storyPhoto ? "অন্য ছবি বেছে নিন" : "ছবি বেছে নিন"}
                        <input type="file" accept="image/*" aria-label="স্টোরির ছবি বেছে নিন" className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) pickImage(f).then(setStoryPhoto).catch(() => setStoryError("ছবি পড়া যায়নি"));
                            e.target.value = "";
                          }} />
                      </label>
                      <input aria-label="ছবির ক্যাপশন" value={storyText} maxLength={120}
                        onChange={(e) => setStoryText(e.target.value)}
                        placeholder="ক্যাপশন লিখুন (ইচ্ছে হলে)…"
                        className="mt-3 w-full rounded-full border border-[var(--border)] bg-[var(--surface2)] px-4 py-2.5 outline-none" />
                    </>
                  ) : (
                    <>
                      <textarea aria-label="স্টোরির লেখা" value={storyText} maxLength={180} rows={3}
                        onChange={(e) => setStoryText(e.target.value)}
                        placeholder="আজ কী হচ্ছে? বড় করে লিখুন…"
                        className="mt-3 w-full resize-none rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-3 outline-none" />
                      <p className="mt-3 text-sm font-bold text-[var(--dim)]">পেছনের রঙ বেছে নিন</p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {["violet", "blue", "pink", "green", "orange", "indigo", "rose", "teal"].map((g) => (
                          <button key={g} type="button" aria-label={`${g} রঙ`} aria-pressed={storyGradient === g}
                            onClick={() => setStoryGradient(g)}
                            className={`h-10 w-10 rounded-full shadow-md transition active:scale-90 ${storyGradient === g ? "ring-[3px] ring-violet-600 ring-offset-2 ring-offset-[var(--surface)]" : "ring-1 ring-black/10"}`}
                            style={{ background: grad(g) }} />
                        ))}
                      </div>
                    </>
                  )}

                  {storyError && <p role="alert" className="mt-2.5 font-medium text-rose-600">{storyError}</p>}
                  <div className="mt-4 flex gap-2">
                    <button type="submit" disabled={addStory.isPending}
                      className="flex-1 rounded-full bg-gradient-to-r from-violet-700 to-blue-600 py-3 font-bold text-white shadow-lg shadow-violet-700/25 transition hover:brightness-110 active:scale-[.98] disabled:opacity-60">
                      {addStory.isPending ? "প্রকাশ হচ্ছে…" : "স্টোরি প্রকাশ করুন"}
                    </button>
                    <button type="button" onClick={() => setStoryOpen(false)}
                      className="rounded-full bg-[var(--surface2)] px-5 py-3 font-bold text-[var(--dim)] active:scale-[.98]">
                      বাতিল
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-[var(--dim)]">স্টোরি ২৪ ঘণ্টা থাকবে, তারপর নিজে নিজে চলে যাবে।</p>
                </div>
              </div>
            </form>
          )}
        </section>

        {/* Most liked */}
        {!props.category && !props.search && (
          <Reveal><section aria-label="সর্বাধিক পছন্দ" className="mt-8">
            <h2 className="mb-4 flex items-center gap-2 text-2xl font-bold"><Heart className="text-rose-500" fill="currentColor" aria-hidden /> সর্বাধিক পছন্দ</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.mostLiked.map((p, i) => (
                <Reveal key={p.id} delay={i * 90} className="h-full">
                  <PostCard post={p} onPost={props.onPost} onProfile={props.onProfile} onLike={props.onLike} onSave={props.onSave} />
                </Reveal>
              ))}
            </div>
          </section></Reveal>
        )}

        {/* Recent discussion + join CTA */}
        {!props.category && !props.search && (
          <Reveal><section aria-label="সাম্প্রতিক আলোচনা" className="mt-10 grid gap-5 lg:grid-cols-[1fr_320px]">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-2xl font-bold"><MessageCircle className="text-violet-600" aria-hidden /> সাম্প্রতিক আলোচনা</h2>
                <button type="button" onClick={props.onCommunity} className="font-semibold text-violet-600">সকল দেখুন</button>
              </div>
              <div className="space-y-3">
                {data.questions.slice(0, 6).map((q) => (
                  <QuestionRow key={q.id} q={q} onProfile={props.onProfile} onVote={props.onVote} onOpen={props.onCommunity} />
                ))}
              </div>
            </div>
            <aside className="h-fit rounded-3xl bg-gradient-to-b from-violet-700 to-violet-900 p-6 text-center text-white">
              <Users className="mx-auto" size={36} aria-hidden />
              <h3 className="mt-3 text-xl font-bold">কমিউনিটিতে যোগ দিন</h3>
              <p className="mt-2 text-sm text-white/85">প্রশ্ন করুন, আলোচনায় অংশ নিন, পয়েন্ট অর্জন করুন এবং র‍্যাংক আপ করুন!</p>
              <button type="button" onClick={props.onCommunity}
                className="mt-4 rounded-full bg-white/15 px-5 py-2.5 font-semibold ring-1 ring-white/40">কমিউনিটি ব্রাউজ করুন</button>
              <div className="mt-5 border-t border-white/20 pt-4 text-left">
                <p className="mb-2 flex items-center gap-1.5 font-bold"><Trophy size={17} aria-hidden /> শীর্ষ সদস্য</p>
                {data.members.slice(0, 4).map((m, i) => (
                  <button key={m.id} type="button" onClick={() => props.onProfile(m.username)}
                    className="flex w-full items-center gap-2 py-1.5 text-left text-sm">
                    <span className="w-5 font-bold">{bn(i + 1)}.</span><Avatar member={m} size={24} />
                    <span className="truncate">{m.name}</span>
                    <span className="ml-auto font-semibold">{bn(m.points)} পয়েন্ট</span>
                  </button>
                ))}
                <button type="button" onClick={props.onMembers}
                  className="mt-3 w-full rounded-full bg-white/15 py-2 text-sm font-bold ring-1 ring-white/35">পুরো লিডারবোর্ড দেখুন</button>
              </div>
            </aside>
          </section></Reveal>
        )}

        {/* Recent posts + sidebar */}
        <section aria-label="সাম্প্রতিক পোস্ট" className="mt-10 grid gap-6 lg:grid-cols-[1fr_300px]">
          <div>
            <h2 className="mb-1 text-2xl font-bold">
              {props.search ? `“${props.search}” — সার্চ ফলাফল` : props.category ?? "সাম্প্রতিক পোস্ট"}
            </h2>
            {props.category && (
              <button type="button" onClick={() => props.onCategory(null)} className="mb-3 font-medium text-violet-600">← সব পোস্ট দেখুন</button>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Chip label="সব" active={!props.category} onClick={() => props.onCategory(null)} />
              {data.categories.filter((c) => c.count > 0).map((c) => (
                <Chip key={c.name} label={c.name} active={props.category === c.name} onClick={() => props.onCategory(c.name)} />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-[var(--dim)]">
                সাজান
                <select aria-label="পোস্ট সাজান" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-semibold text-[var(--text)]">
                  <option value="new">সর্বশেষ আগে</option>
                  <option value="liked">সবচেয়ে পছন্দের</option>
                  <option value="viewed">সবচেয়ে বেশি দেখা</option>
                  <option value="discussed">বেশি আলোচিত</option>
                </select>
              </label>
              <span className="text-sm text-[var(--dim)]">{bn(sortedPosts.length)}টি পোস্ট</span>
              <div className="ml-auto flex rounded-full bg-[var(--surface)] p-1 shadow-sm" role="group" aria-label="পোস্ট দেখার ধরন">
                <button type="button" aria-label="গ্রিড ভিউ" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold ${layout === "grid" ? "bg-violet-700 text-white" : "text-[var(--dim)]"}`}>
                  <LayoutGrid size={15} aria-hidden /> গ্রিড
                </button>
                <button type="button" aria-label="লিস্ট ভিউ" aria-pressed={layout === "list"} onClick={() => setLayout("list")}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold ${layout === "list" ? "bg-violet-700 text-white" : "text-[var(--dim)]"}`}>
                  <List size={15} aria-hidden /> লিস্ট
                </button>
              </div>
            </div>
            {props.posts.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[var(--surface)] p-8 text-center shadow-sm">
                <p className="font-semibold">কোনো পোস্ট পাওয়া যায়নি</p>
                <p className="mt-1 text-sm text-[var(--dim)]">অন্য শব্দে খুঁজুন, অথবা নিজেই প্রথম পোস্টটি করুন।</p>
                <button type="button" onClick={props.onCreate} className="mt-4 rounded-full bg-violet-700 px-5 py-2.5 font-semibold text-white">পোস্ট করুন</button>
              </div>
            ) : (
              <>
                <div className={layout === "grid" ? "mt-5 grid gap-4 sm:grid-cols-2" : "mt-5 space-y-3"}>
                  {sortedPosts.slice(0, visible).map((p, i) => (
                    <Reveal key={p.id} delay={(i % 6) * 70} className="h-full">
                      <PostCard post={p} list={layout === "list"} onPost={props.onPost}
                        onProfile={props.onProfile} onLike={props.onLike} onSave={props.onSave} />
                    </Reveal>
                  ))}
                </div>
                {visible < sortedPosts.length && (
                  <button type="button" onClick={() => setVisible((v) => v + 6)}
                    className="mt-6 w-full rounded-full bg-[var(--surface)] py-3 font-bold text-violet-700 shadow-sm ring-1 ring-[var(--border)]">
                    আরও পোস্ট দেখুন ({bn(sortedPosts.length - visible)}টি বাকি)
                  </button>
                )}
                {visible >= sortedPosts.length && sortedPosts.length > 6 && (
                  <p className="mt-6 text-center text-sm text-[var(--dim)]">সব পোস্ট দেখা শেষ — নতুন পোস্ট করে কমিউনিটিকে এগিয়ে নিন!</p>
                )}
              </>
            )}
          </div>
          <aside className="space-y-5">
            <div className="rounded-2xl bg-[var(--surface)] p-4 shadow-sm">
              <h3 className="mb-3 text-lg font-bold">ক্যাটাগরি</h3>
              <ul>
                {data.categories.map((c) => (
                  <li key={c.name} className="border-b border-[var(--border)] last:border-0">
                    <button type="button" onClick={() => props.onCategory(c.name)}
                      className="flex w-full items-center gap-2.5 py-2 text-left">
                      <img src={catImage(c.name)} alt="" className="h-9 w-12 shrink-0 rounded-lg object-cover" loading="lazy" />
                      <span className="min-w-0 flex-1 truncate font-medium text-violet-600">{c.name}</span>
                      <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs text-[var(--dim)]">{bn(c.count)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-[var(--surface)] p-4 shadow-sm">
              <h3 className="mb-3 text-lg font-bold">আরও দেখুন</h3>
              {["Android Custom Rom", "Apps review", "Tools"].map((name) => (
                <button key={name} type="button" onClick={() => props.onCategory(name)}
                  className="flex w-full items-center justify-between border-b border-[var(--border)] py-3 text-left last:border-0">
                  {name}<ChevronRight size={18} className="text-[var(--dim)]" aria-hidden />
                </button>
              ))}
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${active ? "bg-violet-700 text-white" : "bg-[var(--surface)] text-[var(--dim)] shadow-sm"}`}>
      {label}
    </button>
  );
}

function QuestionRow({ q, onProfile, onVote, onOpen }: {
  q: Question; onProfile: (u: string) => void; onVote: (id: number) => void; onOpen: () => void;
}) {
  const answered = q.answerCount > 0;
  return (
    <article className="lift card-shadow rise group flex gap-3 rounded-3xl bg-[var(--surface)] p-3.5 sm:gap-4 sm:p-4">
      <div className="flex shrink-0 flex-col gap-1.5" role="group" aria-label="ভোট ও উত্তর">
        <button type="button" aria-label={`ভোট দিন: ${q.title}`} aria-pressed={q.voted} onClick={() => onVote(q.id)}
          className={`flex w-[62px] flex-col items-center rounded-2xl px-2 py-2 transition active:scale-95 ${
            q.voted
              ? "bg-gradient-to-b from-violet-700 to-indigo-600 text-white shadow-md shadow-violet-700/30"
              : "bg-violet-500/10 text-violet-700 ring-1 ring-violet-500/20 hover:bg-violet-500/15"}`}>
          <ChevronDown size={15} aria-hidden className="rotate-180" />
          <span className="text-[17px] font-bold leading-tight">{bn(q.votes)}</span>
          <span className={`text-[11px] font-semibold leading-tight ${q.voted ? "text-white/85" : "text-[var(--dim)]"}`}>ভোট</span>
        </button>
        <button type="button" aria-label={`${q.title} — ${bn(q.answerCount)}টি উত্তর দেখুন`} onClick={onOpen}
          className={`flex w-[62px] flex-col items-center rounded-2xl px-2 py-2 transition active:scale-95 ${
            answered
              ? "bg-emerald-500/12 text-emerald-700 ring-1 ring-emerald-500/25 hover:bg-emerald-500/20"
              : "bg-amber-500/12 text-amber-700 ring-1 ring-amber-500/25 hover:bg-amber-500/20"}`}>
          <MessageCircle size={15} aria-hidden />
          <span className="text-[17px] font-bold leading-tight">{bn(q.answerCount)}</span>
          <span className="text-[11px] font-semibold leading-tight opacity-80">উত্তর</span>
        </button>
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 ring-1 ring-violet-500/20">{q.category}</span>
          {answered ? (
            <span className="flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              <CheckCheck size={12} aria-hidden /> উত্তর পেয়েছে
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
              <Flame size={12} aria-hidden /> উত্তর বাকি — আপনিই দিন
            </span>
          )}
        </div>
        <button type="button" onClick={onOpen} className="mt-1.5 block text-left">
          <span className="text-[16px] font-bold leading-snug transition group-hover:text-violet-700 sm:text-[17px]">{q.title}</span>
        </button>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--dim)]">
          <button type="button" onClick={() => onProfile(q.author.username)} className="flex items-center gap-1.5 font-medium text-[var(--text)]">
            <Avatar member={q.author} size={20} />{q.author.name}
          </button>
          <span className="flex items-center gap-1"><Clock size={13} aria-hidden />{timeAgo(q.createdAt)}</span>
          <span className="flex items-center gap-1"><Eye size={14} aria-hidden />{bn(q.views)} বার দেখা</span>
          <button type="button" onClick={onOpen} className="ml-auto flex items-center gap-0.5 font-bold text-violet-700">
            {answered ? "উত্তর পড়ুন" : "উত্তর দিন"}<ChevronRight size={15} aria-hidden />
          </button>
        </p>
      </div>
    </article>
  );
}

function FollowButton({ member, onFollow }: { member: Member; onFollow: (u: string) => void }) {
  if (member.isMe) return null;
  return (
    <button type="button" aria-pressed={member.following} onClick={() => onFollow(member.username)}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition active:scale-95 ${
        member.following ? "bg-violet-100 text-violet-700" : "bg-violet-700 text-white shadow-md shadow-violet-700/25"}`}>
      {member.following ? <UserCheck size={16} aria-hidden /> : <UserPlus size={16} aria-hidden />}
      {member.following ? "ফলো করছেন" : "ফলো করুন"}
    </button>
  );
}

function MembersView({ data, onProfile, onFollow }: {
  data: HomeData; onProfile: (u: string) => void; onFollow: (u: string) => void;
}) {
  const [q, setQ] = useState("");
  const members = data.members.filter((m) =>
    !q.trim() || m.name.toLowerCase().includes(q.trim().toLowerCase()) || m.username.includes(q.trim().toLowerCase()));
  const podium = data.members.slice(0, 3);
  const medal = ["bg-amber-400 text-amber-950", "bg-slate-300 text-slate-800", "bg-orange-300 text-orange-950"];
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 pb-16">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Trophy className="text-amber-500" aria-hidden /> শীর্ষ সদস্য ও লিডারবোর্ড</h1>
      <p className="mt-1 text-[var(--dim)]">পোস্টে +২০, উত্তরে +১০ পয়েন্ট — র‍্যাংক আপ করে লেজেন্ড হোন।</p>
      <div className="mt-6 grid grid-cols-3 items-end gap-2 sm:gap-3">
        {[podium[1], podium[0], podium[2]].map((m, i) => m && (
          <button key={m.id} type="button" onClick={() => onProfile(m.username)}
            className={`card-shadow rise rounded-3xl bg-[var(--surface)] px-2 text-center ${i === 1 ? "pb-6 pt-5 ring-2 ring-amber-300" : "pb-4 pt-4"}`}>
            <span className="relative inline-block">
              <Avatar member={m} size={i === 1 ? 68 : 52} />
              <span className={`absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ring-2 ring-[var(--surface)] ${medal[i === 1 ? 0 : i === 0 ? 1 : 2]}`}>
                {bn(i === 1 ? 1 : i === 0 ? 2 : 3)}
              </span>
            </span>
            <span className="mt-2 block truncate font-bold">{m.name}</span>
            <span className="block text-xs font-semibold text-violet-600">{levelOf(m.points).label}</span>
            <span className="mt-1 block text-sm font-bold">{bn(m.points)} পয়েন্ট</span>
          </button>
        ))}
      </div>
      <label className="card-shadow mt-6 flex items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-1">
        <Search size={19} className="shrink-0 text-[var(--dim)]" aria-hidden />
        <input aria-label="সদস্য খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="নাম বা ইউজারনেম দিয়ে সদস্য খুঁজুন…"
          className="w-full bg-transparent py-2 outline-none" />
        {q && <button type="button" aria-label="সদস্য সার্চ মুছুন" onClick={() => setQ("")} className="rounded-full p-1"><X size={17} aria-hidden /></button>}
      </label>
      <div className="card-shadow mt-4 divide-y divide-[var(--border)] overflow-hidden rounded-3xl bg-[var(--surface)]">
        {members.map((m) => {
          const rank = data.members.findIndex((x) => x.id === m.id) + 1;
          return (
            <div key={m.id} className="flex items-center gap-3 p-3.5 sm:p-4">
              <span className="w-7 shrink-0 text-center font-bold text-[var(--dim)]">{bn(rank)}</span>
              <button type="button" onClick={() => onProfile(m.username)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Avatar member={m} size={46} />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1.5 font-bold">
                    <span className="truncate">{m.name}</span>
                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700">{m.role}</span>
                  </span>
                  <span className="block truncate text-[13px] text-[var(--dim)]">
                    @{m.username} · {levelOf(m.points).label} · {bn(m.postCount)} পোস্ট · {bn(m.followers)} ফলোয়ার
                  </span>
                </span>
              </button>
              <span className="hidden shrink-0 text-right sm:block">
                <span className="block font-bold">{bn(m.points)}</span>
                <span className="block text-xs text-[var(--dim)]">পয়েন্ট</span>
              </span>
              <FollowButton member={m} onFollow={onFollow} />
            </div>
          );
        })}
        {members.length === 0 && <p className="p-8 text-center text-[var(--dim)]">এই নামে কোনো সদস্য পাওয়া যায়নি।</p>}
      </div>
    </main>
  );
}

function SavedView({ data, onPost, onProfile, onLike, onHome }: {
  data: HomeData; onPost: (id: number) => void; onProfile: (u: string) => void;
  onLike: (id: number) => void; onHome: () => void;
}) {
  const saved = data.posts.filter((p) => p.saved);
  return (
    <main className="mx-auto max-w-5xl px-4 py-6 pb-16">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Bookmark className="text-violet-600" fill="currentColor" aria-hidden /> সেভ করা পোস্ট</h1>
      <p className="mt-1 text-[var(--dim)]">পরে পড়ার জন্য রাখা আপনার {bn(saved.length)}টি পোস্ট।</p>
      {saved.length === 0 ? (
        <div className="card-shadow mt-6 rounded-3xl bg-[var(--surface)] p-10 text-center">
          <Bookmark size={40} className="mx-auto text-[var(--dim)]" aria-hidden />
          <p className="mt-3 font-bold">এখনো কিছু সেভ করেননি</p>
          <p className="mt-1 text-sm text-[var(--dim)]">যেকোনো পোস্টের নিচে “সেভ” চাপলেই সেটি এখানে জমা হবে।</p>
          <button type="button" onClick={onHome} className="mt-4 rounded-full bg-violet-700 px-5 py-2.5 font-bold text-white">পোস্ট দেখুন</button>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {saved.map((p) => <PostCard key={p.id} post={p} onPost={onPost} onProfile={onProfile} onLike={onLike} />)}
        </div>
      )}
    </main>
  );
}

function NotificationsView({ data, onPost, flash, invalidate }: {
  data: HomeData; onPost: (id: number) => void; flash: (m: string) => void; invalidate: () => void;
}) {
  const markRead = useMutation({ mutationFn: () => api.markNotificationsRead({}),
    onSuccess: () => { invalidate(); flash("সব নোটিফিকেশন পড়া হয়েছে"); },
    onError: () => flash("আপডেট করা যায়নি") });
  const clear = useMutation({ mutationFn: () => api.clearNotifications({}),
    onSuccess: () => { invalidate(); flash("নোটিফিকেশন মুছে ফেলা হয়েছে"); },
    onError: () => flash("মোছা যায়নি") });
  const iconFor = (kind: string) => kind === "follow" ? <UserPlus size={19} aria-hidden />
    : kind === "comment" ? <MessageCircle size={19} aria-hidden />
    : kind === "post" ? <PencilLine size={19} aria-hidden /> : <BellRing size={19} aria-hidden />;
  return (
    <main className="mx-auto max-w-3xl px-4 py-6 pb-16">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Bell className="text-violet-600" aria-hidden /> নোটিফিকেশন</h1>
        {data.unreadCount > 0 && <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-bold text-white">{bn(data.unreadCount)}টি নতুন</span>}
        <div className="ml-auto flex gap-2">
          <button type="button" disabled={!data.notifications.length || markRead.isPending} onClick={() => markRead.mutate()}
            className="flex items-center gap-1 rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-bold shadow-sm disabled:opacity-50">
            <CheckCheck size={16} aria-hidden /> সব পড়া হয়েছে
          </button>
          <button type="button" disabled={!data.notifications.length || clear.isPending} onClick={() => clear.mutate()}
            className="flex items-center gap-1 rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-bold text-rose-600 shadow-sm disabled:opacity-50">
            <Trash2 size={16} aria-hidden /> সব মুছুন
          </button>
        </div>
      </div>
      <p className="mt-1 text-[var(--dim)]">আপনার পোস্ট, কমেন্ট আর ফলোর আপডেট এখানে আসবে।</p>
      {data.notifications.length === 0 ? (
        <div className="card-shadow mt-6 rounded-3xl bg-[var(--surface)] p-10 text-center">
          <BellRing size={40} className="mx-auto text-[var(--dim)]" aria-hidden />
          <p className="mt-3 font-bold">এখনো কোনো নোটিফিকেশন নেই</p>
          <p className="mt-1 text-sm text-[var(--dim)]">পোস্ট করুন, কমেন্ট করুন বা কাউকে ফলো করুন — আপডেট এখানে দেখাবে।</p>
        </div>
      ) : (
        <div className="card-shadow mt-6 divide-y divide-[var(--border)] overflow-hidden rounded-3xl bg-[var(--surface)]">
          {data.notifications.map((n) => (
            <button key={n.id} type="button" disabled={!n.postId}
              onClick={() => { if (n.postId) onPost(n.postId); }}
              className={`flex w-full items-start gap-3 p-4 text-left ${n.isRead ? "" : "bg-violet-500/10"} disabled:cursor-default`}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${n.isRead ? "bg-[var(--surface2)] text-[var(--dim)]" : "bg-violet-700 text-white"}`}>
                {iconFor(n.kind)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-snug">{n.title}</span>
                {n.body && <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">{n.body}</span>}
                <span className="mt-0.5 block text-xs text-[var(--dim)]">{timeAgo(n.createdAt)}{n.postId ? " · পোস্টটি খুলতে চাপুন" : ""}</span>
              </span>
              {!n.isRead && <span aria-hidden className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-600" />}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}

function PostView(props: {
  id: number; allPosts: Post[]; onPost: (id: number) => void; onProfile: (u: string) => void;
  onLike: (id: number) => void; onSave: (id: number) => void;
  onFollow: (u: string) => void; onHome: () => void;
  flash: (m: string) => void; invalidate: () => void;
}) {
  const [comment, setComment] = useState("");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingComment, setEditingComment] = useState<number | null>(null);
  const [editCommentText, setEditCommentText] = useState("");
  const [confirmDeleteComment, setConfirmDeleteComment] = useState<number | null>(null);
  const { auth, loggedIn, requireAuth, openAuth } = useAuth();
  const isAdmin = Boolean(auth.profile?.isAdmin);
  const [confirmAdminDelete, setConfirmAdminDelete] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const [commentError, setCommentError] = useState("");
  const detail = useQuery({ queryKey: ["post", props.id], queryFn: () => api.getPost({ id: props.id }), refetchInterval: 30_000 });
  const addComment = useMutation({
    mutationFn: () => api.addComment({ postId: props.id, body: comment.trim() }),
    onSuccess: () => { setComment(""); props.flash("কমেন্ট যোগ হয়েছে"); props.invalidate(); },
    onError: () => props.flash("কমেন্ট করা যায়নি"),
  });
  const commentLike = useMutation({ mutationFn: (commentId: number) => api.toggleCommentLike({ commentId }),
    onSuccess: props.invalidate, onError: () => props.flash("লাইক দেওয়া যায়নি") });
  const updatePost = useMutation({ mutationFn: () => api.updatePost({ id: props.id, title: editTitle.trim(), body: editBody.trim() }),
    onSuccess: (r) => { setEditing(false);
      props.flash(r.status === "pending"
        ? "পোস্ট আপডেট হয়েছে — আবার অ্যাডমিনের অনুমোদনের অপেক্ষায়"
        : "পোস্ট আপডেট হয়েছে");
      props.invalidate(); },
    onError: () => props.flash("পোস্ট আপডেট করা যায়নি") });
  const moderate = useMutation({
    mutationFn: (action: "approve" | "reject" | "hide" | "unhide" | "delete") =>
      api.moderatePost({ id: props.id, action }),
    onSuccess: (_r, action) => {
      props.flash(action === "approve" ? "পোস্ট অনুমোদিত হয়েছে — এখন সবার জন্য live"
        : action === "reject" ? "পোস্ট বাতিল করা হয়েছে"
        : action === "hide" ? "পোস্ট লুকানো হয়েছে"
        : action === "unhide" ? "পোস্ট আবার দেখানো হচ্ছে" : "পোস্ট ডিলিট হয়েছে");
      props.invalidate();
      if (action === "delete") props.onHome();
    },
    onError: () => props.flash("কাজটি করা যায়নি, আবার চেষ্টা করুন"),
  });
  const deletePost = useMutation({ mutationFn: () => api.deletePost({ id: props.id }),
    onSuccess: () => { props.flash("পোস্ট ডিলিট হয়েছে"); props.invalidate(); props.onHome(); },
    onError: () => props.flash("পোস্ট ডিলিট করা যায়নি") });
  const updateComment = useMutation({
    mutationFn: (id: number) => api.updateComment({ id, body: editCommentText.trim() }),
    onSuccess: () => { setEditingComment(null); props.flash("কমেন্ট আপডেট হয়েছে"); props.invalidate(); },
    onError: () => props.flash("কমেন্ট আপডেট করা যায়নি"),
  });
  const deleteComment = useMutation({
    mutationFn: (id: number) => api.deleteComment({ id }),
    onSuccess: () => { setConfirmDeleteComment(null); props.flash("কমেন্ট ডিলিট হয়েছে"); props.invalidate(); },
    onError: () => props.flash("কমেন্ট ডিলিট করা যায়নি"),
  });
  const post = detail.data?.post ?? props.allPosts.find((p) => p.id === props.id);
  if (!post) return <p className="px-4 py-16 text-center text-[var(--dim)]">পোস্ট লোড হচ্ছে…</p>;
  const related = props.allPosts.filter((p) => p.id !== post.id && p.category === post.category && p.status === "approved").slice(0, 4);
  const isMine = post.isMine;
  return (
    <main className="mx-auto max-w-3xl px-4 py-6 pb-16">
      <div aria-hidden className="fixed inset-x-0 top-0 z-50 h-1 bg-transparent">
        <div className="h-full bg-gradient-to-r from-violet-600 to-fuchsia-500 transition-[width] duration-150" style={{ width: `${progress}%` }} />
      </div>
      <button type="button" onClick={props.onHome} className="mb-3 flex items-center gap-1 font-semibold text-violet-600">
        <ChevronLeft size={18} aria-hidden /> সব পোস্টে ফিরুন
      </button>
      <article className="card-shadow overflow-hidden rounded-3xl bg-[var(--surface)]">
        <Thumb post={post} tall />
        <div className="p-5 sm:p-7">
          <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-700">{post.category}</span>
          {post.status !== "approved" && (
            <p role="status" className={`mt-3 rounded-2xl px-4 py-3 font-semibold ${
              post.status === "pending" ? "bg-amber-500/15 text-amber-800"
              : post.status === "rejected" ? "bg-rose-500/10 text-rose-700"
              : "bg-slate-500/15 text-slate-700"}`}>
              {post.status === "pending"
                ? "⏳ এই পোস্টটি অ্যাডমিনের অনুমোদনের অপেক্ষায় আছে — অনুমোদন হলে সবার জন্য প্রকাশিত হবে। এখন শুধু আপনি আর অ্যাডমিন দেখতে পাচ্ছেন।"
                : post.status === "rejected"
                ? "❌ অ্যাডমিন এই পোস্টটি বাতিল করেছেন — এটি প্রকাশিত হয়নি। লেখা ঠিক করে এডিট করলে আবার অনুমোদনের জন্য যাবে।"
                : "🙈 এই পোস্টটি অ্যাডমিন লুকিয়ে রেখেছেন — এখন শুধু আপনি আর অ্যাডমিন দেখতে পাচ্ছেন।"}
            </p>
          )}
          {isAdmin && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-500/10 px-4 py-3">
              <span className="flex items-center gap-1.5 font-bold text-amber-800">
                <ShieldCheck size={18} aria-hidden /> অ্যাডমিন কন্ট্রোল
              </span>
              {post.status === "pending" && (<>
                <button type="button" disabled={moderate.isPending} onClick={() => moderate.mutate("approve")}
                  className="flex items-center gap-1 rounded-full bg-emerald-600 px-4 py-1.5 font-bold text-white disabled:opacity-60">
                  <Check size={16} aria-hidden /> অনুমোদন করুন
                </button>
                <button type="button" disabled={moderate.isPending} onClick={() => moderate.mutate("reject")}
                  className="flex items-center gap-1 rounded-full bg-rose-600 px-4 py-1.5 font-bold text-white disabled:opacity-60">
                  <X size={16} aria-hidden /> বাতিল করুন
                </button>
              </>)}
              {post.status === "rejected" && (
                <button type="button" disabled={moderate.isPending} onClick={() => moderate.mutate("approve")}
                  className="flex items-center gap-1 rounded-full bg-emerald-600 px-4 py-1.5 font-bold text-white disabled:opacity-60">
                  <Check size={16} aria-hidden /> অনুমোদন করুন
                </button>
              )}
              {post.status === "approved" && (
                <button type="button" disabled={moderate.isPending} onClick={() => moderate.mutate("hide")}
                  className="flex items-center gap-1 rounded-full bg-slate-700 px-4 py-1.5 font-bold text-white disabled:opacity-60">
                  <EyeOff size={16} aria-hidden /> পোস্ট লুকান
                </button>
              )}
              {post.status === "hidden" && (
                <button type="button" disabled={moderate.isPending} onClick={() => moderate.mutate("unhide")}
                  className="flex items-center gap-1 rounded-full bg-emerald-600 px-4 py-1.5 font-bold text-white disabled:opacity-60">
                  <Eye size={16} aria-hidden /> আবার দেখান
                </button>
              )}
              {!isMine && (confirmAdminDelete ? (<>
                <button type="button" disabled={moderate.isPending} onClick={() => moderate.mutate("delete")}
                  className="rounded-full bg-rose-600 px-4 py-1.5 font-bold text-white disabled:opacity-60">নিশ্চিত ডিলিট করুন</button>
                <button type="button" onClick={() => setConfirmAdminDelete(false)}
                  className="rounded-full bg-[var(--surface)] px-4 py-1.5 font-semibold">না</button>
              </>) : (
                <button type="button" onClick={() => setConfirmAdminDelete(true)}
                  className="flex items-center gap-1 rounded-full bg-rose-500/10 px-4 py-1.5 font-bold text-rose-600">
                  <Trash2 size={16} aria-hidden /> ডিলিট করুন
                </button>
              ))}
            </div>
          )}
          <h1 className="mt-3 text-2xl font-bold leading-tight sm:text-3xl">{post.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[var(--dim)]">
            <button type="button" onClick={() => props.onProfile(post.author.username)} className="flex items-center gap-2 font-semibold text-[var(--text)]">
              <Avatar member={post.author} size={34} />
              <span className="text-left leading-tight">{post.author.name}<span className="block text-xs font-normal text-[var(--dim)]">{post.author.role} · {bn(post.author.points)} পয়েন্ট</span></span>
            </button>
            <span>{timeAgo(post.createdAt)}</span>
            <span className="flex items-center gap-1"><Eye size={16} aria-hidden />{bn(post.views)} বার দেখা</span>
            <span className="flex items-center gap-1"><Clock size={15} aria-hidden />{bn(readMins(post.body))} মিনিট পড়া</span>
            <span className="ml-auto"><FollowButton member={post.author} onFollow={props.onFollow} /></span>
          </div>
          {editing ? (
            <form className="mt-5 space-y-3 rounded-2xl bg-[var(--surface2)] p-4" onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (editTitle.trim().length < 5 || editBody.trim().length < 20) { props.flash("শিরোনাম ও লেখা আরেকটু বড় করুন"); return; }
              updatePost.mutate();
            }}>
              <label className="block">
                <span className="text-sm font-bold">শিরোনাম</span>
                <input aria-label="পোস্টের নতুন শিরোনাম" value={editTitle} onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none" />
              </label>
              <label className="block">
                <span className="text-sm font-bold">লেখা</span>
                <textarea aria-label="পোস্টের নতুন লেখা" value={editBody} onChange={(e) => setEditBody(e.target.value)} rows={9}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none" />
              </label>
              <div className="flex gap-2">
                <button type="submit" disabled={updatePost.isPending} className="rounded-full bg-violet-700 px-5 py-2 font-bold text-white">আপডেট সেভ করুন</button>
                <button type="button" onClick={() => setEditing(false)} className="rounded-full bg-[var(--surface)] px-5 py-2 font-semibold">বাতিল</button>
              </div>
            </form>
          ) : (
            <div className="mt-5 space-y-4 text-[17px] leading-relaxed">
              {post.body.split(/\n\n+/).map((para, i) => <p key={i}>{para}</p>)}
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
            {post.status === "approved" && (<>
            <button type="button" aria-pressed={post.liked} onClick={() => props.onLike(post.id)}
              className={`flex items-center gap-2 rounded-full px-4 py-2 font-semibold ${post.liked ? "bg-rose-600 text-white" : "bg-[var(--surface2)]"}`}>
              <Heart size={18} aria-hidden fill={post.liked ? "currentColor" : "none"} /> লাইক · {bn(post.likes)}
            </button>
            <button type="button" aria-pressed={post.saved} onClick={() => props.onSave(post.id)}
              className={`flex items-center gap-2 rounded-full px-4 py-2 font-semibold ${post.saved ? "bg-violet-700 text-white" : "bg-[var(--surface2)]"}`}>
              <Bookmark size={18} aria-hidden fill={post.saved ? "currentColor" : "none"} /> {post.saved ? "সেভ হয়েছে" : "সেভ করুন"}
            </button>
            </>)}
            {isMine && !editing && (
              <>
                <button type="button" onClick={() => { setEditTitle(post.title); setEditBody(post.body); setEditing(true); }}
                  className="flex items-center gap-2 rounded-full bg-[var(--surface2)] px-4 py-2 font-semibold">
                  <Edit3 size={17} aria-hidden /> এডিট
                </button>
                {confirmDelete ? (
                  <>
                    <button type="button" disabled={deletePost.isPending} onClick={() => deletePost.mutate()}
                      className="rounded-full bg-rose-600 px-4 py-2 font-bold text-white">নিশ্চিত ডিলিট করুন</button>
                    <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full bg-[var(--surface2)] px-4 py-2 font-semibold">না</button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmDelete(true)}
                    className="flex items-center gap-2 rounded-full bg-rose-500/10 px-4 py-2 font-semibold text-rose-600">
                    <Trash2 size={17} aria-hidden /> ডিলিট
                  </button>
                )}
              </>
            )}
          </div>
          {confirmDelete && <p role="alert" className="mt-2 text-sm font-medium text-rose-600">পোস্ট ও এর সব কমেন্ট মুছে যাবে। নিশ্চিত হলে “নিশ্চিত ডিলিট করুন” চাপুন।</p>}
        </div>
      </article>

      <section aria-label="কমেন্ট" className="mt-6 rounded-3xl bg-[var(--surface)] p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-bold">কমেন্ট ({bn(detail.data?.comments.length ?? post.commentCount)})</h2>
        <div className="mt-4 space-y-4">
          {(detail.data?.comments ?? []).map((c) => (
            <div key={c.id} className="flex gap-3">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 font-bold text-white">{initial(c.authorName)}</span>
              <div className="min-w-0 flex-1 rounded-2xl bg-[var(--surface2)] px-4 py-2.5">
                <p className="text-sm font-bold">{c.authorName}
                  {c.isMine && <span className="ml-1.5 rounded-full bg-violet-700/10 px-2 py-0.5 text-[11px] font-bold text-violet-700">আপনি</span>}
                  <span className="ml-1 font-normal text-[var(--dim)]">{timeAgo(c.createdAt)}</span></p>
                {editingComment === c.id ? (
                  <form className="mt-1.5 flex gap-2" onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    if (editCommentText.trim()) updateComment.mutate(c.id);
                  }}>
                    <input aria-label="কমেন্টের নতুন লেখা" value={editCommentText}
                      onChange={(e) => setEditCommentText(e.target.value)} autoFocus
                      className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 outline-none" />
                    <button type="submit" disabled={updateComment.isPending}
                      className="shrink-0 rounded-full bg-violet-700 px-3.5 font-semibold text-white">সেভ</button>
                    <button type="button" onClick={() => setEditingComment(null)}
                      className="shrink-0 rounded-full bg-[var(--surface)] px-3.5 font-semibold">বাতিল</button>
                  </form>
                ) : (
                  <>
                    <p className="mt-0.5">{c.body}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-3">
                      <button type="button" aria-label={`${c.authorName}-এর কমেন্টে লাইক`} aria-pressed={c.liked}
                        onClick={() => { if (requireAuth()) commentLike.mutate(c.id); }}
                        className={`flex items-center gap-1 text-[13px] font-semibold ${c.liked ? "text-rose-600" : "text-[var(--dim)]"}`}>
                        <Heart size={14} aria-hidden fill={c.liked ? "currentColor" : "none"} />{bn(c.likes)} লাইক
                      </button>
                      {c.isMine && (confirmDeleteComment === c.id ? (
                        <>
                          <button type="button" disabled={deleteComment.isPending}
                            onClick={() => deleteComment.mutate(c.id)}
                            className="text-[13px] font-bold text-rose-600">নিশ্চিত ডিলিট করুন</button>
                          <button type="button" onClick={() => setConfirmDeleteComment(null)}
                            className="text-[13px] font-semibold text-[var(--dim)]">না</button>
                        </>
                      ) : (
                        <>
                          <button type="button" aria-label="নিজের কমেন্ট এডিট করুন"
                            onClick={() => { setEditCommentText(c.body); setEditingComment(c.id); }}
                            className="flex items-center gap-1 text-[13px] font-semibold text-[var(--dim)]">
                            <Edit3 size={13} aria-hidden /> এডিট
                          </button>
                          <button type="button" aria-label="নিজের কমেন্ট ডিলিট করুন"
                            onClick={() => setConfirmDeleteComment(c.id)}
                            className="flex items-center gap-1 text-[13px] font-semibold text-rose-600">
                            <Trash2 size={13} aria-hidden /> ডিলিট
                          </button>
                        </>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
          {detail.data && detail.data.comments.length === 0 && (
            <p className="text-[var(--dim)]">এখনো কোনো কমেন্ট নেই — প্রথম কমেন্টটি আপনিই করুন!</p>
          )}
        </div>
        {post.status !== "approved" ? (
          <p className="mt-5 rounded-2xl bg-[var(--surface2)] px-4 py-3 text-center font-medium text-[var(--dim)]">
            পোস্টটি প্রকাশিত হলে কমেন্ট করা যাবে।
          </p>
        ) : !loggedIn ? (
          <button type="button" onClick={openAuth}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-violet-700 py-3 font-bold text-white">
            <LogIn size={18} aria-hidden /> কমেন্ট করতে লগইন করুন
          </button>
        ) : (
        <form className="mt-5 flex gap-2" onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!comment.trim()) { setCommentError("আগে কমেন্ট লিখুন"); return; } setCommentError(""); addComment.mutate();
        }}>
          <input aria-label="আপনার কমেন্ট" value={comment} onChange={(e) => setComment(e.target.value)}
            placeholder="আপনার মতামত লিখুন…"
            className="w-full rounded-full border border-[var(--border)] bg-[var(--surface2)] px-4 py-2 outline-none" />
          <button type="submit" aria-label="কমেন্ট পাঠান" disabled={addComment.isPending}
            className="flex shrink-0 items-center gap-1 rounded-full bg-violet-700 px-4 font-semibold text-white">
            <Send size={16} aria-hidden /> পাঠান
          </button>
        </form>
        )}
        {commentError && <p role="alert" className="mt-2 font-medium text-rose-600">{commentError}</p>}
      </section>

      {related.length > 0 && (
        <section aria-label="সম্পর্কিত পোস্ট" className="mt-8">
          <h2 className="mb-4 text-xl font-bold">সম্পর্কিত পোস্ট</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {related.map((p) => (
              <PostCard key={p.id} post={p} onPost={props.onPost} onProfile={props.onProfile} onLike={props.onLike} onSave={props.onSave} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function CommunityView(props: {
  questions: Question[]; onProfile: (u: string) => void; onVote: (id: number) => void;
  flash: (m: string) => void; invalidate: () => void;
}) {
  const [title, setTitle] = useState("");
  const [cat, setCat] = useState("General Discussion");
  const [openId, setOpenId] = useState<number | null>(null);
  const [answer, setAnswer] = useState("");
  const [answerError, setAnswerError] = useState("");
  const { loggedIn, openAuth } = useAuth();
  const [qSearch, setQSearch] = useState("");
  const [qSort, setQSort] = useState<"new" | "votes" | "unanswered">("new");
  const shownQuestions = props.questions
    .filter((q) => !qSearch.trim() || q.title.toLowerCase().includes(qSearch.trim().toLowerCase()) || q.category.toLowerCase().includes(qSearch.trim().toLowerCase()))
    .sort((a, b) => qSort === "votes" ? b.votes - a.votes
      : qSort === "unanswered" ? a.answerCount - b.answerCount
      : +new Date(b.createdAt) - +new Date(a.createdAt));
  const ask = useMutation({
    mutationFn: () => api.askQuestion({ title: title.trim(), category: cat }),
    onSuccess: () => { setTitle(""); props.flash("প্রশ্ন প্রকাশিত হয়েছে!"); props.invalidate(); },
    onError: () => props.flash("প্রশ্ন করা যায়নি — আরেকটু বিস্তারিত লিখুন"),
  });
  const answers = useQuery({
    queryKey: ["answers", openId],
    queryFn: () => api.getAnswers({ questionId: openId ?? 0 }),
    enabled: openId !== null,
  });
  const addAnswer = useMutation({
    mutationFn: () => api.addAnswer({ questionId: openId ?? 0, body: answer.trim() }),
    onSuccess: () => { setAnswer(""); props.flash("উত্তর যোগ হয়েছে! +১০ পয়েন্ট"); props.invalidate(); },
    onError: () => props.flash("উত্তর দেওয়া যায়নি"),
  });
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 pb-16">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Users className="text-violet-600" aria-hidden /> কমিউনিটি আলোচনা</h1>
      <p className="mt-1 text-[var(--dim)]">প্রশ্ন করুন, উত্তর দিন, পয়েন্ট অর্জন করুন।</p>
      {!loggedIn ? (
        <button type="button" onClick={openAuth}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-3xl bg-violet-700 py-4 font-bold text-white shadow-sm">
          <LogIn size={18} aria-hidden /> প্রশ্ন বা উত্তর দিতে লগইন করুন
        </button>
      ) : (
      <form className="mt-5 rounded-3xl bg-[var(--surface)] p-5 shadow-sm" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (title.trim().length >= 8) ask.mutate(); else props.flash("প্রশ্নটা আরেকটু বিস্তারিত লিখুন");
      }}>
        <label htmlFor="ask-title" className="font-bold">নতুন প্রশ্ন করুন</label>
        <input id="ask-title" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="আপনার প্রশ্নটি লিখুন…"
          className="mt-2 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-2.5 outline-none" />
        <div className="mt-3 flex flex-wrap gap-2">
          <select aria-label="আলোচনার ক্যাটাগরি" value={cat} onChange={(e) => setCat(e.target.value)}
            className="rounded-full border border-[var(--border)] bg-[var(--surface2)] px-3 py-2">
            <option>General Discussion</option><option>Tips & Tricks</option>
            <option>Programming</option><option>Android Tips</option>
          </select>
          <button type="submit" disabled={ask.isPending} className="rounded-full bg-violet-700 px-5 py-2 font-semibold text-white">প্রশ্ন করুন</button>
        </div>
      </form>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <label className="card-shadow flex min-w-[220px] flex-1 items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-0.5">
          <Search size={18} className="shrink-0 text-[var(--dim)]" aria-hidden />
          <input aria-label="আলোচনা খুঁজুন" value={qSearch} onChange={(e) => setQSearch(e.target.value)}
            placeholder="প্রশ্ন খুঁজুন…" className="w-full bg-transparent py-2 outline-none" />
        </label>
        <div className="flex rounded-full bg-[var(--surface)] p-1 shadow-sm" role="group" aria-label="আলোচনা সাজান">
          {([["new", "সর্বশেষ"], ["votes", "জনপ্রিয়"], ["unanswered", "উত্তর বাকি"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={qSort === v} onClick={() => setQSort(v)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${qSort === v ? "bg-violet-700 text-white" : "text-[var(--dim)]"}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {shownQuestions.length === 0 && (
          <p className="card-shadow rounded-3xl bg-[var(--surface)] p-8 text-center text-[var(--dim)]">এই খোঁজে কোনো প্রশ্ন মিলল না — নিজেই প্রশ্নটি করে ফেলুন!</p>
        )}
        {shownQuestions.map((q) => (
          <div key={q.id}>
            <QuestionRow q={q} onProfile={props.onProfile} onVote={props.onVote}
              onOpen={() => setOpenId(openId === q.id ? null : q.id)} />
            {openId === q.id && (
              <div className="ml-4 mt-2 rounded-2xl bg-[var(--surface)] p-4 shadow-sm sm:ml-14">
                <h3 className="font-bold">উত্তরসমূহ</h3>
                <div className="mt-3 space-y-3">
                  {(answers.data?.answers ?? []).map((a) => (
                    <div key={a.id} className="rounded-2xl bg-[var(--surface2)] px-4 py-2.5">
                      <p className="text-sm font-bold">{a.authorName} <span className="ml-1 font-normal text-[var(--dim)]">{timeAgo(a.createdAt)}</span></p>
                      <p className="mt-0.5">{a.body}</p>
                    </div>
                  ))}
                  {answers.data && answers.data.answers.length === 0 && (
                    <p className="text-[var(--dim)]">এখনো উত্তর নেই — প্রথম উত্তরটি দিন!</p>
                  )}
                </div>
                {!loggedIn ? (
                  <button type="button" onClick={openAuth}
                    className="mt-4 w-full rounded-full bg-violet-700 py-2.5 font-bold text-white">
                    উত্তর দিতে লগইন করুন
                  </button>
                ) : (
                <form className="mt-4 flex gap-2" onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  if (!answer.trim()) { setAnswerError("আগে উত্তর লিখুন"); return; } setAnswerError(""); addAnswer.mutate();
                }}>
                  <input aria-label="আপনার উত্তর" value={answer} onChange={(e) => setAnswer(e.target.value)}
                    placeholder="আপনার উত্তর লিখুন…"
                    className="w-full rounded-full border border-[var(--border)] bg-[var(--surface2)] px-4 py-2 outline-none" />
                  <button type="submit" disabled={addAnswer.isPending} className="shrink-0 rounded-full bg-violet-700 px-4 font-semibold text-white">উত্তর দিন</button>
                </form>
                )}
                {answerError && <p role="alert" className="mt-2 font-medium text-rose-600">{answerError}</p>}
              </div>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}

function ProfileView(props: {
  username: string; data: HomeData; onPost: (id: number) => void; onLike: (id: number) => void;
  onFollow: (u: string) => void; onSearch: () => void;
  flash: (m: string) => void; invalidate: () => void;
}) {
  const member = props.data.members.find((m) => m.username === props.username) ?? props.data.members[0];
  const [tab, setTab] = useState<"posts" | "saved">("posts");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [username, setUsername] = useState("");
  const [avatarPick, setAvatarPick] = useState<PickedImage | null>(null);
  const [coverPick, setCoverPick] = useState<PickedImage | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [removeCover, setRemoveCover] = useState(false);
  const { auth } = useAuth();
  const update = useMutation({
    mutationFn: () => api.updateProfile({
      name: name.trim(), bio: bio.trim(), username: username.trim().toLowerCase(),
      ...(avatarPick
        ? { avatar: { dataBase64: avatarPick.dataBase64, mimeType: avatarPick.mimeType } }
        : removeAvatar ? { avatar: null } : {}),
      ...(coverPick
        ? { cover: { dataBase64: coverPick.dataBase64, mimeType: coverPick.mimeType } }
        : removeCover ? { cover: null } : {}),
    }),
    onSuccess: (r) => {
      setEditing(false); setAvatarPick(null); setCoverPick(null);
      setRemoveAvatar(false); setRemoveCover(false);
      props.flash(r.imageWarning || "প্রোফাইল আপডেট হয়েছে");
      props.invalidate();
    },
    onError: (e) => props.flash(e instanceof Error ? e.message : "প্রোফাইল আপডেট করা যায়নি"),
  });
  if (!member) return <p className="px-4 py-16 text-center">সদস্য পাওয়া যায়নি।</p>;
  const isMe = member.isMe;
  // Own profile also shows pending/rejected/hidden posts with their
  // status badge; other people's profiles show approved posts only.
  const myPosts = isMe
    ? props.data.myPosts
    : props.data.posts.filter((p) => p.author.username === member.username);
  const approvedCount = myPosts.filter((p) => p.status === "approved").length;
  const pendingCount = myPosts.filter((p) => p.status === "pending").length;
  const savedPosts = props.data.posts.filter((p) => p.saved);
  const shown = tab === "saved" && isMe ? savedPosts : myPosts;
  const totalLikes = myPosts.filter((p) => p.status === "approved")
    .reduce((s, p) => s + p.likes, 0);
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 pb-16">
      <section className="overflow-hidden rounded-3xl bg-[var(--surface)] shadow-md ring-1 ring-[var(--border)]">
        <div className="relative h-40 overflow-hidden sm:h-52"
          style={member.coverUrl ? undefined
            : { background: `linear-gradient(115deg, ${member.color}, #6d28d9 45%, #2563eb 80%, #06b6d4)` }}>
          {member.coverUrl && (
            <img src={member.coverUrl} alt={`${member.name}-এর কভার ছবি`}
              className="absolute inset-0 h-full w-full object-cover" />
          )}
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
          {isMe && !editing && (
            <button type="button" aria-label="কভার ছবি বদলান"
              onClick={() => { setName(member.name); setBio(member.bio); setUsername(member.username); setEditing(true); }}
              className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/45 px-3.5 py-2 text-sm font-bold text-white backdrop-blur transition hover:bg-black/65 active:scale-95">
              <ImagePlus size={16} aria-hidden /> কভার বদলান
            </button>
          )}
        </div>
        <div className="px-5 pb-6 sm:px-7">
          <div className="-mt-14 flex flex-wrap items-end gap-4">
            <span className="relative rounded-full shadow-xl ring-4 ring-[var(--surface)]">
              <Avatar member={member} size={112} />
              {isMe && !editing && (
                <button type="button" aria-label="প্রোফাইল ছবি বদলান"
                  onClick={() => { setName(member.name); setBio(member.bio); setUsername(member.username); setEditing(true); }}
                  className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full bg-violet-700 text-white shadow-lg ring-[3px] ring-[var(--surface)] transition hover:bg-violet-800 active:scale-90">
                  <ImagePlus size={16} aria-hidden />
                </button>
              )}
            </span>
            {!isMe && <span className="mb-2 ml-auto"><FollowButton member={member} onFollow={props.onFollow} /></span>}
            {isMe && !editing && (
              <button type="button" onClick={() => { setName(member.name); setBio(member.bio); setUsername(member.username); setEditing(true); }}
                className="mb-2 ml-auto rounded-full bg-gradient-to-r from-violet-700 to-blue-600 px-5 py-2.5 font-bold text-white shadow-lg shadow-violet-700/25 transition hover:brightness-110 active:scale-95">প্রোফাইল এডিট করুন</button>
            )}
          </div>
          <h1 className="mt-3 flex flex-wrap items-center gap-2 text-[28px] font-extrabold leading-tight">
            {member.name}
            {member.role === "অ্যাডমিন" && (
              <span className="flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-amber-950">
                <ShieldCheck size={13} aria-hidden /> অ্যাডমিন
              </span>
            )}
          </h1>
          <p className="text-[var(--dim)]">@{member.username} · {member.role} · যোগ দিয়েছেন {new Date(member.joinedAt).toLocaleDateString("bn-BD", { month: "long", year: "numeric" })}
            {isMe && auth.user?.email ? <> · {auth.user.email}</> : null}
            {isMe && demoMode ? <> · 🧪 ডেমো মোড</> : null}
          </p>
          {member.bio && <p className="mt-2">{member.bio}</p>}
          <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
            <span className="rounded-full bg-[var(--surface2)] px-3.5 py-1.5">{bn(member.points)} পয়েন্ট</span>
            <span className="rounded-full bg-[var(--surface2)] px-3.5 py-1.5">{bn(approvedCount)} পোস্ট</span>
            {isMe && pendingCount > 0 && (
              <span className="rounded-full bg-amber-500/15 px-3.5 py-1.5 text-amber-700">⏳ {bn(pendingCount)}টি অনুমোদনের অপেক্ষায়</span>
            )}
            <span className="rounded-full bg-[var(--surface2)] px-3.5 py-1.5">{bn(totalLikes)} লাইক পেয়েছেন</span>
            <span className="rounded-full bg-[var(--surface2)] px-3.5 py-1.5">{bn(member.followers)} ফলোয়ার</span>
            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-3.5 py-1.5 text-amber-700">
              <Award size={15} aria-hidden /> {levelOf(member.points).label}
            </span>
          </div>
          {(() => {
            const lv = levelOf(member.points);
            const pct = lv.next ? Math.min(100, Math.round(((member.points - lv.floor) / (lv.next - lv.floor)) * 100)) : 100;
            return (
              <div className="mt-4">
                <div className="flex justify-between text-[13px] font-medium text-[var(--dim)]">
                  <span>লেভেল অগ্রগতি · {lv.label}</span>
                  <span>{lv.next ? `পরের লেভেলে আর ${bn(lv.next - member.points)} পয়েন্ট` : "সর্বোচ্চ লেভেল অর্জিত"}</span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar"
                  aria-label="লেভেল অগ্রগতি" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-amber-400 transition-all duration-700" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })()}
          {isMe && (
            <button type="button" aria-label="সার্চ করুন" onClick={props.onSearch}
              className="mt-5 flex w-full items-center gap-3 rounded-full border border-[var(--border)] bg-[var(--surface2)] px-4 py-3 text-left transition hover:border-violet-400 active:scale-[.99]">
              <Search size={20} className="shrink-0 text-[var(--accent)]" aria-hidden />
              <span className="min-w-0">
                <span className="block font-semibold leading-tight">সার্চ করুন</span>
                <span className="block truncate text-sm text-[var(--dim)]">পোস্ট, টিপস, ট্রিকস আর গাইড খুঁজুন</span>
              </span>
            </button>
          )}
          {isMe && !demoMode && auth.user && (
            <button type="button"
              onClick={() => void signOut().then(() => { props.flash("লগআউট হয়েছে"); props.invalidate(); })}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-rose-500/10 py-3 font-bold text-rose-600">
              <LogOut size={17} aria-hidden /> লগআউট করুন
            </button>
          )}
          {editing && (
            <form className="rise mt-5 space-y-4 rounded-3xl bg-[var(--surface2)] p-4 sm:p-5" onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (name.trim().length >= 2) update.mutate(); else props.flash("নাম লিখুন");
            }}>
              {/* Cover + profile photo pickers with live preview */}
              <div>
                <p className="text-sm font-bold">কভার ছবি</p>
                <div className="relative mt-1.5 h-32 overflow-hidden rounded-2xl shadow-sm sm:h-40"
                  style={coverPick || (member.coverUrl && !removeCover) ? undefined
                    : { background: `linear-gradient(115deg, ${member.color}, #6d28d9 45%, #2563eb 80%, #06b6d4)` }}>
                  {(coverPick || (member.coverUrl && !removeCover)) && (
                    <img src={coverPick?.previewUrl ?? member.coverUrl!} alt="কভার ছবির প্রিভিউ"
                      className="absolute inset-0 h-full w-full object-cover" />
                  )}
                  <label className="absolute bottom-2.5 right-2.5 flex cursor-pointer items-center gap-1.5 rounded-full bg-black/50 px-3.5 py-2 text-sm font-bold text-white backdrop-blur transition hover:bg-black/70 active:scale-95">
                    <ImagePlus size={15} aria-hidden /> কভার বেছে নিন
                    <input type="file" accept="image/*" aria-label="কভার ছবি বেছে নিন" className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) pickImage(f, 1280, 0.82).then((img) => { setCoverPick(img); setRemoveCover(false); })
                          .catch(() => props.flash("ছবি পড়া যায়নি"));
                        e.target.value = "";
                      }} />
                  </label>
                </div>
                {(member.coverUrl || coverPick) && !removeCover && (
                  <button type="button" onClick={() => { setCoverPick(null); setRemoveCover(true); }}
                    className="mt-1.5 text-sm font-semibold text-rose-600">কভার ছবি সরান</button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <span className="rounded-full shadow-md ring-4 ring-[var(--surface)]">
                  {avatarPick
                    ? <img src={avatarPick.previewUrl} alt="প্রোফাইল ছবির প্রিভিউ" className="h-20 w-20 rounded-full object-cover" />
                    : <Avatar member={removeAvatar ? { ...member, avatarUrl: null } : member} size={80} />}
                </span>
                <div>
                  <p className="text-sm font-bold">প্রোফাইল ছবি</p>
                  <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-violet-700 px-4 py-2 text-sm font-bold text-white shadow-md transition hover:bg-violet-800 active:scale-95">
                    <ImagePlus size={15} aria-hidden /> ছবি বেছে নিন
                    <input type="file" accept="image/*" aria-label="প্রোফাইল ছবি বেছে নিন" className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) pickImage(f, 512, 0.82).then((img) => { setAvatarPick(img); setRemoveAvatar(false); })
                          .catch(() => props.flash("ছবি পড়া যায়নি"));
                        e.target.value = "";
                      }} />
                  </label>
                  {(member.avatarUrl || avatarPick) && !removeAvatar && (
                    <button type="button" onClick={() => { setAvatarPick(null); setRemoveAvatar(true); }}
                      className="ml-2 text-sm font-semibold text-rose-600">ছবি সরান</button>
                  )}
                  <p className="mt-1.5 text-xs text-[var(--dim)]">ছবি নিজে নিজে ছোট করে সেভ হবে, সাইট ধীর হবে না।</p>
                </div>
              </div>
              <div>
                <label htmlFor="profile-name" className="text-sm font-bold">নাম</label>
                <input id="profile-name" value={name} onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none" />
              </div>
              <div>
                <label htmlFor="profile-username" className="text-sm font-bold">ইউজারনেম</label>
                <input id="profile-username" value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none" />
                <p className="mt-1 text-xs text-[var(--dim)]">শুধু ইংরেজি ছোট হাতের অক্ষর, সংখ্যা আর _ — অন্য কেউ নিয়ে থাকলে বদলানো যাবে না।</p>
              </div>
              <div>
                <label htmlFor="profile-bio" className="text-sm font-bold">বায়ো</label>
                <textarea id="profile-bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none" />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={update.isPending}
                  className="flex-1 rounded-full bg-gradient-to-r from-violet-700 to-blue-600 py-3 font-bold text-white shadow-lg shadow-violet-700/25 transition hover:brightness-110 active:scale-[.98] disabled:opacity-60">
                  {update.isPending ? "সেভ হচ্ছে…" : "সেভ করুন"}
                </button>
                <button type="button" onClick={() => { setEditing(false); setAvatarPick(null); setCoverPick(null); setRemoveAvatar(false); setRemoveCover(false); }}
                  className="rounded-full bg-[var(--surface)] px-5 py-3 font-bold text-[var(--dim)] active:scale-[.98]">বাতিল</button>
              </div>
            </form>
          )}
        </div>
      </section>
      <div className="mt-6 flex gap-2">
        <Chip label={`${member.name.split(" ")[0]}-এর পোস্ট`} active={tab === "posts"} onClick={() => setTab("posts")} />
        {isMe && <Chip label="সেভ করা পোস্ট" active={tab === "saved"} onClick={() => setTab("saved")} />}
      </div>
      {shown.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-[var(--surface)] p-8 text-center text-[var(--dim)] shadow-sm">
          {tab === "saved" ? "এখনো কোনো পোস্ট সেভ করেননি। পোস্ট খুলে “সেভ করুন” চাপুন।" : "এখনো কোনো পোস্ট নেই।"}
        </p>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {shown.map((p) => (
            <PostCard key={p.id} post={p} onPost={props.onPost} onProfile={() => {}} onLike={props.onLike} />
          ))}
        </div>
      )}
    </main>
  );
}

function AdminView({ data, onPost, onProfile, flash, invalidate }: {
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
    <article key={post.id} className={`card-shadow rise flex gap-3 overflow-hidden rounded-3xl bg-[var(--surface)] p-3 ring-1 sm:gap-4 sm:p-4 ${post.status === "pending" ? "ring-amber-400/60" : "ring-[var(--border)]"}`}>
      <button type="button" aria-label={post.title} onClick={() => onPost(post.id)}
        className="relative w-24 shrink-0 overflow-hidden rounded-2xl sm:w-40">
        <img src={post.imageUrl ?? catImage(post.category)} alt={`${post.category} — ${post.thumbText}`}
          className="h-full min-h-[96px] w-full object-cover" loading="lazy" />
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

  const statCard = (label: string, value: number, Icon: LucideIcon, grad: string) => (
    <div className="group relative overflow-hidden rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)] transition hover:-translate-y-0.5 hover:shadow-md">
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
      <Sparkles size={26} className="mx-auto mb-2 text-violet-400" aria-hidden />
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
        <span aria-hidden className="absolute -right-10 -top-14 h-44 w-44 rounded-[36px] bg-white/10 ring-1 ring-white/20" />
        <span aria-hidden className="absolute -bottom-16 right-24 h-32 w-32 rounded-full bg-blue-400/20" />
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
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/85">
              স্বাগতম{auth.profile ? `, ${auth.profile.name.split(" ")[0]}` : ""}! পুরো সাইট এখান থেকেই control করুন।
              {demoMode ? " ডেটা শুধু এই ব্রাউজারেই থাকবে।" : ""}
            </p>
          </div>
          {ad && (
            <div className="grid shrink-0 grid-cols-3 gap-2 md:flex">
              <span className="rounded-2xl bg-white/15 px-2 py-2.5 text-center ring-1 ring-white/25 md:px-4">
                <span className="block text-lg font-extrabold leading-none">{bn(ad.counts.members)}</span>
                <span className="mt-1 block whitespace-nowrap text-[11px] font-medium text-white/80">সদস্য</span>
              </span>
              <span className="rounded-2xl bg-white/15 px-2 py-2.5 text-center ring-1 ring-white/25 md:px-4">
                <span className="block text-lg font-extrabold leading-none">{bn(ad.counts.postsApproved)}</span>
                <span className="mt-1 block whitespace-nowrap text-[11px] font-medium text-white/80">live পোস্ট</span>
              </span>
              <span className={`rounded-2xl px-2 py-2.5 text-center ring-1 md:px-4 ${ad.counts.postsPending > 0 ? "bg-rose-600 ring-rose-300/50" : "bg-white/15 ring-white/25"}`}>
                <span className="block text-lg font-extrabold leading-none">{bn(ad.counts.postsPending)}</span>
                <span className="mt-1 block whitespace-nowrap text-[11px] font-medium text-white/85">অপেক্ষায়</span>
              </span>
            </div>
          )}
        </div>
      </section>

      <nav aria-label="অ্যাডমিন মেনু"
        className="no-scrollbar sticky top-[68px] z-30 mt-4 flex gap-1.5 overflow-x-auto rounded-[22px] bg-[var(--surface)] p-1.5 shadow-md ring-1 ring-[var(--border)] sm:top-[76px]">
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
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {statCard("মোট সদস্য", ad.counts.members, Users, "from-violet-600 to-blue-500")}
          {statCard("live পোস্ট", ad.counts.postsApproved, CheckCheck, "from-emerald-500 to-teal-500")}
          {statCard("অনুমোদনের অপেক্ষায়", ad.counts.postsPending, Clock, "from-amber-500 to-orange-500")}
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
              className="flex w-full items-center gap-3 rounded-3xl bg-[var(--surface)] p-3 text-left shadow-sm ring-1 ring-[var(--border)] transition hover:shadow-md">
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
          <input value={postSearch} onChange={(e) => setPostSearch(e.target.value)}
            placeholder="পোস্ট বা লেখক খুঁজুন…" aria-label="পোস্ট খুঁজুন"
            className="min-w-[180px] flex-1 rounded-full bg-[var(--surface)] px-4 py-2 shadow-sm outline-none ring-violet-500 focus:ring-2" />
        </div>
        <div className="mt-4 space-y-3">
          {filteredPosts.length === 0 ? empty("এই filter-এ কোনো পোস্ট নেই।")
            : filteredPosts.map(postRow)}
        </div>
      </>)}

      {ad && tab === "members" && (<>
        <input value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)}
          placeholder="সদস্যের নাম বা username খুঁজুন…" aria-label="সদস্য খুঁজুন"
          className="mt-6 w-full rounded-full bg-[var(--surface)] px-4 py-2.5 shadow-sm outline-none ring-violet-500 focus:ring-2" />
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

function CreatePost({ categories, onDone }: {
  categories: string[]; onDone: (id: number, status: Post["status"]) => void;
}) {
  const { auth } = useAuth();
  const isAdmin = Boolean(auth.profile?.isAdmin);
  const myName = auth.profile?.name ?? "Dalim Chandra Nama";
  const draft = (() => {
    try { return JSON.parse(localStorage.getItem("dalimbd-draft") ?? "{}") as Record<string, string>; }
    catch { return {} as Record<string, string>; }
  })();
  const [title, setTitle] = useState(draft.title ?? "");
  const [category, setCategory] = useState(draft.category && categories.includes(draft.category) ? draft.category : categories[0] ?? "Technology Updates");
  const [body, setBody] = useState(draft.body ?? "");
  const [thumbText, setThumbText] = useState(draft.thumbText ?? "");
  const [draftSaved, setDraftSaved] = useState(Boolean(draft.title || draft.body));
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (title.trim() || body.trim()) {
        localStorage.setItem("dalimbd-draft", JSON.stringify({ title, category, body, thumbText }));
        setDraftSaved(true);
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [title, category, body, thumbText]);
  const [gradient, setGradient] = useState("violet");
  const [image, setImage] = useState<PickedImage | null>(null);
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: () => api.createPost({
      title: title.trim(), category, body: body.trim(), thumbText: thumbText.trim(), gradient,
      ...(image ? { image: { dataBase64: image.dataBase64, mimeType: image.mimeType } } : {}),
    }),
    onSuccess: (r) => { localStorage.removeItem("dalimbd-draft"); onDone(r.id, r.status); },
    onError: () => setError("পোস্ট প্রকাশ করা যায়নি — শিরোনাম ও লেখা আবার দেখুন।"),
  });
  const preview: Post = {
    id: 0, category, title: title || "আপনার পোস্টের শিরোনাম", excerpt: body.slice(0, 100),
    body, thumbText: thumbText || title.slice(0, 32) || "থাম্বনেইল লেখা", gradient,
    imageUrl: image?.previewUrl ?? null,
    views: 0, likes: 0, liked: false, saved: false, featured: false, isMine: true, commentCount: 0,
    status: isAdmin ? "approved" : "pending",
    createdAt: new Date().toISOString(),
    author: auth.profile
      ? { ...auth.profile, banned: Boolean(auth.profile.banned), userId: auth.profile.userId ?? null, avatarUrl: auth.profile.avatarUrl ?? null, coverUrl: auth.profile.coverUrl ?? null, postCount: 0, followers: 0, following: false }
      : { id: 0, userId: null, isMe: true, isAdmin: true, name: myName, username: "dalim", role: "অ্যাডমিন", bio: "", color: "#6d28d9", points: 0, banned: false, avatarUrl: null, coverUrl: null, joinedAt: new Date().toISOString(), postCount: 0, followers: 0, following: false },
  };
  return (
    <main className="mx-auto max-w-3xl px-4 py-6 pb-16">
      <h1 className="text-2xl font-bold">নতুন পোস্ট করুন</h1>
      <p className="mt-1 text-[var(--dim)]">
        {isAdmin
          ? <>আপনি অ্যাডমিন — আপনার পোস্ট {myName} নামে সরাসরি প্রকাশিত হবে, পাবেন +২০ পয়েন্ট।</>
          : <>আপনার পোস্ট {myName} নামে অ্যাডমিনের অনুমোদনের জন্য যাবে — অনুমোদন হলে সবার জন্য প্রকাশিত হবে আর +২০ পয়েন্ট পাবেন। ততক্ষণ পোস্টটি শুধু আপনি আর অ্যাডমিন দেখতে পাবেন।</>}
        {demoMode ? " (🧪 ডেমো মোড — শুধু এই ব্রাউজারে)" : ""}
      </p>
      {draftSaved && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-medium text-emerald-600">
          <CheckCheck size={16} aria-hidden /> ড্রাফট এই ডিভাইসে অটো-সেভ হচ্ছে — পেজ বন্ধ করলেও লেখা থাকবে।
          <button type="button" onClick={() => {
            localStorage.removeItem("dalimbd-draft");
            setTitle(""); setBody(""); setThumbText(""); setDraftSaved(false);
          }} className="font-bold text-rose-600">ড্রাফট মুছুন</button>
        </p>
      )}
      <form className="mt-5 space-y-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm sm:p-7" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (title.trim().length < 5) { setError("শিরোনাম আরেকটু বড় করুন।"); return; }
        if (body.trim().length < 20) { setError("পোস্টে অন্তত কিছু লাইন লিখুন।"); return; }
        setError(""); create.mutate();
      }}>
        <div>
          <label htmlFor="post-title" className="font-bold">শিরোনাম</label>
          <input id="post-title" value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder="যেমন: মোবাইলে ভিডিও এডিট করার সহজ উপায়"
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-2.5 outline-none" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="post-category" className="font-bold">ক্যাটাগরি</label>
            <select id="post-category" value={category} onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5">
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="post-thumb" className="font-bold">থাম্বনেইলের লেখা</label>
            <input id="post-thumb" value={thumbText} onChange={(e) => setThumbText(e.target.value)}
              placeholder="বড় করে যা দেখাবে"
              className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-2.5 outline-none" />
          </div>
        </div>
        <div>
          <span className="font-bold">থাম্বনেইলের ছবি</span>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 rounded-full bg-violet-700 px-4 py-2.5 font-semibold text-white">
              <ImagePlus size={18} aria-hidden /> {image ? "ছবি বদলান" : "ছবি আপলোড করুন"}
              <input type="file" accept="image/*" aria-label="থাম্বনেইলের ছবি বেছে নিন" className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) pickImage(f).then(setImage).catch(() => setError("ছবি পড়া যায়নি — অন্য ছবি দিন।"));
                  e.target.value = "";
                }} />
            </label>
            {image && (
              <button type="button" onClick={() => setImage(null)} className="rounded-full bg-[var(--surface2)] px-4 py-2.5 font-semibold">ছবি সরান</button>
            )}
            <span className="text-sm text-[var(--dim)]">ছবি না দিলে ক্যাটাগরির ছবি দেখাবে।</span>
          </div>
        </div>
        <div>
          <span className="font-bold">থাম্বনেইলের রং</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.keys(GRADIENTS).map((g) => (
              <button key={g} type="button" aria-label={`${g} রং`} aria-pressed={gradient === g} onClick={() => setGradient(g)}
                className={`h-10 w-10 rounded-full ${gradient === g ? "ring-2 ring-violet-600 ring-offset-2" : ""}`}
                style={{ background: grad(g) }} />
            ))}
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl"><Thumb post={preview} /></div>
        <div>
          <label htmlFor="post-body" className="font-bold">পোস্টের লেখা</label>
          <textarea id="post-body" value={body} onChange={(e) => setBody(e.target.value)} rows={9}
            placeholder={"আসসালামু আলাইকুম সবাইকে…\n\nআপনার টিপস বা গাইডটি ধাপে ধাপে লিখুন।"}
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-3 outline-none" />
          <p className="mt-1.5 flex flex-wrap justify-between text-[13px] text-[var(--dim)]">
            <span className="flex items-center gap-1"><Sparkles size={14} aria-hidden /> ধাপে ধাপে লিখুন, প্যারা ভাগ করতে ফাঁকা লাইন দিন।</span>
            <span>{bn(body.trim() ? body.trim().split(/\s+/).length : 0)} শব্দ · আনুমানিক {bn(readMins(body))} মিনিট পড়া</span>
          </p>
        </div>
        {error && <p role="alert" className="font-medium text-rose-600">{error}</p>}
        <button type="submit" disabled={create.isPending}
          className="w-full rounded-full bg-violet-700 py-3 text-lg font-bold text-white disabled:opacity-60">
          {create.isPending ? "পাঠানো হচ্ছে…" : isAdmin ? "পোস্ট প্রকাশ করুন" : "অনুমোদনের জন্য পোস্ট পাঠান"}
        </button>
      </form>
    </main>
  );
}
