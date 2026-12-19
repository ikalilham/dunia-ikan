import { create } from 'zustand';
import type { Action, Lang, Settings, Text, WorldState } from '../core/types';
import type { AuthUser, GameBackend, SyncStatus } from '../backend/GameBackend';
import { BackendError } from '../backend/GameBackend';
import { getLocal, getOnline } from '../backend';
import { simulateWorld } from '../core/rules';
import { errText, tx } from '../i18n';
import { sfx } from '../audio/sound';

export type Screen = 'home' | 'aquarium' | 'pond' | 'collection' | 'shop' | 'challenges' | 'inventory' | 'profile' | 'settings';
export interface Toast { id: number; text: string; kind: 'ok' | 'err' | 'info' }
/** Visual-only events for the 3D layer (e.g. drop food particles). */
export interface FxEvent { id: number; type: 'feed' | 'clean' | 'water' | 'buy'; facilityId: string; itemId?: string }

const DEFAULT_SETTINGS: Settings = { quality: 'medium', sound: 0.7, music: 0.4, cameraSpeed: 1, invertZoom: false, lang: 'id' };
const loadLocalSettings = (): Settings => { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('dunia-ikan-settings') || '{}') }; } catch { return DEFAULT_SETTINGS; } };

interface GameStore {
  backend: GameBackend | null;
  user: AuthUser | null;
  phase: 'boot' | 'auth' | 'loading' | 'ready' | 'error';
  state: WorldState | null;       // last authoritative state
  view: WorldState | null;        // state + client-side prediction for display
  status: SyncStatus;
  busy: boolean;
  screen: Screen;
  facilityId: Record<'aquarium' | 'pond', string | null>;
  selectedFish: string | null;
  toasts: Toast[];
  fx: FxEvent[];
  settings: Settings;
  loadError: string | null;
  camReset: number;
  // actions
  useBackend(b: GameBackend): Promise<void>;
  enterGame(): Promise<void>;
  act(a: Action): Promise<boolean>;
  sync(): Promise<void>;
  tickPrediction(): void;
  go(s: Screen): void;
  setFacility(kind: 'aquarium' | 'pond', id: string): void;
  selectFish(id: string | null): void;
  resetCamera(): void;
  toast(text: string, kind?: Toast['kind']): void;
  dropToast(id: number): void;
  setSettings(s: Partial<Settings>): void;
  logout(): Promise<void>;
  lang(): Lang;
  text(t: Text | undefined): string;
}

let toastId = 1, fxId = 1;
const newActionId = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

export const useGame = create<GameStore>((set, get) => ({
  backend: null, user: null, phase: 'boot', state: null, view: null, status: 'idle', busy: false, screen: 'home',
  facilityId: { aquarium: null, pond: null }, selectedFish: null, toasts: [], fx: [], settings: loadLocalSettings(), loadError: null, camReset: 0,

  lang: () => get().settings.lang,
  text: (t) => tx(get().settings.lang, t),

  async useBackend(b) {
    set({ backend: b });
    const u = await b.currentUser();
    set({ user: u });
    if (u) await get().enterGame(); else set({ phase: 'auth' });
  },

  async enterGame() {
    const b = get().backend; if (!b) return;
    set({ phase: 'loading', loadError: null });
    try {
      const s = await b.load();
      const aq = s.facilities.find((f) => f.kind === 'aquarium')?.id ?? null;
      const pd = s.facilities.find((f) => f.kind === 'pond')?.id ?? null;
      const settings = { ...DEFAULT_SETTINGS, ...(s.settings ?? {}) };
      set({ state: s, view: s, phase: 'ready', status: b.kind === 'local' ? 'local' : 'saved', facilityId: { aquarium: aq, pond: pd }, settings });
      localStorage.setItem('dunia-ikan-settings', JSON.stringify(settings));
    } catch (e) {
      const be = e instanceof BackendError ? e : new BackendError('server', { detail: String(e) });
      set({ phase: 'error', loadError: errText(get().lang(), be.code, be.params) });
    }
  },

  async act(a) {
    const b = get().backend; if (!b || get().busy && a.type !== 'saveSettings') return false;
    const id = newActionId();
    set({ busy: true, status: b.kind === 'local' ? 'local' : 'saving' });
    try {
      const before = new Set(get().state?.facilities.map((f) => f.id) ?? []);
      const r = await b.act(a, id);
      set({ state: r.state, view: r.state, status: b.kind === 'local' ? 'local' : 'saved' });
      if (a.type === 'buyFacility') {
        // jump straight into the new aquarium / pond
        const nf = r.state.facilities.find((f) => f.kind === a.kind && !before.has(f.id));
        if (nf) set({ facilityId: { ...get().facilityId, [a.kind]: nf.id }, screen: a.kind, selectedFish: null });
      }
      if (r.message) get().toast(tx(get().lang(), r.message), 'ok');
      // visual feedback
      if (a.type === 'feed' || a.type === 'clean' || a.type === 'waterChange') {
        set({ fx: [...get().fx.slice(-10), { id: fxId++, type: a.type === 'feed' ? 'feed' : a.type === 'clean' ? 'clean' : 'water', facilityId: a.facilityId, itemId: a.type === 'feed' ? a.itemId : undefined }] });
      }
      if (['buyFish', 'buyItem', 'upgradeFacility', 'buyFacility'].includes(a.type)) sfx('buy');
      else if (a.type === 'claimChallenge') sfx('achievement');
      else if (a.type === 'feed') sfx('feed');
      else sfx('click');
      return true;
    } catch (e) {
      const be = e instanceof BackendError ? e : new BackendError('server', { detail: String(e) });
      set({ status: be.code === 'network' ? 'offline' : b.kind === 'local' ? 'local' : 'error' });
      get().toast(errText(get().lang(), be.code, be.params), 'err');
      sfx('error');
      if (be.code === 'not_authenticated') { set({ phase: 'auth', user: null }); }
      return false;
    } finally { set({ busy: false }); }
  },

  async sync() {
    const b = get().backend; if (!b || get().phase !== 'ready' || get().busy) return;
    try {
      const s = await b.sync();
      set({ state: s, view: s, status: b.kind === 'local' ? 'local' : 'saved' });
    } catch (e) {
      const be = e instanceof BackendError ? e : new BackendError('server');
      set({ status: be.code === 'network' ? 'offline' : 'error' });
    }
  },

  /** Client-side prediction so bars move smoothly between server syncs. Never sent to the server. */
  tickPrediction() {
    const { state, backend } = get(); if (!state || !backend) return;
    const v = structuredClone(state);
    simulateWorld(v, backend.serverNow(), () => 1);
    set({ view: v });
  },

  go(s) { set({ screen: s, selectedFish: null }); sfx('click'); },
  setFacility(kind, id) { set({ facilityId: { ...get().facilityId, [kind]: id }, selectedFish: null }); },
  resetCamera() { set({ camReset: get().camReset + 1, selectedFish: null }); },
  selectFish(id) { set({ selectedFish: id }); if (id) sfx('select'); },
  toast(text, kind = 'info') {
    const id = toastId++; set({ toasts: [...get().toasts.slice(-3), { id, text, kind }] });
    setTimeout(() => get().dropToast(id), 3800);
  },
  dropToast(id) { set({ toasts: get().toasts.filter((t) => t.id !== id) }); },
  setSettings(p) {
    const settings = { ...get().settings, ...p };
    set({ settings }); localStorage.setItem('dunia-ikan-settings', JSON.stringify(settings));
  },
  async logout() {
    await get().backend?.signOut();
    set({ user: null, state: null, view: null, phase: 'auth', screen: 'home' });
  }
}));

export const pickBackend = (kind: 'online' | 'local') => (kind === 'online' ? getOnline() : getLocal());
