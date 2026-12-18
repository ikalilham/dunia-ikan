import { useState } from 'react';
import { onlineConfigured, localAllowed } from '../backend';
import { BackendError } from '../backend/GameBackend';
import { useGame, pickBackend } from '../state/gameStore';
import { errText } from '../i18n';
import { startAmbience } from '../audio/sound';
import { useT } from './components/common';

type Mode = 'login' | 'register' | 'forgot';

export function AuthScreen() {
  const { t, lang } = useT();
  const useBackend = useGame((s) => s.useBackend);
  const setSettings = useGame((s) => s.setSettings);
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = (e: unknown) => {
    const be = e instanceof BackendError ? e : new BackendError('auth', { detail: String((e as Error)?.message ?? e) });
    setMsg({ text: errText(lang, be.code, be.params), kind: 'err' });
  };

  async function submit(ev: React.FormEvent) {
    ev.preventDefault(); startAmbience();
    const b = pickBackend('online'); if (!b) return;
    setBusy(true); setMsg(null);
    try {
      if (mode === 'login') { await b.signIn(email.trim(), password); await useBackend(b); }
      else if (mode === 'register') {
        if (username.trim().length < 3) { setMsg({ text: lang === 'en' ? 'Player name needs at least 3 characters' : 'Nama pemain minimal 3 huruf', kind: 'err' }); return; }
        const r = await b.signUp(email.trim(), password, username.trim());
        if (r.needsConfirm) { setMsg({ text: t('confirm_email'), kind: 'ok' }); setMode('login'); }
        else await useBackend(b);
      } else { await b.resetPassword(email.trim()); setMsg({ text: t('reset_sent'), kind: 'ok' }); }
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  async function playLocal() {
    startAmbience();
    const b = pickBackend('local')!;
    await (b as import('../backend/LocalBackend').LocalBackend).startLocal(username.trim() || 'Pemain');
    await useBackend(b);
  }

  return (
    <div className="auth">
      <div className="auth-art" aria-hidden>
        {Array.from({ length: 14 }, (_, i) => <span key={i} className="bub" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${6 + (i % 5)}s` }} />)}
      </div>
      <div className="auth-card">
        <div className="brand"><div className="logo" aria-hidden>
          <svg viewBox="0 0 64 64" width="56" height="56"><circle cx="32" cy="32" r="30" fill="#0f5c6e" /><path d="M14 33c8-10 22-12 32-4l6-6v20l-6-6c-10 8-24 6-32-4z" fill="#ff8a3d" /><circle cx="42" cy="31" r="2.4" fill="#122" /></svg>
        </div><div><h1>Dunia Ikan</h1><p>{t('app_sub')}</p></div></div>

        <div className="lang-switch">
          <button className={lang === 'id' ? 'on' : ''} onClick={() => setSettings({ lang: 'id' })}>ID</button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setSettings({ lang: 'en' })}>EN</button>
        </div>

        {onlineConfigured ? (
          <form onSubmit={submit} className="auth-form">
            <div className="tabs small">
              <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => { setMode('login'); setMsg(null); }}>{t('login')}</button>
              <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => { setMode('register'); setMsg(null); }}>{t('register')}</button>
            </div>
            {mode === 'register' && <label>{t('username')}<input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} required autoComplete="nickname" /></label>}
            <label>{t('email')}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
            {mode !== 'forgot' && <label>{t('password')}<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
            <button className="btn primary big" disabled={busy}>{mode === 'login' ? t('login') : mode === 'register' ? t('register') : t('send_reset')}</button>
            {mode === 'login' && <button type="button" className="link" onClick={() => { setMode('forgot'); setMsg(null); }}>{t('forgot')}</button>}
            {mode === 'forgot' && <button type="button" className="link" onClick={() => setMode('login')}>{t('login')}</button>}
          </form>
        ) : (
          <p className="note warn">{t('online_missing')}</p>
        )}
        {msg && <p className={`note ${msg.kind}`} role="status">{msg.text}</p>}

        {localAllowed && (
          <div className="local-box">
            {!onlineConfigured && <label>{t('username')}<input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} placeholder="Pemain" /></label>}
            <button className="btn ghost big" onClick={playLocal} data-testid="local-mode">{t('local_mode')}</button>
            <p className="small muted">{t('local_note')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Shown after the user opens the password-recovery link from the email. */
export function ResetPasswordForm({ onDone }: { onDone: () => void }) {
  const { t, lang } = useT();
  const [pw, setPw] = useState(''); const [msg, setMsg] = useState<string | null>(null);
  return (
    <form className="auth-form" onSubmit={async (e) => {
      e.preventDefault(); const b = pickBackend('online'); if (!b) return;
      try { await b.updatePassword(pw); onDone(); } catch (err) { const be = err instanceof BackendError ? err : new BackendError('auth', { detail: String(err) }); setMsg(errText(lang, be.code, be.params)); }
    }}>
      <label>{t('new_password')}<input type="password" minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></label>
      <button className="btn primary">{t('save_password')}</button>
      {msg && <p className="note err">{msg}</p>}
    </form>
  );
}
