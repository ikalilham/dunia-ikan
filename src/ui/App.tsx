import { Suspense, lazy, useEffect, useState } from 'react';
import { useGame, type Screen } from '../state/gameStore';
import { getLocal, getOnline, localAllowed, onlineConfigured } from '../backend';
import { levelProgress } from '../core/progression';
import { setAmbientScene, setVolumes, startAmbience } from '../audio/sound';
import { AuthScreen, ResetPasswordForm } from './AuthScreen';
import { Coin, Modal, useT } from './components/common';
import { HomeScreen } from './screens/Home';
import { CollectionScreen } from './screens/Collection';
import { ShopScreen } from './screens/Shop';
import { ChallengesScreen } from './screens/Challenges';
import { InventoryScreen } from './screens/Inventory';
import { ProfileScreen } from './screens/Profile';
import { SettingsScreen } from './screens/Settings';
import type { Key } from '../i18n';

// The 3D screen pulls in Three.js; load it lazily so the login screen appears fast.
const FacilityScreen = lazy(() => import('./screens/Facility').then((m) => ({ default: m.FacilityScreen })));

const NAV: { s: Screen; k: Key; icon: string }[] = [
  { s: 'home', k: 'nav_home', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { s: 'aquarium', k: 'nav_aquarium', icon: 'M3 6h18v13H3zM3 9h18M7 15c2-2 4-2 6 0l2-2v4l-2-2c-2 2-4 2-6 0z' },
  { s: 'pond', k: 'nav_pond', icon: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7zM8 12c1.5-1.5 3-1.5 4.5 0l1.5-1.5v3L12.5 12c-1.5 1.5-3 1.5-4.5 0z' },
  { s: 'collection', k: 'nav_collection', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
  { s: 'shop', k: 'nav_shop', icon: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2' },
  { s: 'challenges', k: 'nav_challenges', icon: 'M8 4h8v5a4 4 0 0 1-8 0zM5 5h3v3a3 3 0 0 1-3-3zM19 5h-3v3a3 3 0 0 0 3-3zM12 13v4M8 20h8' },
  { s: 'inventory', k: 'nav_inventory', icon: 'M4 7h16v13H4zM9 7V4h6v3M4 12h16' },
  { s: 'profile', k: 'nav_profile', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6' },
  { s: 'settings', k: 'nav_settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 8.5 4 8l-1 3 2 1v0l-2 1 1 3 2-.5 1.5 1.5-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3z' }
];

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={d} /></svg>;
}

function SyncBadge() {
  const { t } = useT();
  const status = useGame((s) => s.status);
  const sync = useGame((s) => s.sync);
  const map: Record<string, [Key, string]> = { saved: ['status_saved', 'ok'], saving: ['status_saving', 'busy'], offline: ['status_offline', 'warn'], error: ['status_error', 'err'], local: ['status_local', 'local'], idle: ['status_saved', 'ok'] };
  const [k, tone] = map[status] ?? map.idle;
  return <button className={`sync sync-${tone}`} onClick={() => sync()} title={t(k)} data-testid="sync-status"><i />{t(k)}</button>;
}

function TopBar() {
  const view = useGame((s) => s.view);
  const { t } = useT();
  if (!view) return null;
  const lp = levelProgress(view.xp);
  return (
    <header className="topbar">
      <div className="tb-brand"><b>Dunia Ikan</b></div>
      <div className="tb-level" title={`${Math.floor(lp.into)} / ${lp.need} XP`}>
        <span className="lvl-badge">{lp.level}</span>
        <div className="xp"><div className="xp-label">{t('level')} {lp.level}</div><div className="xp-track"><div style={{ width: `${Math.round(lp.pct * 100)}%` }} /></div></div>
      </div>
      <div className="tb-coins" data-testid="coins"><Coin n={view.coins} /></div>
      <SyncBadge />
    </header>
  );
}

function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const drop = useGame((s) => s.dropToast);
  return <div className="toasts" aria-live="polite">{toasts.map((x) => <div key={x.id} className={`toast ${x.kind}`} onClick={() => drop(x.id)}>{x.text}</div>)}</div>;
}

export function App() {
  const { t } = useT();
  const phase = useGame((s) => s.phase);
  const screen = useGame((s) => s.screen);
  const go = useGame((s) => s.go);
  const useBackend = useGame((s) => s.useBackend);
  const loadError = useGame((s) => s.loadError);
  const enterGame = useGame((s) => s.enterGame);
  const settings = useGame((s) => s.settings);
  const [recovery, setRecovery] = useState(() => /type=recovery|#reset/.test(location.hash));

  // boot: resume an online session first, then a Local Mode session, otherwise show login
  useEffect(() => {
    (async () => {
      const on = getOnline();
      if (on) { try { if (await on.currentUser()) return useBackend(on); } catch { /* offline: fall through */ } }
      if (localAllowed && (await getLocal().currentUser())) return useBackend(getLocal());
      useGame.setState({ phase: 'auth' });
    })();
  }, [useBackend]);

  useEffect(() => { setVolumes(settings.sound, settings.music); document.documentElement.lang = settings.lang; }, [settings]);
  useEffect(() => { setAmbientScene(screen === 'pond' ? 'pond' : screen === 'aquarium' ? 'aquarium' : 'none'); }, [screen]);

  // periodic server sync (authoritative) + local prediction tick (display only)
  useEffect(() => {
    if (phase !== 'ready') return;
    const s1 = setInterval(() => useGame.getState().sync(), 60_000);
    const s2 = setInterval(() => useGame.getState().tickPrediction(), 5_000);
    const vis = () => { if (document.visibilityState === 'visible') useGame.getState().sync(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(s1); clearInterval(s2); document.removeEventListener('visibilitychange', vis); };
  }, [phase]);

  if (phase === 'boot' || phase === 'loading') return <div className="splash"><div className="spinner" /><p>{t('loading')}</p></div>;
  if (phase === 'auth') return <AuthScreen />;
  if (phase === 'error') return (
    <div className="splash"><p className="note err">{loadError}</p><button className="btn primary" onClick={() => enterGame()}>{t('retry')}</button>
      <button className="btn ghost" onClick={() => useGame.getState().logout()}>{t('logout')}</button></div>
  );

  const is3d = screen === 'aquarium' || screen === 'pond';
  return (
    <div className={`app ${is3d ? 'mode-3d' : ''}`} onPointerDown={() => startAmbience()}>
      <TopBar />
      <nav className="nav" aria-label="Menu">
        {NAV.map((n) => (
          <button key={n.s} className={screen === n.s ? 'on' : ''} onClick={() => go(n.s)} aria-current={screen === n.s} data-testid={`nav-${n.s}`}>
            <Icon d={n.icon} /><span>{t(n.k)}</span>
          </button>
        ))}
      </nav>
      <main className="main">
        {screen === 'home' && <HomeScreen />}
        {is3d && <Suspense fallback={<div className="splash inline"><div className="spinner" /></div>}><FacilityScreen kind={screen} /></Suspense>}
        {screen === 'collection' && <CollectionScreen />}
        {screen === 'shop' && <ShopScreen />}
        {screen === 'challenges' && <ChallengesScreen />}
        {screen === 'inventory' && <InventoryScreen />}
        {screen === 'profile' && <ProfileScreen />}
        {screen === 'settings' && <SettingsScreen />}
      </main>
      <Toasts />
      {recovery && onlineConfigured && (
        <Modal title={t('new_password')} onClose={() => setRecovery(false)}>
          <ResetPasswordForm onDone={() => { setRecovery(false); history.replaceState(null, '', location.pathname); useGame.getState().toast(t('save_password'), 'ok'); }} />
        </Modal>
      )}
    </div>
  );
}
