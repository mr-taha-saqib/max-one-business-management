export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || 'PLN';

/** Without Supabase credentials the app runs on demo data kept in this browser. */
export const IS_DEMO = !(SUPABASE_URL && SUPABASE_KEY);

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
