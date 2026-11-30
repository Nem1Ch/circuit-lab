// Обновление сайта у всех игроков.
// Сайт работает офлайн (service worker хранит копию файлов). Без этого модуля
// человек мог неделями видеть старую версию, пока сам не перезагрузит страницу дважды.
// Здесь: регистрируем service worker, регулярно спрашиваем сервер о новой версии
// и, когда она скачана, один раз перезагружаем страницу.
import { registerSW } from 'virtual:pwa-register';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

const CHECK_EVERY = 30 * 60 * 1000; // раз в 30 минут, пока вкладка открыта

export function startUpdates() {
  if (!('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    // registerType: 'autoUpdate' — после активации новой версии страница перезагрузится сама
    onRegisteredSW(url, reg) {
      if (!reg) return;
      const check = () => {
        if (navigator.onLine === false) return;
        reg.update().catch(() => { /* нет сети — проверим позже */ });
      };
      setInterval(check, CHECK_EVERY);
      // телефон: вернулись в приложение/вкладку — сразу проверяем
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    },
  });
}
