import { useState } from 'react';
import { useGame } from '../../state/gameStore';
import { ITEM_BY_ID } from '../../core/catalog/items';
import { SPECIES_BY_ID } from '../../core/catalog/species';
import { CHALLENGE_BY_ID } from '../../core/catalog/challenges';
import { allChallengeStatus, type ChallengeStatus } from '../../core/progression';
import { Coin, Pill, Tabs, useT } from '../components/common';

export function ChallengesScreen() {
  const { t, x, lang } = useT();
  const view = useGame((s) => s.view)!;
  const act = useGame((s) => s.act);
  const busy = useGame((s) => s.busy);
  const [cat, setCat] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const list = allChallengeStatus(view).filter((c) => cat === 'all' || c.def.category === cat);
  const order: Record<ChallengeStatus, number> = { completed: 0, active: 1, locked: 2, claimed: 3 };
  list.sort((a, b) => order[a.status] - order[b.status]);
  const label: Record<ChallengeStatus, string> = { completed: t('completed'), active: t('active'), locked: t('locked'), claimed: t('claimed') };
  return (
    <div className="page">
      <h2>{t('nav_challenges')}</h2>
      <Tabs value={cat} onChange={setCat} options={[{ v: 'all', label: t('all') }, { v: 'beginner', label: t('beginner') }, { v: 'intermediate', label: t('intermediate') }, { v: 'advanced', label: t('advanced') }]} />
      <div className="chal-list">
        {list.map(({ def, status, progress }) => {
          const claimedAt = view.challenges.find((c) => c.id === def.id)?.claimedAt;
          return (
            <div key={def.id} className={`chal ${status}`} data-testid={`chal-${def.id}`}>
              <div className="chal-main">
                <div className="chal-head"><b>{x(def.name)}</b><Pill tone={status === 'completed' ? 'ok' : status === 'locked' ? 'plain' : 'rare'}>{label[status]}</Pill><Pill>{t(def.category)}</Pill></div>
                <p className="small muted">{x(def.description)}</p>
                <div className="prog"><div className="prog-track"><div style={{ width: `${Math.min(100, (progress / def.target) * 100)}%` }} /></div><span>{Math.floor(progress * 10) / 10}/{def.target}</span></div>
                <div className="reward small">{t('reward')}: {def.reward.coins ? <Coin n={def.reward.coins} size="sm" /> : null} {def.reward.xp ? `+${def.reward.xp} XP` : ''}
                  {def.reward.items?.map((i) => ` · ${x(ITEM_BY_ID[i.itemId]?.name)} ×${i.qty}`)}
                  {def.reward.unlockSpecies ? ` · 🔓 ${x(SPECIES_BY_ID[def.reward.unlockSpecies]?.name)}` : ''}</div>
                {status === 'locked' && <p className="small muted">🔒 {def.requires?.level ? `${t('need_level')} ${def.requires.level}` : ''} {def.requires?.challenge ? `· ${t('need_challenge')}: ${x(CHALLENGE_BY_ID[def.requires.challenge]?.name)}` : ''}</p>}
                {claimedAt && <p className="small muted">✓ {new Date(claimedAt).toLocaleString(lang === 'en' ? 'en-GB' : 'id-ID')}</p>}
              </div>
              {status === 'completed' && <button className="btn primary" disabled={busy} onClick={() => act({ type: 'claimChallenge', challengeId: def.id })} data-testid={`claim-${def.id}`}>{t('claim')}</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
