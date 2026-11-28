// Проверка: каждый эталон «как на скрине» проходит свою миссию (работает и совпадает с рисунком)
import { readFileSync, readdirSync } from 'node:fs';
import { checkMission, explainError } from '../src/sim/check.js';
let bad = 0;
for (const f of readdirSync('public/data/missions')) {
  const m = JSON.parse(readFileSync(`public/data/missions/${f}`, 'utf8'));
  if (!m.layout) continue;
  const ref = JSON.parse(readFileSync(`public/${m.reference}`, 'utf8'));
  const r = checkMission(ref, m);
  if (r.status !== 'correct') { bad++; console.log(f, r.status, r.status === 'wrong' ? explainError(r, m.check) : JSON.stringify(r.problems || r.diffs).slice(0, 300)); }
  else console.log(f, 'ok');
}
process.exit(bad ? 1 : 0);
