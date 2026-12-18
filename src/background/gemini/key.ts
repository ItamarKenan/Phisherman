// The only file that reads the project key. It comes from .env.local at build time
// and ends up in the service worker only. Import it from client.ts and nowhere else.

export const API_KEY: string = import.meta.env.VITE_GEMINI_API_KEY ?? '';
export const MODEL: string = import.meta.env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite';
export const FALLBACK_MODEL = 'gemini-3.1-flash-lite';
