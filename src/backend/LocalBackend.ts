import type { Action, WorldState } from '../core/types';
import { applyAction, GameError, migrateState, simulateWorld, starterState } from '../core/rules';
import { BackendError, type AuthUser, type GameBackend } from './GameBackend';

const KEY = 'dunia-ikan-local-v1';

/**
 * Mode Lokal: the whole game runs in this browser and is saved to localStorage.
 * It is clearly labelled in the UI as NOT cloud-saved. Useful for trying the game,
 * for development, and inside sandboxes that cannot reach Supabase.
 */
export class LocalBackend implements GameBackend {
  readonly kind = 'local' as const;
  private user: AuthUser | null = null;
  private state: WorldState | null = null;
  private listeners = new Set<(u: AuthUser | null) => void>();

  constructor(private storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null) {
    try { if (this.storage?.getItem(KEY + ':user')) this.user = JSON.parse(this.storage.getItem(KEY + ':user')!); } catch { /* ignore */ }
  }
  serverNow() { return new Date(); }
  async currentUser() { return this.user; }
  async signUp(_e: string, _p: string, username: string) { await this.startLocal(username); return { needsConfirm: false }; }
  async signIn() { await this.startLocal('Pemain'); }
  async startLocal(username: string) {
    this.user = { id: 'local', email: null };
    this.storage?.setItem(KEY + ':user', JSON.stringify(this.user));
    if (!this.read()) this.write(starterState('local', username || 'Pemain', new Date()));
    this.listeners.forEach((l) => l(this.user));
  }
  async signOut() { this.user = null; this.storage?.removeItem(KEY + ':user'); this.listeners.forEach((l) => l(null)); }
  async resetPassword() { throw new BackendError('local_no_account'); }
  async updatePassword() { throw new BackendError('local_no_account'); }
  onAuthChange(cb: (u: AuthUser | null) => void) { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; }

  private read(): WorldState | null {
    if (this.state) return this.state;
    try { const raw = this.storage?.getItem(KEY); this.state = raw ? migrateState(JSON.parse(raw)) : null; } catch { this.state = null; }
    return this.state;
  }
  private write(s: WorldState) { this.state = s; try { this.storage?.setItem(KEY, JSON.stringify(s)); } catch { /* quota */ } }

  async load() {
    const s = this.read(); if (!s) throw new BackendError('no_save');
    const copy = structuredClone(s); simulateWorld(copy, new Date()); this.write(copy); return copy;
  }
  async sync() { return this.load(); }
  async act(a: Action) {
    const s = this.read(); if (!s) throw new BackendError('no_save');
    try { const r = applyAction(s, a, new Date()); this.write(r.state); return r; }
    catch (e) { if (e instanceof GameError) throw new BackendError(e.code, e.params); throw e; }
  }
  reset() { this.storage?.removeItem(KEY); this.state = null; }
}
