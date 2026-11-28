// Путь к файлу из папки public с учётом base из vite.config.js (нужно для GitHub Pages)
export const asset = (path) => import.meta.env.BASE_URL + path;

export async function loadJSON(path) {
  const res = await fetch(asset(path));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

// Защита от случайного HTML в текстах
export function esc(text) {
  return String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}
