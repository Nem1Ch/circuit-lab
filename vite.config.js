import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';

// Номер версии сайта: дата сборки + короткий хэш коммита (виден внизу карты).
// По нему легко сравнить, у всех ли одна и та же версия.
function buildVersion() {
  let sha = (process.env.GITHUB_SHA || '').slice(0, 7);
  if (!sha) { try { sha = execSync('git rev-parse --short HEAD').toString().trim(); } catch { sha = 'dev'; } }
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())}-${sha}`;
}

export default defineConfig({
  // ВАЖНО для GitHub Pages: имя репозитория со слэшами.
  // Сайт будет по адресу https://<логин>.github.io/circuit-lab/
  base: process.env.BASE_PATH || '/circuit-lab/',
  define: { __APP_VERSION__: JSON.stringify(buildVersion()) },
  plugins: [
    VitePWA({
      // NO_PWA=1 — сборка для предпросмотра без офлайн-режима
      disable: !!process.env.NO_PWA,
      // Регистрация — вручную в src/update.js: там же проверка обновлений и перезагрузка
      injectRegister: false,
      registerType: 'autoUpdate',
      manifest: {
        name: 'CIRCUIT LAB — цифровая схемотехника',
        short_name: 'CIRCUIT LAB',
        lang: 'ru',
        display: 'standalone',
        theme_color: '#ffffff',
        background_color: '#f6f8fb',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Новая версия сразу берёт управление и удаляет старые файлы из кэша,
        // чтобы у всех игроков был один и тот же сайт
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Видео (mp4) НЕ кэшируем при установке — иначе телефон скачает все ролики сразу
        globPatterns: ['**/*.{js,css,html,svg,png,webp,json}'],
        runtimeCaching: [
          {
            // Отдаём видео из кэша, если игрок нажал «Сохранить офлайн»;
            // rangeRequests нужен, чтобы перемотка работала из кэша
            urlPattern: ({ url }) => url.pathname.endsWith('.mp4'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'videos',
              rangeRequests: true,
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
});
