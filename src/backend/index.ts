import type { GameBackend } from './GameBackend';
import { LocalBackend } from './LocalBackend';
import { SupabaseBackend } from './SupabaseBackend';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const onlineConfigured = !!(url && key && !url.includes('YOUR-PROJECT'));
export const localAllowed = (import.meta.env.VITE_ALLOW_LOCAL_MODE ?? 'true') !== 'false';

let online: GameBackend | null = null;
let local: LocalBackend | null = null;
export const getOnline = () => (onlineConfigured ? (online ??= new SupabaseBackend(url!, key!)) : null);
export const getLocal = () => (local ??= new LocalBackend());
