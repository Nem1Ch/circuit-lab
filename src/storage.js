import { t } from './i18n.js';
import { get, set } from 'idb-keyval';

// Весь прогресс — один объект в IndexedDB браузера
const KEY = 'circuitlab-progress-v1';
const empty = () => ({ xp: 0, missions: {}, questions: {}, exams: [] });

export async function loadProgress() {
  return (await get(KEY)) || empty();
}

// Аккаунт (src/account.js) подписывается сюда, чтобы отправлять прогресс в облако
const listeners = new Set();
export const onProgressSaved = (fn) => listeners.add(fn);

export async function saveProgress(progress, { silent = false } = {}) {
  await set(KEY, progress);
  if (!silent) listeners.forEach(fn => fn(progress));
}

export const emptyProgress = empty;

// ★ — собрано с видео, ★★ — собрано самостоятельно
export async function markMission(id, { withVideo }) {
  const p = await loadProgress();
  const m = p.missions[id] || { stars: 0, attempts: 0 };
  m.attempts += 1;
  const stars = withVideo ? 1 : 2;
  if (stars > m.stars) {
    p.xp += (stars - m.stars) * 50;
    m.stars = stars;
  }
  p.missions[id] = m;
  await saveProgress(p);
  return m;
}

// score — сколько пунктов чек-листа игрок отметил, max — сколько всего
export async function markQuestion(id, score, max) {
  const p = await loadProgress();
  const q = p.questions[id] || { attempts: 0 };
  q.attempts += 1;
  q.lastScore = score;
  q.max = max;
  p.questions[id] = q;
  p.xp += score * 5;
  await saveProgress(p);
}

// Пробный экзамен: храним последние 20 попыток; за каждый верный ответ +10 XP
export async function saveExam(result) {
  const p = await loadProgress();
  p.exams = [...(p.exams || []), result].slice(-20);
  p.xp += result.score * 10;
  await saveProgress(p);
}

export function exportProgress(progress) {
  const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `circuitlab-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importProgress(file) {
  const data = JSON.parse(await file.text());
  if (!data || typeof data.missions !== 'object' || typeof data.questions !== 'object') {
    throw new Error(t('notProgressFile'));
  }
  await saveProgress(data);
}
