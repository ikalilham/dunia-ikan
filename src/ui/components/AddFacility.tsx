import type { FacilityKind } from '../../core/types';
import { EXTRA_FACILITY, lvl } from '../../core/catalog/facilities';
import { levelFromXp } from '../../core/progression';
import { useGame } from '../../state/gameStore';
import { Coin, ConfirmButton, Pill, useT } from './common';

/** What the next extra aquarium/pond costs. The server re-checks level, coins and the maximum. */
export function facilityOffer(kind: FacilityKind, owned: number, xp: number) {
  const list = EXTRA_FACILITY[kind];
  const offer = list[owned];
  return { offer, max: list.length, locked: !!offer && levelFromXp(xp) < offer.level };
}

/** "Tambah akuarium / kolam": a card on Home, or a compact button in the facility HUD. */
export function AddFacility({ kind, compact = false }: { kind: FacilityKind; compact?: boolean }) {
  const { t } = useT();
  const view = useGame((s) => s.view)!;
  const busy = useGame((s) => s.busy);
  const act = useGame((s) => s.act);
  const owned = view.facilities.filter((f) => f.kind === kind).length;
  const { offer, max, locked } = facilityOffer(kind, owned, view.xp);
  const label = t(kind === 'pond' ? 'add_pond' : 'add_aquarium');
  const poor = !!offer && view.coins < offer.cost;
  const buy = () => act({ type: 'buyFacility', kind });

  if (compact) {
    if (!offer) return null;
    return (
      <ConfirmButton className="btn small add-fac" disabled={busy || locked || poor} data-testid={`add-${kind}`}
        title={locked ? `${t('need_level')} ${offer.level}` : label}
        confirm={<>OK? <Coin n={offer.cost} size="sm" /></>} onConfirm={buy}>
        ＋ {locked ? `🔒 Lv ${offer.level}` : <Coin n={offer.cost} size="sm" />}
      </ConfirmButton>
    );
  }
  const L = lvl(kind, 1);
  return (
    <div className={`fac-card add ${kind}`} data-testid={`add-card-${kind}`}>
      <div className="fac-card-head"><b>＋ {label}</b><Pill>{owned}/{max}</Pill></div>
      <p className="small">{L.volumeL} L · {t('capacity')} {L.capacity} · {t('new_tank_hint')}</p>
      {!offer ? <Pill tone="ok">{t('max')}</Pill>
        : locked ? <div className="lock-note">🔒 {t('need_level')} {offer.level}</div>
        : (
          <ConfirmButton className="btn primary" disabled={busy || poor} data-testid={`add-${kind}`}
            confirm={<>OK? <Coin n={offer.cost} size="sm" /></>} onConfirm={buy}>
            {label} <Coin n={offer.cost} size="sm" />
          </ConfirmButton>
        )}
    </div>
  );
}
