# CIRCUIT LAB — стартовый проект

Рабочий прототип: карта зон, конструктор схем, симулятор, кнопка «Проверить схему»,
эталон после правильной сборки, видео-гид с главами, устный тренажёр, прогресс в IndexedDB, PWA.
Подробная инструкция — в документе «CIRCUIT LAB — План реализации».

## Запуск
    npm install
    npm run dev        # http://localhost:5173/circuit-lab/
    npm test           # проверка симулятора и всех эталонов
    npm run build      # готовый сайт в папке dist

## Куда класть свои материалы
- public/video/      — сжатые видео (tools/compress_videos.py) и субтитры .vtt
- public/img/screens — скриншоты в WebP (tools/prepare_images.py screens)
- public/icons/      — иконки (tools/prepare_images.py icons)
- public/data/       — зоны, миссии, вопросы (tools/csv_to_questions.py)
- public/circuits/   — эталонные схемы миссий

Демо-видео в public/video — заглушка, замени её своим роликом.

## Аккаунты (ник + пароль)

- Прогресс гостя хранится в браузере. После входа он синхронизируется с базой Supabase
  (адрес и публичный ключ — `src/config.js`; секретный ключ в сайт не кладём).
- База создаётся файлом `supabase/setup.sql` (Supabase → SQL Editor → Run). Файл генерируется
  командой `npm run sql` из `src/nick.js`: там список запрещённых слов и правила ников.
  Поменяли список — пересоберите и снова запустите SQL (данные игроков не удаляются).
- Таблицы закрыты RLS, сайт вызывает только функции `cl_register / cl_login / cl_load / cl_save / cl_logout / cl_stats`.
  После 5 неверных паролей ник блокируется на 10 минут.
