import { useGame } from '../../state/gameStore';
import { ITEM_BY_ID } from '../../core/catalog/items';
import { Coin, ConfirmButton, Empty, Pill, Rarity, useT } from '../components/common';
import type { ItemCategory } from '../../core/types';

const HINT: Record<ItemCategory, 'feed' | 'install' | 'place' | 'treat' | 'use'> = { food: 'feed', equipment: 'install', media: 'install', decoration: 'place', treatment: 'treat', water: 'use', special: 'use' };

export function InventoryScreen() {
  const { t, x } = useT();
  const view = useGame((s) => s.view)!;
  const act = useGame((s) => s.act);
  const go = useGame((s) => s.go);
  const busy = useGame((s) => s.busy);
  const inv = view.inventory.filter((i) => i.qty > 0 && ITEM_BY_ID[i.itemId]);
  // installed equipment / placed decorations are shown too so the player sees everything they own
  const installed = view.facilities.flatMap((f) => [...f.equipment.map((e) => ({ f, id: e.itemId, extra: `Lv ${e.level}` })), ...f.decorations.map((d) => ({ f, id: d, extra: '' }))]);
  return (
    <div className="page">
      <h2>{t('nav_inventory')}</h2>
      {inv.length === 0 ? <Empty>{t('empty_inventory')}</Empty> : (
        <div className="inv-list">
          {inv.map((i) => { const it = ITEM_BY_ID[i.itemId]; return (
            <div key={i.itemId} className="inv-row">
              <div className={`item-ico ico-${it.category}`} aria-hidden />
              <div className="grow"><b>{x(it.name)}</b> <Rarity r={it.rarity} /><br /><small className="muted">{x(it.description)}</small></div>
              <b className="qty">×{i.qty}</b>
              <div className="row">
                {it.category !== 'special' && <button className="btn small" onClick={() => go(it.for === 'pond' ? 'pond' : 'aquarium')}>{t(HINT[it.category])}</button>}
                {it.sellable && <ConfirmButton className="btn small ghost" disabled={busy} confirm={<>OK? <Coin n={Math.floor(it.price * 0.5)} size="sm" /></>} onConfirm={() => act({ type: 'sellItem', itemId: it.id, qty: 1 })}>{t('sell')} <Coin n={Math.floor(it.price * 0.5)} size="sm" /></ConfirmButton>}
              </div>
            </div>
          ); })}
        </div>
      )}
      {installed.length > 0 && <>
        <h3>{t('equipment')} & {t('decorations')}</h3>
        <div className="chips">{installed.map((e, k) => <Pill key={k}>{x(ITEM_BY_ID[e.id]?.name)} {e.extra} · {e.f.name}</Pill>)}</div>
      </>}
    </div>
  );
}
