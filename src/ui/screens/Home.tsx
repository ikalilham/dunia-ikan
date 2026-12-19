import { useGame } from '../../state/gameStore';
import { lvl } from '../../core/catalog/facilities';
import { SPECIES } from '../../core/catalog/species';
import { allChallengeStatus, levelProgress } from '../../core/progression';
import { marketValue } from '../../core/sim';
import { Bar, Coin, Pill, useT } from '../components/common';
import { AddFacility } from '../components/AddFacility';

export function HomeScreen() {
  const { t, x, lang } = useT();
  const view = useGame((s) => s.view)!;
  const go = useGame((s) => s.go);
  const setFacility = useGame((s) => s.setFacility);
  const lp = levelProgress(view.xp);
  const ready = allChallengeStatus(view).filter((c) => c.status === 'completed');
  const owned = new Set(view.fish.map((f) => f.speciesId));
  const value = view.fish.reduce((a, f) => a + marketValue(f), 0);
  const hour = new Date().getHours();
  const greet = lang === 'en' ? (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening') : hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';

  return (
    <div className="page">
      <section className="hero">
        <div><h2>{greet}, {view.profile.username}!</h2><p className="muted">{t('level')} {lp.level} · {Math.floor(lp.into)}/{lp.need} XP</p></div>
        <div className="hero-stats">
          <div><span>{t('coins')}</span><Coin n={view.coins} /></div>
          <div><span>{t('total_fish')}</span><b>{view.fish.length}</b></div>
          <div><span>{t('collection_progress')}</span><b>{owned.size}/{SPECIES.length}</b></div>
          <div><span>{t('collection_value')}</span><Coin n={value} /></div>
        </div>
      </section>

      {ready.length > 0 && (
        <button className="banner" onClick={() => go('challenges')} data-testid="claim-banner">
          🏆 {ready.length} {t('completed')} — {ready.map((c) => x(c.def.name)).join(', ')}
        </button>
      )}

      <div className="grid2">
        {[...view.facilities].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'aquarium' ? -1 : 1)).map((f) => {
          const fish = view.fish.filter((p) => p.facilityId === f.id);
          const L = lvl(f.kind, f.level);
          const hungry = fish.filter((p) => p.hunger > 60).length;
          const sick = fish.filter((p) => p.sick).length;
          return (
            <button key={f.id} className={`fac-card ${f.kind}`} onClick={() => { setFacility(f.kind, f.id); go(f.kind); }} data-testid={`fac-${f.kind}`}>
              <div className="fac-card-head"><b>{f.name}</b><Pill>Lv {f.level}</Pill><Pill>{fish.length}/{L.capacity}</Pill></div>
              <Bar label={t('water_quality')} value={f.waterQuality} />
              <Bar label={t('cleanliness')} value={f.cleanliness} />
              <div className="pills">
                {hungry > 0 && <Pill tone="warn">{hungry}× {t('hunger')}</Pill>}
                {sick > 0 && <Pill tone="warn">{sick}× {t('sick')}</Pill>}
                {f.oxygen < 40 && <Pill tone="warn">{t('oxygen')} {Math.round(f.oxygen)}</Pill>}
              </div>
            </button>
          );
        })}
        <AddFacility kind="aquarium" />
        <AddFacility kind="pond" />
      </div>

      <section className="card">
        <h3>{t('daily')}</h3>
        {view.events.length === 0 ? <p className="muted">—</p> : (
          <ul className="events">{view.events.slice(0, 10).map((e, i) => <li key={i}><time>{new Date(e.at).toLocaleString(lang === 'en' ? 'en-GB' : 'id-ID', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</time>{x(e.text)}</li>)}</ul>
        )}
      </section>
    </div>
  );
}
