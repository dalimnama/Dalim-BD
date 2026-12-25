// Shared types, auth context and small building blocks used by both the
// main app and the lazily-loaded admin panel (AdminView.tsx). Keeping
// these here lets the admin code split into its own chunk without a
// circular import back into App.tsx.
import { createContext, useContext } from "react";
import { api, demoMode, type ApiResponse, type AuthState } from "./api";
import { useCategoryImages } from "./categoryImages";

export type HomeData = ApiResponse<typeof api, "getHome">;
export type Post = HomeData["posts"][number];
export type Member = HomeData["members"][number];
export type Question = HomeData["questions"][number];
export type Story = HomeData["stories"][number];
// Login state shared with every view. Browsing is public; actions that
// write (post/comment/like/story/question/answer/vote/follow/save) call
// requireAuth() first — in demo mode it always passes (labelled in UI).
export type AuthCtxValue = {
  auth: AuthState;
  loggedIn: boolean;
  requireAuth: () => boolean;
  openAuth: () => void;
};
export const AuthCtx = createContext<AuthCtxValue>({
  auth: { mode: demoMode ? "demo" : "supabase", loading: false, user: null, profile: null },
  loggedIn: false, requireAuth: () => true, openAuth: () => {},
});
export const useAuth = () => useContext(AuthCtx);

export const GRADIENTS: Record<string, string> = {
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
export const grad = (g: string) => GRADIENTS[g] ?? GRADIENTS.violet;

// Category photo, loaded lazily after first paint (categoryImages.ts).
// Until the chunk arrives a gradient placeholder holds the same box, so
// layout never jumps and browsing stays fast.
export function CatImage({ category, alt = "", className = "" }: {
  category: string; alt?: string; className?: string;
}) {
  const images = useCategoryImages();
  const src = images?.[category] ?? images?.["Technology Updates"];
  if (!src) {
    return <span aria-hidden className={`block ${className}`}
      style={{ background: "linear-gradient(135deg,#6d28d9,#2563eb)" }} />;
  }
  return <img src={src} alt={alt} className={className}
    loading="lazy" decoding="async" draggable={false} />;
}
// Post thumbnail: the post's own photo when it has one, otherwise the
// lazy category photo.
export function PostThumbImg({ post, alt = "", className = "" }: {
  post: Post; alt?: string; className?: string;
}) {
  if (post.imageUrl) {
    return <img src={post.imageUrl} alt={alt} className={className}
      loading="lazy" decoding="async" draggable={false} />;
  }
  return <CatImage category={post.category} alt={alt} className={className} />;
}

export const bn = (n: number) => n.toLocaleString("bn-BD");
export function timeAgo(iso: string): string {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 3600) return `${bn(Math.max(1, Math.floor(s / 60)))} মিনিট আগে`;
  if (s < 86400) return `${bn(Math.floor(s / 3600))} ঘণ্টা আগে`;
  if (s < 86400 * 30) return `${bn(Math.floor(s / 86400))} দিন আগে`;
  return new Date(iso).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" });
}
export const initial = (name: string) => name.trim().charAt(0) || "D";
export const readMins = (body: string) => Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 160));
export function levelOf(points: number) {
  if (points >= 1000) return { label: "লেজেন্ড", next: null as number | null, floor: 1000 };
  if (points >= 700) return { label: "এক্সপার্ট", next: 1000, floor: 700 };
  if (points >= 400) return { label: "অভিজ্ঞ", next: 700, floor: 400 };
  if (points >= 150) return { label: "সক্রিয় সদস্য", next: 400, floor: 150 };
  return { label: "নতুন সদস্য", next: 150, floor: 0 };
}

export function Avatar({ member, size = 28 }: {
  member: { name: string; color: string; avatarUrl?: string | null }; size?: number;
}) {
  if (member.avatarUrl) {
    return (
      <img src={member.avatarUrl} alt="" aria-hidden draggable={false} decoding="async"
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

export function StatusBadge({ status, showLive = false }: { status: Post["status"]; showLive?: boolean }) {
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

