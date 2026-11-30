import { ACCOUNTS_URL, ACCOUNTS_KEY } from './config.js';
import { loadProgress, saveProgress, onProgressSaved, emptyProgress } from './storage.js';
import { mergeProgress, isEmptyProgress } from './merge.js';
import { checkNick, checkPass, tidyNick, MAX_PLAYERS, NICK_MAX } from './nick.js';

// Вход по нику + паролю. Гость играет как раньше (прогресс в браузере);
// после входа каждый сохранённый шаг через пару секунд уходит в облако.
export const accountsOn = Boolean(ACCOUNTS_URL && ACCOUNTS_KEY);

const SESSION = 'cl-account';   // { token, nick } — кто вошёл в этом браузере
const DIRTY = 'cl-unsynced';    // '1' — есть изменения, которые ещё не дошли до облака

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

function startSession({ token, nick }) {
  ls.set(SESSION, JSON.stringify({ token, nick }));
  ls.set(DIRTY, null);
  setSync('saved');
}

function dropSession() {
  ls.set(SESSION, null);
  ls.set(DIRTY, null);
  setSync('idle');
}

export async function register(nick, pass) {
  const reason = checkNick(nick);
  if (reason) throw new AccountError('NICK', { reason });
  if (checkPass(pass)) throw new AccountError('PASS');
  const local = await loadProgress(); // прогресс гостя переезжает в новый аккаунт
  const res = await rpc('cl_register', { p_nick: tidyNick(nick), p_pass: pass, p_progress: local });
  startSession(res);
  return { nick: res.nick, moved: !isEmptyProgress(local) };
}

export async function login(nick, pass) {
  if (!tidyNick(nick) || !pass) throw new AccountError('EMPTY');
  // Слишком длинные имя/пароль не могут быть настоящими — не отправляем их на сервер
  if ([...tidyNick(nick)].length > NICK_MAX) throw new AccountError('NO_USER');
  if (checkPass(pass) === 'long') throw new AccountError('WRONG');
  const res = await rpc('cl_login', { p_nick: tidyNick(nick), p_pass: pass });
  const local = await loadProgress();
  const moved = !isEmptyProgress(local);
  const merged = moved ? mergeProgress(res.progress, local, { guest: true }) : { ...emptyProgress(), ...res.progress };
  await saveProgress(merged, { silent: true });
  startSession(res);
  if (moved) await push(merged);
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

async function push(progress, opts) {
  const user = currentUser();
  if (!user) return;
  setSync('saving');
  try {
    await rpc('cl_save', { p_token: user.token, p_progress: progress }, opts);
    ls.set(DIRTY, null);
    setSync('saved');
  } catch (err) {
    ls.set(DIRTY, '1');
    if (err.code === 'SESSION') { dropSession(); return; }
    setSync('offline');
  }
}

export async function flush(opts) {
  if (currentUser()) await push(await loadProgress(), opts);
}

let timer = null;
onProgressSaved(() => {
  if (!currentUser()) return;
  ls.set(DIRTY, '1');
  setSync('saving');
  clearTimeout(timer);
  timer = setTimeout(() => flush(), 1500);
});

// При открытии сайта подтягиваем то, что сыграно на других устройствах
export async function syncOnStart() {
  const user = currentUser();
  if (!accountsOn || !user) return;
  try {
    const res = await rpc('cl_load', { p_token: user.token });
    const local = await loadProgress();
    const merged = mergeProgress(res.progress, local);
    const changed = JSON.stringify(merged) !== JSON.stringify(local);
    if (changed) await saveProgress(merged, { silent: true });
    if (JSON.stringify(merged) !== JSON.stringify(res.progress) || ls.get(DIRTY)) await push(merged);
    else setSync('saved');
    return changed;
  } catch (err) {
    if (err.code === 'SESSION') dropSession();
    else setSync('offline');
    return false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { if (ls.get(DIRTY)) flush(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && ls.get(DIRTY)) { clearTimeout(timer); flush({ keepalive: true }); }
  });
}

// Таблица лидеров: топ-50 по XP + своё место, если вошёл
export async function leaderboard() {
  if (currentUser()) await flush().catch(() => {});
  return rpc('cl_leaderboard', { p_token: currentUser()?.token ?? null });
}
