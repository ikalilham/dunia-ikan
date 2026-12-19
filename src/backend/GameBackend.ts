import type { Action, Text, WorldState } from '../core/types';

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'error' | 'local';

export interface AuthUser { id: string; email: string | null }

/** Everything the UI needs from a backend. Two implementations: SupabaseBackend (online) and LocalBackend (Mode Lokal). */
export interface GameBackend {
  readonly kind: 'supabase' | 'local';
  // auth
  currentUser(): Promise<AuthUser | null>;
  signUp(email: string, password: string, username: string): Promise<{ needsConfirm: boolean }>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  onAuthChange(cb: (u: AuthUser | null) => void): () => void;
  // game
  load(): Promise<WorldState>;            // runs server-side offline simulation first
  act(action: Action, clientActionId: string): Promise<{ state: WorldState; message?: Text }>;
  sync(): Promise<WorldState>;            // periodic: re-simulate on the server and return the latest state
  serverNow(): Date;                      // trusted clock (server offset applied)
}

export class BackendError extends Error {
  constructor(public code: string, public params: Record<string, string | number> = {}, public retryable = false) { super(code); }
}
