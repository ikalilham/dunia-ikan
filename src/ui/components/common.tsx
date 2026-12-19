import { useState, type ReactNode } from 'react';
import type { Species } from '../../core/types';
import { useGame } from '../../state/gameStore';
import { tr, type Key } from '../../i18n';

export function useT() {
  const lang = useGame((s) => s.settings.lang);
  return { lang, t: (k: Key) => tr(lang, k), x: (v: { id: string; en: string } | undefined) => (v ? v[lang] ?? v.id : '') };
}

export const fmt = (n: number) => Math.round(n).toLocaleString('id-ID');

export function Coin({ n, size = 'md' }: { n: number; size?: 'sm' | 'md' }) {
  return <span className={`coin coin-${size}`}><i aria-hidden className="coin-dot" />{fmt(n)}</span>;
}

/** Status bar. `invert` = high values are bad (hunger, stress, waste). */
export function Bar({ label, value, invert, suffix }: { label: string; value: number; invert?: boolean; suffix?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const good = invert ? 100 - v : v;
  const tone = good >= 65 ? 'good' : good >= 35 ? 'mid' : 'bad';
  return (
    <div className="bar" role="meter" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className="bar-head"><span>{label}</span><b>{suffix ?? Math.round(v)}</b></div>
      <div className="bar-track"><div className={`bar-fill ${tone}`} style={{ width: `${v}%` }} /></div>
    </div>
  );
}

export function Pill({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'rare' | 'warn' | 'ok' | 'pred' | 'orn' | string }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function Rarity({ r }: { r: string }) {
  const { t } = useT();
  return <span className={`pill rar-${r}`}>{t(r as Key)}</span>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const { t } = useT();
  return (
    <div className="modal-back" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label={t('close')}>✕</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: string; badge?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {options.map((o) => (
        <button key={o.v} role="tab" aria-selected={value === o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>
          {o.label}{o.badge ? <span className="badge">{o.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Confirm-on-second-tap button for actions that spend coins or remove things. */
export function ConfirmButton({ children, confirm, onConfirm, className = '', disabled, title, 'data-testid': testId }: { children: ReactNode; confirm: ReactNode; onConfirm: () => void; className?: string; disabled?: boolean; title?: string; 'data-testid'?: string }) {
  const [armed, setArmed] = useState(false);
  return (
    <button className={`${className} ${armed ? 'armed' : ''}`} disabled={disabled} title={title} data-testid={testId}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else { setArmed(true); setTimeout(() => setArmed(false), 3000); } }}>
      {armed ? confirm : children}
    </button>
  );
}

/** Flat 2D fish icon generated from the species' model preset (used in lists; the 3D model is used in scenes). */
export function FishGlyph({ sp, variant = 0, size = 56 }: { sp: Species; variant?: number; size?: number }) {
  const cs = sp.model.colors;
  const main = cs[variant % cs.length];
  const accent: string | undefined = cs.length > 1 ? cs[(variant + 1) % cs.length] : undefined;
  const shape = sp.model.shape;
  const h = { goldfish: 26, ranchu: 28, slender: 14, koi: 16, guppy: 14, betta: 18, angel: 34, disc: 36, arowana: 13, cichlid: 22, piranha: 26, gar: 9, snakehead: 12 }[shape];
  const bodyW = { goldfish: 46, ranchu: 46, slender: 60, koi: 64, guppy: 40, betta: 44, angel: 38, disc: 42, arowana: 70, cichlid: 54, piranha: 50, gar: 78, snakehead: 72 }[shape];
  const tail = sp.model.tail;
  const x0 = 50 - bodyW / 2 + 8;
  const tailPath = tail === 'fork' || tail === 'lyre'
    ? `M${x0} 50 L${x0 - 18} ${50 - h * 0.7} L${x0 - 10} 50 L${x0 - 18} ${50 + h * 0.7} Z`
    : tail === 'round' ? `M${x0} 50 Q${x0 - 24} ${50 - h * 0.8} ${x0 - 22} 50 Q${x0 - 24} ${50 + h * 0.8} ${x0} 50 Z`
    : `M${x0} 50 C${x0 - 14} ${50 - h * 1.1} ${x0 - 30} ${50 - h * 1.2} ${x0 - 26} ${50 - h * 0.2} L${x0 - 22} 50 L${x0 - 26} ${50 + h * 0.2} C${x0 - 30} ${50 + h * 1.2} ${x0 - 14} ${50 + h * 1.1} ${x0} 50 Z`;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden className="fish-glyph">
      <path d={tailPath} fill={accent ?? main} opacity={0.85} />
      {(shape === 'angel' || shape === 'betta') && <path d={`M45 ${50 - h / 2} Q52 ${50 - h * 1.4} 62 ${50 - h / 2.2} Z M45 ${50 + h / 2} Q52 ${50 + h * 1.4} 62 ${50 + h / 2.2} Z`} fill={accent ?? main} opacity={0.8} />}
      <ellipse cx={50 + 4} cy={50} rx={bodyW / 2} ry={h / 2} fill={main} />
      {accent && <ellipse cx={50 + 2} cy={50 - h * 0.12} rx={bodyW / 4} ry={h / 4.5} fill={accent} opacity={0.75} />}
      <ellipse cx={50 + 4} cy={50 + h * 0.18} rx={bodyW / 2.6} ry={h / 6} fill="#fff" opacity={0.18} />
      {shape === 'ranchu' && <circle cx={50 + bodyW / 2 - 4} cy={50 - h / 2 + 4} r={7} fill={accent ?? '#e85a2a'} />}
      <circle cx={50 + bodyW / 2 - 6} cy={50 - h * 0.1} r={2.6} fill="#111" />
      <circle cx={50 + bodyW / 2 - 5.4} cy={50 - h * 0.14} r={0.9} fill="#fff" />
    </svg>
  );
}

export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div>; }
