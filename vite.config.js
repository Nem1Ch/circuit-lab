import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // ВАЖНО для GitHub Pages: имя репозитория со слэшами.
  // Сайт будет по адресу https://<логин>.github.io/circuit-lab/
  base: process.env.BASE_PATH || '/circuit-lab/',
  // NO_PWA=1 — сборка для предпросмотра без офлайн-режима
  plugins: process.env.NO_PWA ? [] : [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'CIRCUIT LAB — цифровая схемотехника',
        short_name: 'CIRCUIT LAB',
        lang: 'ru',
        display: 'standalone',
        theme_color: '#0f1b2d',
        background_color: '#0f1b2d',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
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
