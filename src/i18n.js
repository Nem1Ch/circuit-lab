// Два языка интерфейса: русский (ru) и казахский (kk). Видео остаются на русском.
import ru from './i18n/ru.js';
import kk from './i18n/kk.js';

const DICTS = { ru, kk };

function stored() {
  try { return globalThis.localStorage?.getItem('lang'); } catch { return null; }
}

export let lang = stored() === 'kk' ? 'kk' : 'ru';

export function setLang(next) {
  lang = next === 'kk' ? 'kk' : 'ru';
  try { globalThis.localStorage?.setItem('lang', lang); } catch { /* приватный режим */ }
  if (globalThis.document) document.documentElement.lang = lang;
}

// t('built', { done: 3, all: 20 }) → «Собрано 3 из 20»
export function t(key, vars = {}) {
  const s = DICTS[lang][key] ?? ru[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
}

// Наложение перевода на данные: строки заменяются, объекты и массивы сливаются по ключу/индексу,
// null в переводе — «оставить как есть».
export function overlay(base, tr) {
  if (tr === null || tr === undefined) return base;
  if (Array.isArray(base) && Array.isArray(tr)) return base.map((v, i) => overlay(v, tr[i]));
  if (base && typeof base === 'object' && tr && typeof tr === 'object' && !Array.isArray(tr)) {
    const out = { ...base };
    for (const k of Object.keys(tr)) out[k] = overlay(base[k], tr[k]);
    return out;
  }
  return typeof tr === typeof base || base === undefined ? tr : base;
}
