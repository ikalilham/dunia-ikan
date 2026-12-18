import { useMemo, useState } from 'react';
import type { Facility, FacilityKind, Fish, WorldState } from '../../core/types';
import { useGame } from '../../state/gameStore';
import { World3D } from '../../render3d/World3D';
import { EXTRA_FACILITY, ENV, lvl } from '../../core/catalog/facilities';
import { ITEM_BY_ID } from '../../core/catalog/items';
import { SPECIES_BY_ID } from '../../core/catalog/species';
import { levelFromXp } from '../../core/progression';
import { compatStress, marketValue, sellPrice, stageOf, weightGrams } from '../../core/sim';
import { Bar, Coin, ConfirmButton, Empty, FishGlyph, Modal, Pill, Rarity, Tabs, fmt, useT } from '../components/common';

type Tab = 'fish' | 'care' | 'equip' | 'decor' | 'facility';

export function FacilityScreen({ kind }: { kind: FacilityKind }) {
  const { t } = useT();
  const view = useGame((s) => s.view)!;
  const fid = useGame((s) => s.facilityId[kind]);
  const setFacility = useGame((s) => s.setFacility);
  const selected = useGame((s) => s.selectedFish);
  const resetCamera = useGame((s) => s.resetCamera);
  const [tab, setTab] = useState<Tab>('care');
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 720);
  const list = view.facilities.filter((f) => f.kind === kind);
  const facility = list.find((f) => f.id === fid) ?? list[0];
  const fish = useMemo(() => view.fish.filter((f) => f.facilityId === facility?.id), [view.fish, facility?.id]);
  if (!facility) return <Empty>{t('no_fish_here')}</Empty>;
  const L = lvl(kind, facility.level);
  const selFish = fish.find((f) => f.id === selected) ?? null;
  const warnCompat = fish.some((f) => compatStress(f, fish.filter((o) => o.id !== f.id)) > 0);
  const hungryPred = fish.some((f) => SPECIES_BY_ID[f.speciesId].preyRatio > 0 && f.hunger > 45 && fish.some((o) => o.sizeCm < SPECIES_BY_ID[f.speciesId].preyRatio * f.sizeCm && o.id !== f.id));

  return (
    <div className="facility">
      <div className="stage" data-testid="stage"><World3D facility={facility} fish={fish} /></div>

      <div className="hud-top">
        <div className="hud-card">
          <div className="hud-title">
            {list.length > 1 ? (
              <select value={facility.id} onChange={(e) => setFacility(kind, e.target.value)} aria-label={t('choose_facility')}>
                {list.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            ) : <b>{facility.name}</b>}
            <Pill>Lv {facility.level}</Pill>
            <Pill>{fish.length}/{L.capacity} {t('fish').toLowerCase()}</Pill>
          </div>
          <div className="hud-bars">
            <Bar label={t('water_quality')} value={facility.waterQuality} />
            <Bar label={t('oxygen')} value={facility.oxygen} />
            <Bar label={t('cleanliness')} value={facility.cleanliness} />
            <Bar label={t('waste')} value={facility.waste} invert />
            <Bar label={t('temperature')} value={(facility.temperature - 10) * 4} suffix={`${facility.temperature.toFixed(1)}°C`} />
          </div>
          {warnCompat && <p className="hud-warn">⚠ {t('compat_warn')}</p>}
          {hungryPred && <p className="hud-warn">⚠ {t('predator_risk')}</p>}
        </div>
        <div className="hud-buttons">
          <button className="icon-btn" onClick={resetCamera} title={t('reset_camera')} aria-label={t('reset_camera')} data-testid="reset-camera">⟲</button>
          <button className="icon-btn" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())} title={t('fullscreen')} aria-label={t('fullscreen')}>⛶</button>
        </div>
      </div>

      {selFish && <FishPanel fish={selFish} state={view} />}

      <div className={`dock ${panelOpen ? 'open' : ''}`}>
        <button className="dock-handle" onClick={() => setPanelOpen(!panelOpen)} aria-expanded={panelOpen}>{panelOpen ? '▾' : '▴'}</button>
        <Tabs value={tab} onChange={(v) => { setTab(v); setPanelOpen(true); }} options={[
          { v: 'care', label: t('feed') }, { v: 'fish', label: t('fish'), badge: fish.length },
          { v: 'equip', label: t('equipment') }, { v: 'decor', label: t('decorations') }, { v: 'facility', label: t('facility') }
        ]} />
        {panelOpen && (
          <div className="dock-body">
            {tab === 'care' && <CarePanel f={facility} fish={fish} state={view} />}
            {tab === 'fish' && <FishList fish={fish} />}
            {tab === 'equip' && <EquipPanel f={facility} state={view} />}
            {tab === 'decor' && <DecorPanel f={facility} state={view} />}
            {tab === 'facility' && <FacilityPanel f={facility} state={view} />}
          </div>
        )}
        <p className="hint">{t('hint_select')}</p>
      </div>
    </div>
  );
}

const minsLeft = (iso: string | null, h: number, now: Date) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() + h * 3600e3 - now.getTime()) / 60000)) : 0);

function CarePanel({ f, fish, state }: { f: Facility; fish: Fish[]; state: WorldState }) {
  const { t, x } = useT();
  const act = useGame((s) => s.act);
  const busy = useGame((s) => s.busy);
  const backend = useGame((s) => s.backend);
  const now = backend?.serverNow() ?? new Date();
  const foods = state.inventory.filter((i) => ITEM_BY_ID[i.itemId]?.category === 'food' && i.qty > 0);
  const cleanWait = minsLeft(f.lastCleanedAt, ENV.cleanCooldownH, now);
  const waterWait = minsLeft(f.lastWaterChangeAt, ENV.waterChangeCooldownH, now);
  const V = lvl(f.kind, f.level).volumeL;
  const avgHunger = fish.length ? fish.reduce((a, b) => a + b.hunger, 0) / fish.length : 0;
  return (
    <div className="care">
      <section>
        <h4>{t('select_food')} <small className="muted">· {t('hunger')} {Math.round(avgHunger)}</small></h4>
        {foods.length === 0 ? <p className="muted">{t('no_food')}</p> : (
          <div className="chips">
            {foods.map((i) => { const it = ITEM_BY_ID[i.itemId]; return (
              <button key={i.itemId} className="chip food" disabled={busy || fish.length === 0} onClick={() => act({ type: 'feed', facilityId: f.id, itemId: i.itemId })} data-testid={`feed-${i.itemId}`}>
                <b>{x(it.name)}</b><span>×{i.qty}</span><small>{it.food!.target === 'predator' ? t('predator') : it.food!.target === 'all' ? t('all') : t('ornamental')}</small>
              </button>
            ); })}
          </div>
        )}
      </section>
      <section className="care-row">
        <button className="btn" disabled={busy || cleanWait > 0} onClick={() => act({ type: 'clean', facilityId: f.id })} data-testid="clean">
          {t('clean')} {cleanWait > 0 ? `(${cleanWait}m)` : ''}
        </button>
        {([10, 25, 50] as const).map((p) => (
          <button key={p} className="btn" disabled={busy || waterWait > 0} onClick={() => act({ type: 'waterChange', facilityId: f.id, percent: p })} data-testid={`water-${p}`}>
            {t('water_change')} {p}% {waterWait > 0 ? `(${waterWait}m)` : <Coin n={Math.ceil(V * (p / 100) * ENV.waterChangeCostPerL)} size="sm" />}
          </button>
        ))}
      </section>
    </div>
  );
}

function FishList({ fish }: { fish: Fish[] }) {
  const { t, x } = useT();
  const select = useGame((s) => s.selectFish);
  const selected = useGame((s) => s.selectedFish);
  if (!fish.length) return <Empty>{t('no_fish_here')}</Empty>;
  return (
    <div className="fish-list">
      {fish.map((f) => { const sp = SPECIES_BY_ID[f.speciesId]; return (
        <button key={f.id} className={`fish-row ${selected === f.id ? 'on' : ''}`} onClick={() => select(f.id)} data-testid="fish-row">
          <FishGlyph sp={sp} variant={f.colorVariant} size={40} />
          <div><b>{f.name}</b> {f.sick && <Pill tone="warn">{t('sick')}</Pill>}<br /><small>{x(sp.name)} · {f.sizeCm.toFixed(1)} cm · {t(stageOf(f.sizeCm, sp))}</small></div>
          <div className="mini-bars"><i style={{ width: `${f.health}%` }} className="h" /><i style={{ width: `${100 - f.hunger}%` }} className="f" /></div>
        </button>
      ); })}
    </div>
  );
}

function FishPanel({ fish: f, state }: { fish: Fish; state: WorldState }) {
  const { t, x } = useT();
  const act = useGame((s) => s.act);
  const select = useGame((s) => s.selectFish);
  const sp = SPECIES_BY_ID[f.speciesId];
  const [rename, setRename] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const meds = state.inventory.filter((i) => ITEM_BY_ID[i.itemId]?.category === 'treatment' && i.qty > 0);
  const targets = state.facilities.filter((o) => o.id !== f.facilityId && (sp.habitat === 'both' || sp.habitat === o.kind));
  const age = f.ageHours / 24;
  return (
    <aside className="fish-panel" data-testid="fish-panel">
      <div className="fp-head">
        <FishGlyph sp={sp} variant={f.colorVariant} size={52} />
        <div>
          <h3>{f.name}</h3>
          <div className="pills"><Pill tone={sp.category === 'predator' ? 'pred' : 'orn'}>{t(sp.category)}</Pill><Rarity r={sp.rarity} /><Pill>{t(stageOf(f.sizeCm, sp))}</Pill>{f.sick && <Pill tone="warn">{t('sick')}</Pill>}</div>
          <small className="muted">{x(sp.name)}</small>
        </div>
        <button className="icon-btn" onClick={() => select(null)} aria-label={t('close')}>✕</button>
      </div>
      <div className="fp-stats">
        <div><span>{t('size')}</span><b>{f.sizeCm.toFixed(1)} / {sp.maxSizeCm} cm</b></div>
        <div><span>{t('weight')}</span><b>{fmt(weightGrams(f))} g</b></div>
        <div><span>{t('age')}</span><b>{age < 1 ? `${Math.round(f.ageHours)} h` : `${age.toFixed(1)} ${t('days')}`}</b></div>
        <div><span>{t('market_value')}</span><b><Coin n={marketValue(f)} size="sm" /></b></div>
      </div>
      <div className="fp-bars">
        <Bar label={t('health')} value={f.health} /><Bar label={t('happiness')} value={f.happiness} />
        <Bar label={t('hunger')} value={f.hunger} invert /><Bar label={t('stress')} value={f.stress} invert />
        <Bar label={t('energy')} value={f.energy} /><Bar label={t('growth')} value={(f.sizeCm / sp.maxSizeCm) * 100} />
      </div>
      {rename !== null ? (
        <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await act({ type: 'renameFish', fishId: f.id, name: rename })) setRename(null); }}>
          <input value={rename} onChange={(e) => setRename(e.target.value)} maxLength={20} autoFocus aria-label={t('rename')} /><button className="btn primary">{t('save')}</button>
        </form>
      ) : (
        <div className="fp-actions">
          <button className="btn" onClick={() => setRename(f.name)}>{t('rename')}</button>
          {targets.length > 0 && <button className="btn" onClick={() => setMoving(true)}>{t('move')}</button>}
          <ConfirmButton className="btn danger" confirm={<>{t('sell_for')} <Coin n={sellPrice(f)} size="sm" />?</>} onConfirm={() => act({ type: 'sellFish', fishId: f.id }).then((ok) => ok && select(null))}>
            {t('sell')} <Coin n={sellPrice(f)} size="sm" />
          </ConfirmButton>
        </div>
      )}
      {meds.length > 0 && (
        <div className="chips">{meds.map((m) => <button key={m.itemId} className="chip" onClick={() => act({ type: 'treat', fishId: f.id, itemId: m.itemId })}>{t('treat')}: {x(ITEM_BY_ID[m.itemId].name)} ×{m.qty}</button>)}</div>
      )}
      {moving && (
        <Modal title={t('move')} onClose={() => setMoving(false)}>
          <div className="list">{targets.map((o) => <button key={o.id} className="btn block" onClick={async () => { if (await act({ type: 'moveFish', fishId: f.id, facilityId: o.id })) { setMoving(false); select(null); } }}>{o.name} (Lv {o.level})</button>)}</div>
        </Modal>
      )}
    </aside>
  );
}

function EquipPanel({ f, state }: { f: Facility; state: WorldState }) {
  const { t, x } = useT();
  const act = useGame((s) => s.act);
  const busy = useGame((s) => s.busy);
  const L = lvl(f.kind, f.level);
  const owned = state.inventory.filter((i) => { const it = ITEM_BY_ID[i.itemId]; return it?.equip && i.qty > 0 && (!it.for || it.for === 'both' || it.for === f.kind); });
  return (
    <div>
      <h4>{t('equipment')} <small className="muted">{f.equipment.length}/{L.equipSlots} {t('slots')}</small></h4>
      <div className="equip-list">
        {f.equipment.map((e) => { const it = ITEM_BY_ID[e.itemId]; const cost = Math.ceil(it.price * 0.5 * e.level); return (
          <div key={e.id} className="equip-row">
            <div><b>{x(it.name)}</b> <Pill>Lv {e.level}</Pill><br /><small className="muted">{x(it.description)}</small></div>
            <div className="row">
              <button className={`toggle ${e.on ? 'on' : ''}`} disabled={busy} onClick={() => act({ type: 'toggleEquipment', facilityId: f.id, equipmentId: e.id })} aria-pressed={e.on}>{e.on ? t('on') : t('off')}</button>
              {e.level < 3 && <ConfirmButton className="btn small" disabled={busy} confirm={<><Coin n={cost} size="sm" />?</>} onConfirm={() => act({ type: 'upgradeEquipment', facilityId: f.id, equipmentId: e.id })}>{t('equip_upgrade')}</ConfirmButton>}
              <button className="btn small ghost" disabled={busy} onClick={() => act({ type: 'uninstall', facilityId: f.id, equipmentId: e.id })}>{t('uninstall')}</button>
            </div>
          </div>
        ); })}
      </div>
      {owned.length > 0 && <><h4>{t('install')}</h4><div className="chips">{owned.map((i) => <button key={i.itemId} className="chip" disabled={busy || f.equipment.length >= L.equipSlots} onClick={() => act({ type: 'install', facilityId: f.id, itemId: i.itemId })}>{x(ITEM_BY_ID[i.itemId].name)} ×{i.qty}</button>)}</div></>}
      {owned.length === 0 && <p className="muted small">{t('nav_shop')} → {t('shop_equipment')}</p>}
    </div>
  );
}

function DecorPanel({ f, state }: { f: Facility; state: WorldState }) {
  const { t, x } = useT();
  const act = useGame((s) => s.act);
  const busy = useGame((s) => s.busy);
  const L = lvl(f.kind, f.level);
  const owned = state.inventory.filter((i) => { const it = ITEM_BY_ID[i.itemId]; return it?.decor && i.qty > 0 && (!it.for || it.for === 'both' || it.for === f.kind); });
  return (
    <div>
      <h4>{t('decorations')} <small className="muted">{f.decorations.length}/{L.decorSlots} {t('slots')}</small></h4>
      <div className="chips">{f.decorations.map((d, i) => <button key={i} className="chip" disabled={busy} onClick={() => act({ type: 'removeDecor', facilityId: f.id, index: i })} title={t('uninstall')}>{x(ITEM_BY_ID[d]?.name)} ✕</button>)}</div>
      {owned.length > 0 && <><h4>{t('place')}</h4><div className="chips">{owned.map((i) => <button key={i.itemId} className="chip" disabled={busy || f.decorations.length >= L.decorSlots} onClick={() => act({ type: 'placeDecor', facilityId: f.id, itemId: i.itemId })}>{x(ITEM_BY_ID[i.itemId].name)} ×{i.qty}</button>)}</div></>}
      {owned.length === 0 && <p className="muted small">{t('nav_shop')} → {t('shop_decoration')}</p>}
    </div>
  );
}

function FacilityPanel({ f, state }: { f: Facility; state: WorldState }) {
  const { t } = useT();
  const act = useGame((s) => s.act);
  const busy = useGame((s) => s.busy);
  const [name, setName] = useState(f.name);
  const L = lvl(f.kind, f.level);
  const next = f.level < 5 ? lvl(f.kind, f.level + 1) : null;
  const playerLv = levelFromXp(state.xp);
  const owned = state.facilities.filter((o) => o.kind === f.kind).length;
  const offer = EXTRA_FACILITY[f.kind][owned];
  return (
    <div className="fac-panel">
      <div className="kv">
        <div><span>{t('volume')}</span><b>{fmt(L.volumeL)} L</b></div><div><span>{t('capacity')}</span><b>{L.capacity}</b></div>
        <div><span>{t('equipment')}</span><b>{L.equipSlots} {t('slots')}</b></div><div><span>{t('decorations')}</span><b>{L.decorSlots} {t('slots')}</b></div>
      </div>
      {next ? (
        <div className="upgrade-box">
          <b>{t('next_level')}: Lv {next.level}</b> · {fmt(next.volumeL)} L · {t('capacity')} {next.capacity}
          <div className="row">
            {playerLv < next.requiredLevel ? <Pill tone="warn">{t('need_level')} {next.requiredLevel}</Pill> : null}
            <ConfirmButton className="btn primary" disabled={busy || playerLv < next.requiredLevel || state.coins < next.upgradeCost} confirm={<>OK? <Coin n={next.upgradeCost} size="sm" /></>} onConfirm={() => act({ type: 'upgradeFacility', facilityId: f.id })}>
              {t('upgrade')} <Coin n={next.upgradeCost} size="sm" />
            </ConfirmButton>
          </div>
        </div>
      ) : <Pill tone="ok">{t('max')}</Pill>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); act({ type: 'renameFacility', facilityId: f.id, name }); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} aria-label={t('rename')} /><button className="btn">{t('rename')}</button>
      </form>
      {offer && (
        <div className="upgrade-box">
          <b>{t('buy_facility')}</b>
          <div className="row">
            {playerLv < offer.level && <Pill tone="warn">{t('need_level')} {offer.level}</Pill>}
            <ConfirmButton className="btn" disabled={busy || playerLv < offer.level || state.coins < offer.cost} confirm={<>OK? <Coin n={offer.cost} size="sm" /></>} onConfirm={() => act({ type: 'buyFacility', kind: f.kind })}>
              {t('buy')} <Coin n={offer.cost} size="sm" />
            </ConfirmButton>
          </div>
        </div>
      )}
    </div>
  );
}
