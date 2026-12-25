/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Set these in Vercel → Project → Settings → Environment Variables.
  // When either is missing, the site falls back to localStorage mode.
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
