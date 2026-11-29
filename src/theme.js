// Светлая / тёмная тема. Выбор запоминается в браузере; если игрок ещё не выбирал,
// берётся тема системы. Начальная тема ставится скриптом в index.html до загрузки CSS,
// чтобы страница не «мигала» белым.
const KEY = 'theme';

function stored() {
  try { return globalThis.localStorage?.getItem(KEY); } catch { return null; }
}

export function currentTheme() {
  const s = stored();
  if (s === 'dark' || s === 'light') return s;
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b1220' : '#ffffff');
}

export function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(KEY, next); } catch { /* приватный режим */ }
  // плавная смена цветов только в момент переключения
  document.documentElement.classList.add('theme-anim');
  applyTheme(next);
  setTimeout(() => document.documentElement.classList.remove('theme-anim'), 400);
  return next;
}
