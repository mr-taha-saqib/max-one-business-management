export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
/** Folder the app is served from; empty when it has its own domain. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || 'PLN';

/** Without Supabase credentials the app runs on demo data kept in this browser. */
export const IS_DEMO = !(SUPABASE_URL && SUPABASE_KEY);

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
