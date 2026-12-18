import { useMemo, useState } from 'react';
import type { FacilityKind, ItemCategory, Species } from '../../core/types';
import { useGame } from '../../state/gameStore';
import { SPECIES, speciesFits } from '../../core/catalog/species';
import { ITEMS } from '../../core/catalog/items';
import { CHALLENGE_BY_ID } from '../../core/catalog/challenges';
import { EXTRA_FACILITY, lvl } from '../../core/catalog/facilities';
import { levelFromXp, speciesUnlockReason } from '../../core/progression';
import { Coin, ConfirmButton, FishGlyph, Modal, Pill, Rarity, Tabs, useT } from '../components/common';

type Cat = 'fish' | ItemCategory | 'facility';

export function ShopScreen() {
  const { t, x } = useT();
  const view = useGame((s) => s.view)!;
  const act = useGame((s) => s.act);
  const busy = useGame((s) => s.busy);
  const [cat, setCat] = useState<Cat>('fish');
  const [q, setQ] = useState('');
  const [rar, setRar] = useState('all');
  const [kind, setKind] = useState<'all' | 'ornamental' | 'predator'>('all');
  const [buying, setBuying] = useState<Species | null>(null);
  const lv = levelFromXp(view.xp);
  const match = (n: { id: string; en: string }) => !q || (n.id + ' ' + n.en).toLowerCase().includes(q.toLowerCase());

  const fish = useMemo(() => SPECIES.filter((s) => match(s.name) && (rar === 'all' || s.rarity === rar) && (kind === 'all' || s.category === kind)), [q, rar, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = ITEMS.filter((i) => i.category === cat && i.price > 0 && match(i.name) && (rar === 'all' || i.rarity === rar));

  return (
    <div className="page">
      <h2>{t('nav_shop')}</h2>
      <Tabs value={cat} onChange={setCat} options={[
        { v: 'fish', label: t('shop_fish') }, { v: 'food', label: t('shop_food') }, { v: 'equipment', label: t('shop_equipment') }, { v: 'media', label: t('shop_media') }, { v: 'water', label: t('shop_water') },
        { v: 'decoration', label: t('shop_decoration') }, { v: 'treatment', label: t('shop_treatment') }, { v: 'facility', label: t('shop_facility') }
      ]} />
      {cat !== 'facility' && (
        <div className="filters">
          <input type="search" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('search')} />
          <select value={rar} onChange={(e) => setRar(e.target.value)} aria-label={t('rarity')}>
            <option value="all">{t('rarity')}: {t('all')}</option>
            {['common', 'uncommon', 'rare', 'epic', 'legendary'].map((r) => <option key={r} value={r}>{t(r as 'common')}</option>)}
          </select>
          {cat === 'fish' && (
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label={t('fish')}>
              <option value="all">{t('all')}</option><option value="ornamental">{t('ornamental')}</option><option value="predator">{t('predator')}</option>
            </select>
          )}
        </div>
      )}

      {cat === 'fish' && (
        <div className="cards">
          {fish.map((sp) => {
            const lock = speciesUnlockReason(view, sp.id);
            return (
              <div key={sp.id} className={`shop-card ${lock ? 'locked' : ''}`} data-testid={`shop-${sp.id}`}>
                <FishGlyph sp={sp} size={72} />
                <h4>{x(sp.name)}</h4>
                <div className="pills"><Pill tone={sp.category === 'predator' ? 'pred' : 'orn'}>{t(sp.category)}</Pill><Rarity r={sp.rarity} /><Pill>{sp.habitat === 'both' ? t('for_both') : t(sp.habitat === 'pond' ? 'for_pond' : 'for_aquarium')}</Pill></div>
                <p className="small muted">{x(sp.description)}</p>
                <p className="small">{t('size')} ≤ {sp.maxSizeCm} cm · {sp.tempMin}–{sp.tempMax}°C</p>
                {lock ? (
                  <div className="lock-note">🔒 {lock.level ? `${t('need_level')} ${lock.level}` : ''} {lock.challenge ? `· ${t('need_challenge')}: ${x(CHALLENGE_BY_ID[lock.challenge]?.name)}` : ''}</div>
                ) : <button className="btn primary" disabled={busy || view.coins < sp.price} onClick={() => setBuying(sp)}>{t('buy')} <Coin n={sp.price} size="sm" /></button>}
              </div>
            );
          })}
        </div>
      )}

      {cat !== 'fish' && cat !== 'facility' && (
        <div className="cards">
          {items.map((it) => {
            const locked = lv < it.unlockLevel;
            const have = view.inventory.find((i) => i.itemId === it.id)?.qty ?? 0;
            return (
              <div key={it.id} className={`shop-card ${locked ? 'locked' : ''}`}>
                <div className={`item-ico ico-${it.category}`} aria-hidden />
                <h4>{x(it.name)}</h4>
                <div className="pills"><Rarity r={it.rarity} />{it.for && <Pill>{it.for === 'both' ? t('for_both') : t(it.for === 'pond' ? 'for_pond' : 'for_aquarium')}</Pill>}{have > 0 && <Pill tone="ok">{t('owned')}: {have}</Pill>}</div>
                <p className="small muted">{x(it.description)}</p>
                {it.packQty > 1 && <p className="small">{t('qty')}: {it.packQty}</p>}
                {locked ? <div className="lock-note">🔒 {t('need_level')} {it.unlockLevel}</div>
                  : <button className="btn primary" disabled={busy || view.coins < it.price} onClick={() => act({ type: 'buyItem', itemId: it.id, qty: 1 })} data-testid={`buy-${it.id}`}>{t('buy')} <Coin n={it.price} size="sm" /></button>}
              </div>
            );
          })}
        </div>
      )}

      {cat === 'facility' && (
        <div className="cards">
          {(['aquarium', 'pond'] as FacilityKind[]).map((k) => {
            const owned = view.facilities.filter((f) => f.kind === k).length;
            const offer = EXTRA_FACILITY[k][owned];
            const L = lvl(k, 1);
            return (
              <div key={k} className="shop-card">
                <div className={`item-ico ico-${k}`} aria-hidden />
                <h4>{t('buy_facility')}: {t(k === 'pond' ? 'nav_pond' : 'nav_aquarium')}</h4>
                <p className="small">{t('owned')}: {owned} · {L.volumeL} L · {t('capacity')} {L.capacity}</p>
                {!offer ? <Pill tone="ok">{t('max')}</Pill> : lv < offer.level ? <div className="lock-note">🔒 {t('need_level')} {offer.level}</div> : (
                  <ConfirmButton className="btn primary" disabled={busy || view.coins < offer.cost} confirm={<>OK? <Coin n={offer.cost} size="sm" /></>} onConfirm={() => act({ type: 'buyFacility', kind: k })}>{t('buy')} <Coin n={offer.cost} size="sm" /></ConfirmButton>
                )}
              </div>
            );
          })}
        </div>
      )}

      {buying && (
        <Modal title={`${t('buy')} ${x(buying.name)}`} onClose={() => setBuying(null)}>
          <p>{t('choose_facility')}</p>
          <div className="list">
            {view.facilities.filter((f) => speciesFits(buying, f.kind)).map((f) => {
              const n = view.fish.filter((p) => p.facilityId === f.id).length; const cap = lvl(f.kind, f.level).capacity;
              return (
                <button key={f.id} className="btn block" disabled={busy || n >= cap} data-testid={`buy-into-${f.kind}`}
                  onClick={async () => { if (await act({ type: 'buyFish', speciesId: buying.id, facilityId: f.id })) setBuying(null); }}>
                  {f.name} · {n}/{cap} <Coin n={buying.price} size="sm" />
                </button>
              );
            })}
          </div>
        </Modal>
      )}
    </div>
  );
}
