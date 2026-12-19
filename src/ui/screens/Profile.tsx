import { useState } from 'react';
import { useGame } from '../../state/gameStore';
import { SPECIES, SPECIES_BY_ID } from '../../core/catalog/species';
import { ACHIEVEMENTS } from '../../core/catalog/challenges';
import { levelProgress } from '../../core/progression';
import { marketValue } from '../../core/sim';
import { BackendError } from '../../backend/GameBackend';
import { errText } from '../../i18n';
import { Coin, FishGlyph, Pill, useT } from '../components/common';

export function ProfileScreen() {
  const { t, x, lang } = useT();
  const view = useGame((s) => s.view)!;
  const backend = useGame((s) => s.backend);
  const user = useGame((s) => s.user);
  const act = useGame((s) => s.act);
  const logout = useGame((s) => s.logout);
  const toast = useGame((s) => s.toast);
  const [name, setName] = useState(view.profile.username);
  const [avatar, setAvatar] = useState(view.profile.avatar);
  const [pw, setPw] = useState('');
  const lp = levelProgress(view.xp);
  const c = view.counters;
  const avSp = SPECIES_BY_ID[avatar] ?? SPECIES[0];
  const avatars = [...new Set(view.fish.map((f) => f.speciesId)), ...view.unlockedSpecies].filter((v, i, a) => a.indexOf(v) === i).slice(0, 12);

  return (
    <div className="page">
      <section className="hero">
        <div className="row"><div className="avatar"><FishGlyph sp={avSp} size={64} /></div>
          <div><h2>{view.profile.username}</h2><p className="muted">{t('level')} {lp.level} · {view.xp} XP · {user?.email ?? t('status_local')}</p>
            <p className="small muted">{t('member_since')} {new Date(view.profile.createdAt).toLocaleDateString(lang === 'en' ? 'en-GB' : 'id-ID')}</p></div></div>
      </section>

      <section className="card">
        <h3>{t('account')}</h3>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); act({ type: 'updateProfile', username: name, avatar }); }}>
          <label>{t('username')}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} minLength={3} /></label>
          <div><span className="small">{t('avatar')}</span>
            <div className="chips">{avatars.map((id) => <button type="button" key={id} className={`chip av ${avatar === id ? 'on' : ''}`} onClick={() => setAvatar(id)} aria-label={x(SPECIES_BY_ID[id].name)}><FishGlyph sp={SPECIES_BY_ID[id]} size={32} /></button>)}</div>
          </div>
          <button className="btn primary">{t('save')}</button>
        </form>
        {backend?.kind === 'supabase' && (
          <form className="row" onSubmit={async (e) => { e.preventDefault(); try { await backend.updatePassword(pw); setPw(''); toast(t('save_password'), 'ok'); } catch (err) { const be = err instanceof BackendError ? err : new BackendError('auth', { detail: String(err) }); toast(errText(lang, be.code, be.params), 'err'); } }}>
            <input type="password" placeholder={t('new_password')} value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} autoComplete="new-password" /><button className="btn">{t('change_password')}</button>
          </form>
        )}
        <button className="btn ghost" onClick={() => logout()} data-testid="logout">{t('logout')}</button>
      </section>

      <section className="card">
        <h3>{t('stats')}</h3>
        <div className="kv">
          <div><span>{t('total_fish')}</span><b>{view.fish.length}</b></div>
          <div><span>{t('collection_value')}</span><b><Coin n={view.fish.reduce((a, f) => a + marketValue(f), 0)} size="sm" /></b></div>
          <div><span>{t('feed')}</span><b>{c.feed}</b></div><div><span>{t('clean')}</span><b>{c.clean}</b></div>
          <div><span>{t('water_change')}</span><b>{c.waterChange}</b></div><div><span>{t('sell')}</span><b>{c.fishSold}</b></div>
          <div><span>{t('upgrade')}</span><b>{c.upgrades}</b></div><div><span>{t('treat')}</span><b>{c.treatments}</b></div>
        </div>
      </section>

      <section className="card">
        <h3>{t('achievements')}</h3>
        <div className="ach-list">
          {ACHIEVEMENTS.map((a) => { const got = view.achievements.find((v) => v.id === a.id); return (
            <div key={a.id} className={`ach ${got ? 'got' : ''}`}><b>{got ? '🏅' : '○'} {x(a.name)}</b><small className="muted">{x(a.description)}</small><Pill tone={got ? 'ok' : 'plain'}><Coin n={a.coins} size="sm" /></Pill></div>
          ); })}
        </div>
      </section>
    </div>
  );
}
