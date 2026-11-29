import { lang, overlay } from './i18n.js';

// Путь к файлу из папки public с учётом base из vite.config.js (нужно для GitHub Pages)
export const asset = (path) => import.meta.env.BASE_URL + path;

export async function loadJSON(path) {
  const res = await fetch(asset(path));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

// Данные с текстом (миссии, зоны, вопросы): на казахском поверх русского файла
// накладывается перевод из public/data/kk/… (схемы и проверки не меняются).
export async function loadData(path) {
  const base = await loadJSON(path);
  if (lang !== 'kk' || !path.startsWith('data/')) return base;
  try {
    return overlay(base, await loadJSON(path.replace(/^data\//, 'data/kk/')));
  } catch {
    return base; // перевода нет — показываем по-русски
  }
}

// Защита от случайного HTML в текстах
export function esc(text) {
  return String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}
