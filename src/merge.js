// Слияние двух прогрессов (с этого устройства и из аккаунта): ничего не теряем.
const empty = () => ({ xp: 0, missions: {}, questions: {}, exams: [] });

export function isEmptyProgress(p) {
  return !p || (!p.xp && !Object.keys(p.missions || {}).length && !Object.keys(p.questions || {}).length && !(p.exams || []).length);
}

// a — прогресс аккаунта, b — прогресс браузера. guest: b набран без входа,
// тогда его XP прибавляется к XP аккаунта (за вычетом звёзд, которые есть в обоих).
export function mergeProgress(a, b, { guest = false } = {}) {
  a = { ...empty(), ...a }; b = { ...empty(), ...b };
  const missions = { ...a.missions };
  let overlap = 0;
  for (const [id, m] of Object.entries(b.missions)) {
    const x = missions[id];
    if (x) overlap += Math.min(x.stars || 0, m.stars || 0) * 50;
    missions[id] = x ? { ...x, ...m, stars: Math.max(x.stars || 0, m.stars || 0), attempts: Math.max(x.attempts || 0, m.attempts || 0) } : m;
  }
  const questions = { ...a.questions };
  for (const [id, q] of Object.entries(b.questions)) {
    if (!questions[id] || (q.attempts || 0) > (questions[id].attempts || 0)) questions[id] = q;
  }
  const seen = new Set();
  const exams = [...a.exams, ...b.exams]
    .filter(e => { const k = `${e.date}|${e.score}|${e.total}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((x, y) => new Date(x.date) - new Date(y.date)).slice(-20);
  const xp = guest ? Math.max(a.xp, b.xp, a.xp + b.xp - overlap) : Math.max(a.xp, b.xp);
  return { ...a, ...b, xp, missions, questions, exams };
}

// Трёхстороннее слияние для вошедшего игрока: облако — главное.
// server — что сейчас в базе, local — что в этом браузере, base — что этот браузер
// в последний раз получил из базы / отправил в неё. Из local берём только то, что
// изменилось ПОСЛЕ base (новые звёзды, ответы, экзамены, прирост XP). Поэтому если
// админ поменял прогресс в базе, старая копия на ноутбуке его не вернёт обратно.
export function rebaseProgress(server, local, base) {
  server = { ...empty(), ...server }; local = { ...empty(), ...local }; base = { ...empty(), ...base };
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const missions = { ...server.missions };
  for (const [id, m] of Object.entries(local.missions)) {
    if (same(m, base.missions[id])) continue;
    const x = missions[id];
    missions[id] = x ? { ...x, ...m, stars: Math.max(x.stars || 0, m.stars || 0), attempts: Math.max(x.attempts || 0, m.attempts || 0) } : m;
  }
  const questions = { ...server.questions };
  for (const [id, q] of Object.entries(local.questions)) {
    if (same(q, base.questions[id])) continue;
    if (!questions[id] || (q.attempts || 0) >= (questions[id].attempts || 0)) questions[id] = q;
  }
  const key = (e) => `${e.date}|${e.score}|${e.total}`;
  const known = new Set([...base.exams, ...server.exams].map(key));
  const exams = [...server.exams, ...local.exams.filter(e => !known.has(key(e)))]
    .sort((x, y) => new Date(x.date) - new Date(y.date)).slice(-20);
  const gained = Math.max(0, (local.xp || 0) - (base.xp || 0));
  return { ...local, ...server, xp: (server.xp || 0) + gained, missions, questions, exams };
}
