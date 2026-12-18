// Checks that the SQL simulation (di_step_facility) and the TypeScript simulation (stepFacility)
// produce the same numbers for the same world. Called by scripts/test-db.sh while the test DB is up.
import { execFileSync } from 'node:child_process';
import { stepFacility } from '../src/core/sim.ts';
import type { WorldState } from '../src/core/types.ts';

const port = process.env.PGPORT_TEST ?? '54329';
const psql = (sql: string) => execFileSync('psql', ['-h', '/tmp', '-p', port, '-U', 'postgres', '-d', 'postgres', '-tAq', '-c', sql], { encoding: 'utf8' }).trim();
const uid = '11111111-1111-1111-1111-111111111111';

// make the world interesting: dirty water, hungry fish, an extra predator next to small fish
psql(`update public.facilities set waste = 35, cleanliness = 40, oxygen = 38 where user_id = '${uid}' and kind = 'aquarium';
      update public.player_fish set hunger = 75, stress = 50, nutrition = 80, growth_boost_hours = 3 where user_id = '${uid}';
      insert into public.player_fish(user_id, facility_id, species_id, name, size_cm, start_size_cm, hunger)
        select '${uid}', id, 'snakehead', 'Gabus', 40, 40, 60 from public.facilities where user_id = '${uid}' and kind = 'pond';`);
const before: WorldState = JSON.parse(psql(`select public.di_state('${uid}')`));
const ts: WorldState = structuredClone(before);
const t0 = Date.parse('2026-03-01T00:00:00Z');
for (let h = 0; h < 12; h++) {
  const at = new Date(t0 + h * 3600000);
  for (const f of ts.facilities) {
    psql(`select public.di_step_facility('${f.id}', 1.0, '${at.toISOString()}', false)`);
    stepFacility(f, ts.fish.filter((x) => x.facilityId === f.id), 1, at, () => 1);
  }
}
const sql: WorldState = JSON.parse(psql(`select public.di_state('${uid}')`));
let worst = 0, where = '';
const cmp = (a: number, b: number, label: string) => { const d = Math.abs(a - b); if (d > worst) { worst = d; where = label; } };
for (const f of ts.facilities) {
  const g = sql.facilities.find((x) => x.id === f.id)!;
  for (const k of ['waterQuality', 'oxygen', 'temperature', 'waste', 'cleanliness'] as const) cmp(f[k], Number(g[k]), `${f.kind}.${k}`);
}
for (const f of ts.fish) {
  const g = sql.fish.find((x) => x.id === f.id)!;
  for (const k of ['sizeCm', 'health', 'happiness', 'hunger', 'stress', 'energy', 'nutrition', 'ageHours'] as const) cmp(f[k], Number(g[k]), `${f.name}.${k}`);
  if (f.sick !== g.sick) { worst = 999; where = `${f.name}.sick`; }
}
console.log(`parity: max abs difference ${worst.toExponential(2)} at ${where || '-'}`);
if (worst > 1e-6) { console.error('PARITY FAILED'); process.exit(1); }
console.log('parity ok (SQL and TypeScript simulations match)');
