import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Action, Text, WorldState } from '../core/types';
import { BackendError, type AuthUser, type GameBackend } from './GameBackend';

/** Parses "DI:code" errors raised by the SQL game functions. */
function toBackendError(e: unknown): BackendError {
  const err = e as { message?: string; details?: string; code?: string; status?: number };
  const msg = err?.message ?? String(e);
  if (msg.startsWith('DI:')) {
    let params = {};
    try { params = err.details ? JSON.parse(err.details) : {}; } catch { /* ignore */ }
    return new BackendError(msg.slice(3), params);
  }
  if (/fetch|network|Failed to fetch|NetworkError|timeout/i.test(msg) || err?.status === 0 || (err?.status ?? 0) >= 500) return new BackendError('network', {}, true);
  if (/JWT|not_authenticated|permission/i.test(msg)) return new BackendError('not_authenticated');
  return new BackendError('server', { detail: msg });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class SupabaseBackend implements GameBackend {
  readonly kind = 'supabase' as const;
  private sb: SupabaseClient;
  private clockOffset = 0;

  constructor(url: string, anonKey: string) {
    this.sb = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }
  serverNow() { return new Date(Date.now() + this.clockOffset); }

  async currentUser(): Promise<AuthUser | null> {
    const { data } = await this.sb.auth.getSession();
    const u = data.session?.user; return u ? { id: u.id, email: u.email ?? null } : null;
  }
  async signUp(email: string, password: string, username: string) {
    const { data, error } = await this.sb.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: location.origin + location.pathname } });
    if (error) throw new BackendError('auth', { detail: error.message });
    return { needsConfirm: !data.session };
  }
  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new BackendError('auth', { detail: error.message });
  }
  async signOut() { await this.sb.auth.signOut(); }
  async resetPassword(email: string) {
    const { error } = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + '#reset' });
    if (error) throw new BackendError('auth', { detail: error.message });
  }
  async updatePassword(password: string) {
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw new BackendError('auth', { detail: error.message });
  }
  onAuthChange(cb: (u: AuthUser | null) => void) {
    const { data } = this.sb.auth.onAuthStateChange((_ev, s) => cb(s?.user ? { id: s.user.id, email: s.user.email ?? null } : null));
    return () => data.subscription.unsubscribe();
  }

  private track(s: WorldState & { serverNow?: string }) {
    if (s.serverNow) this.clockOffset = Date.parse(s.serverNow) - Date.now();
    return s as WorldState;
  }

  /** Calls an RPC with retries for temporary network failures. Retries are safe: game_act is idempotent per clientActionId. */
  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    let last: BackendError | null = null;
    for (let i = 0; i < 4; i++) {
      try {
        const { data, error } = await this.sb.rpc(fn, args);
        if (error) throw error;
        return data as T;
      } catch (e) {
        last = e instanceof BackendError ? e : toBackendError(e);
        if (!last.retryable) throw last;
        await sleep(500 * 2 ** i);
      }
    }
    throw last ?? new BackendError('network', {}, true);
  }

  async load() { return this.track(await this.rpc<WorldState>('game_load', {})); }
  async sync() { return this.track(await this.rpc<WorldState>('game_sync', {})); }
  async act(action: Action, clientActionId: string) {
    const r = await this.rpc<{ state: WorldState; message: Text | null }>('game_act', { p_action: action, p_client_action_id: clientActionId });
    return { state: this.track(r.state), message: r.message ?? undefined };
  }
}
