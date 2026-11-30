import { ACCOUNTS_URL, ACCOUNTS_KEY } from './config.js';
import { loadProgress, saveProgress, onProgressSaved, emptyProgress } from './storage.js';
import { mergeProgress, rebaseProgress, isEmptyProgress } from './merge.js';
import { checkNick, checkPass, tidyNick, MAX_PLAYERS } from './nick.js';

// Вход по нику + паролю. Гость играет как раньше (прогресс в браузере);
// после входа каждый сохранённый шаг через пару секунд уходит в облако.
export const accountsOn = Boolean(ACCOUNTS_URL && ACCOUNTS_KEY);

const SESSION = 'cl-account';   // { token, nick } — кто вошёл в этом браузере
const DIRTY = 'cl-unsynced';    // '1' — есть изменения, которые ещё не дошли до облака
const BASE = 'cl-base';         // прогресс, который этот браузер последним видел в облаке

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* приватный режим */ } },
};

export class AccountError extends Error {
  constructor(code, extra = {}) { super(code); this.code = code; Object.assign(this, extra); }
}

export function currentUser() {
  try { const s = JSON.parse(ls.get(SESSION)); return s?.token ? s : null; } catch { return null; }
}

// Состояние синхронизации для значка в шапке: idle | saving | saved | offline
let syncState = 'idle';
export const getSyncState = () => syncState;
function setSync(state) {
  syncState = state;
  window.dispatchEvent(new CustomEvent('account-change'));
}

async function rpc(fn, args = {}, { keepalive = false } = {}) {
  let res;
  try {
    res = await fetch(`${ACCOUNTS_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: ACCOUNTS_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      keepalive,
    });
  } catch {
    throw new AccountError('NETWORK');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new AccountError(res.status === 404 ? 'NOT_READY' : 'SERVER');
  if (data?.error) throw new AccountError(data.error, data);
  return data;
}

const getBase = () => { try { return JSON.parse(ls.get(BASE)); } catch { return null; } };
const setBase = (p) => ls.set(BASE, p == null ? null : JSON.stringify(p));

function startSession({ token, nick }, base) {
  ls.set(SESSION, JSON.stringify({ token, nick }));
  ls.set(DIRTY, null);
  setBase(base);
  setSync('saved');
}

function dropSession() {
  ls.set(SESSION, null);
  ls.set(DIRTY, null);
  setBase(null);
  setSync('idle');
}

export async function register(nick, pass) {
  const reason = checkNick(nick);
  if (reason) throw new AccountError('NICK', { reason });
  if (checkPass(pass)) throw new AccountError('PASS');
  const local = await loadProgress(); // прогресс гостя переезжает в новый аккаунт
  const res = await rpc('cl_register', { p_nick: tidyNick(nick), p_pass: pass, p_progress: local });
  startSession(res, local);
  return { nick: res.nick, moved: !isEmptyProgress(local) };
}

export async function login(nick, pass) {
  if (!tidyNick(nick) || !pass) throw new AccountError('EMPTY');
  const res = await rpc('cl_login', { p_nick: tidyNick(nick), p_pass: pass });
  const local = await loadProgress();
  const moved = !isEmptyProgress(local);
  const merged = moved ? mergeProgress(res.progress, local, { guest: true }) : { ...emptyProgress(), ...res.progress };
  await saveProgress(merged, { silent: true });
  startSession(res, res.progress);
  if (moved) { ls.set(DIRTY, '1'); await sync(); }
  return { nick: res.nick, moved };
}

// Выход: сначала досохраняем, потом очищаем этот браузер (чтобы следующий человек
// за этим компьютером не играл в чужом прогрессе). Всё остаётся в аккаунте.
export async function logout() {
  const user = currentUser();
  if (!user) return;
  if (ls.get(DIRTY)) await flush().catch(() => {});
  rpc('cl_logout', { p_token: user.token }).catch(() => {});
  dropSession();
  await saveProgress(emptyProgress(), { silent: true });
}

// { players, max } — сколько аккаунтов уже есть и сколько можно всего
export async function playersCount() {
  const r = await rpc('cl_stats');
  return { players: r.players, max: r.max || MAX_PLAYERS };
}

// Синхронизация: облако — главное. Берём прогресс из базы; если в этом браузере есть
// ещё не отправленные изменения — добавляем только их (см. rebaseProgress) и отправляем.
// Так правки в базе (например, админ убрал лишний XP) не откатываются старой копией.
let running = null;
function sync(opts) {
  if (running) return running.then(() => sync(opts));
  running = doSync(opts).finally(() => { running = null; });
  return running;
}

async function doSync(opts) {
  const user = currentUser();
  if (!accountsOn || !user) return false;
  const dirty = Boolean(ls.get(DIRTY));
  if (dirty) setSync('saving');
  try {
    const server = { ...emptyProgress(), ...(await rpc('cl_load', { p_token: user.token })).progress };
    const local = await loadProgress();
    const base = getBase();
    let next = server;
    if (dirty) next = base ? rebaseProgress(server, local, base) : mergeProgress(server, local);
    const changed = JSON.stringify(next) !== JSON.stringify(local);
    if (changed) await saveProgress(next, { silent: true });
    if (JSON.stringify(next) !== JSON.stringify(server)) {
      await rpc('cl_save', { p_token: user.token, p_progress: next }, opts);
    }
    setBase(next);
    // за время запроса игрок мог набрать ещё — тогда DIRTY поставит onProgressSaved заново
    if (JSON.stringify(await loadProgress()) === JSON.stringify(next)) ls.set(DIRTY, null);
    setSync(ls.get(DIRTY) ? 'saving' : 'saved');
    if (changed) window.dispatchEvent(new CustomEvent('progress-synced'));
    return changed;
  } catch (err) {
    if (dirty) ls.set(DIRTY, '1');
    if (err.code === 'SESSION') dropSession();
    else setSync('offline');
    return false;
  }
}

export async function flush(opts) {
  if (currentUser()) await sync(opts);
}

let timer = null;
onProgressSaved(() => {
  if (!currentUser()) return;
  ls.set(DIRTY, '1');
  setSync('saving');
  clearTimeout(timer);
  timer = setTimeout(() => flush(), 1500);
});

// При открытии сайта подтягиваем то, что изменилось в аккаунте (другие устройства, правки в базе)
export async function syncOnStart() {
  return sync();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { if (ls.get(DIRTY)) flush(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && ls.get(DIRTY)) { clearTimeout(timer); flush({ keepalive: true }); }
    // вернулись на вкладку — забираем свежий прогресс из облака
    if (document.visibilityState === 'visible' && currentUser()) sync();
  });
}

// Таблица лидеров: топ-50 по XP + своё место, если вошёл
export async function leaderboard() {
  if (currentUser()) await flush().catch(() => {});
  return rpc('cl_leaderboard', { p_token: currentUser()?.token ?? null });
}
