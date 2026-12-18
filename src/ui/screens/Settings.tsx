import { useEffect, useRef } from 'react';
import { useGame } from '../../state/gameStore';
import type { Settings } from '../../core/types';
import { sfx } from '../../audio/sound';
import { useT } from '../components/common';

export function SettingsScreen() {
  const { t } = useT();
  const settings = useGame((s) => s.settings);
  const setSettings = useGame((s) => s.setSettings);
  const act = useGame((s) => s.act);
  const backendKind = useGame((s) => s.backend?.kind);
  const first = useRef(true);

  // persist settings to the save (debounced) so they follow the account across devices
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const h = setTimeout(() => act({ type: 'saveSettings', settings }), 900);
    return () => clearTimeout(h);
  }, [settings, act]);

  const set = (p: Partial<Settings>) => setSettings(p);
  return (
    <div className="page narrow">
      <h2>{t('nav_settings')}</h2>
      <section className="card stack">
        <div><span className="lbl">{t('graphics')}</span>
          <div className="seg">{(['low', 'medium', 'high', 'ultra'] as const).map((q) => <button key={q} className={settings.quality === q ? 'on' : ''} onClick={() => set({ quality: q })} data-testid={`q-${q}`}>{t(q)}</button>)}</div>
        </div>
        <label><span className="lbl">{t('sound')} {Math.round(settings.sound * 100)}%</span><input type="range" min={0} max={1} step={0.05} value={settings.sound} onChange={(e) => set({ sound: +e.target.value })} onPointerUp={() => sfx('click')} /></label>
        <label><span className="lbl">{t('music')} {Math.round(settings.music * 100)}%</span><input type="range" min={0} max={1} step={0.05} value={settings.music} onChange={(e) => set({ music: +e.target.value })} /></label>
        <label><span className="lbl">{t('camera_speed')} {settings.cameraSpeed.toFixed(1)}×</span><input type="range" min={0.5} max={2} step={0.1} value={settings.cameraSpeed} onChange={(e) => set({ cameraSpeed: +e.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={settings.invertZoom} onChange={(e) => set({ invertZoom: e.target.checked })} /> {t('invert_zoom')}</label>
        <div><span className="lbl">{t('language')}</span>
          <div className="seg"><button className={settings.lang === 'id' ? 'on' : ''} onClick={() => set({ lang: 'id' })}>Bahasa Indonesia</button><button className={settings.lang === 'en' ? 'on' : ''} onClick={() => set({ lang: 'en' })}>English</button></div>
        </div>
      </section>
      <p className="small muted">{backendKind === 'local' ? t('local_note') : t('status_saved')} · v1.0</p>
    </div>
  );
}
