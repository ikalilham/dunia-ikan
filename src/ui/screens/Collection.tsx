import { useState } from 'react';
import { useGame } from '../../state/gameStore';
import { SPECIES, SPECIES_BY_ID } from '../../core/catalog/species';
import { marketValue, stageOf } from '../../core/sim';
import { Coin, FishGlyph, Pill, Rarity, Tabs, useT } from '../components/common';

export function CollectionScreen() {
  const { t, x } = useT();
  const view = useGame((s) => s.view)!;
  const go = useGame((s) => s.go);
  const setFacility = useGame((s) => s.setFacility);
  const selectFish = useGame((s) => s.selectFish);
  const [tab, setTab] = useState<'mine' | 'dex'>('mine');
  const owned = new Set(view.fish.map((f) => f.speciesId));
  const fac = (id: string) => view.facilities.find((f) => f.id === id);
  return (
    <div className="page">
      <h2>{t('nav_collection')}</h2>
      <Tabs value={tab} onChange={setTab} options={[{ v: 'mine', label: t('owned'), badge: view.fish.length }, { v: 'dex', label: `${t('collection_progress')} ${owned.size}/${SPECIES.length}` }]} />
      {tab === 'mine' ? (
        <div className="cards">
          {view.fish.map((f) => { const sp = SPECIES_BY_ID[f.speciesId]; const where = fac(f.facilityId); return (
            <button key={f.id} className="shop-card as-btn" onClick={() => { if (where) { setFacility(where.kind, where.id); go(where.kind); setTimeout(() => selectFish(f.id), 50); } }}>
              <FishGlyph sp={sp} variant={f.colorVariant} size={64} />
              <h4>{f.name}</h4>
              <div className="pills"><Pill tone={sp.category === 'predator' ? 'pred' : 'orn'}>{x(sp.name)}</Pill><Pill>{t(stageOf(f.sizeCm, sp))}</Pill>{f.sick && <Pill tone="warn">{t('sick')}</Pill>}</div>
              <p className="small">{f.sizeCm.toFixed(1)} cm · {where?.name}</p>
              <p className="small">{t('health')} {Math.round(f.health)} · {t('happiness')} {Math.round(f.happiness)}</p>
              <Coin n={marketValue(f)} size="sm" />
            </button>
          ); })}
        </div>
      ) : (
        <div className="cards">
          {SPECIES.map((sp) => (
            <div key={sp.id} className={`shop-card ${owned.has(sp.id) ? '' : 'unknown'}`}>
              <FishGlyph sp={sp} size={64} />
              <h4>{x(sp.name)}</h4>
              <div className="pills"><Pill tone={sp.category === 'predator' ? 'pred' : 'orn'}>{t(sp.category)}</Pill><Rarity r={sp.rarity} /></div>
              <p className="small muted">{x(sp.description)}</p>
              <Pill tone={owned.has(sp.id) ? 'ok' : 'plain'}>{owned.has(sp.id) ? t('owned') : t('not_owned')}</Pill>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
