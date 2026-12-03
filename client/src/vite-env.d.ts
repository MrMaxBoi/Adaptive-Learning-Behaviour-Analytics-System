/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CLERK_PUBLISHABLE_KEY: string;
  readonly VITE_API_BASE: string;
  /** "true" shows the static baseline button on the Practice page (research only). */
  readonly VITE_SHOW_BASELINE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
