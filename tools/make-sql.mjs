// Собирает supabase/setup.sql: таблицы игроков, функции входа/сохранения и тот же
// список запрещённых слов, что в src/nick.js. Запуск: npm run sql
import { writeFileSync } from 'node:fs';
import { BANNED, RESERVED, NICK_MIN, NICK_MAX, PASS_MIN, PASS_MAX, MAX_PLAYERS, LETTERS } from '../src/nick.js';

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const UP = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯӘҒҚҢӨҰҮҺІ';

const sql = `-- CIRCUIT LAB: аккаунты игроков (ник + пароль) и сохранение прогресса.
-- Файл создан командой «npm run sql» из src/nick.js — не правьте его руками.
-- Как применить: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Запускать повторно можно: данные игроков не удаляются.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.cl_players (
  id bigint generated always as identity primary key,
  nick_key text not null unique,
  nick text not null,
  pass_hash text not null,
  progress jsonb not null default '{}'::jsonb,
  failed int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cl_sessions (
  token text primary key,
  player_id bigint not null references public.cl_players(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.cl_banned (word text primary key, whole boolean not null default false);

-- Таблицы закрыты: читать и менять их можно только через функции ниже
alter table public.cl_players enable row level security;
alter table public.cl_sessions enable row level security;
alter table public.cl_banned enable row level security;
revoke all on public.cl_players, public.cl_sessions, public.cl_banned from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
-- В схеме public посторонние не могут создавать свои таблицы и функции
revoke create on schema public from public, anon, authenticated;

truncate public.cl_banned;
insert into public.cl_banned (word, whole) values
${[...BANNED.map(w => `(${q(w)}, false)`), ...RESERVED.map(w => `(${q(w)}, true)`)].join(',\n')}
on conflict (word) do nothing;

-- нижний регистр, не зависящий от настроек базы (кириллица и казахские буквы)
create or replace function public.cl_lower(t text) returns text language sql immutable
set search_path = pg_catalog as $$
  select lower(translate(t, ${q(UP)}, ${q(UP.toLowerCase())}));
$$;

-- та же «очистка», что normVariants() в src/nick.js
create or replace function public.cl_norm(t text, cyr boolean) returns text language sql immutable
set search_path = pg_catalog as $$
  select regexp_replace(regexp_replace(
    translate(translate(translate(public.cl_lower(t), 'әғқңөұүһіё', 'агкноуухие'), '013457@$', 'oieastas'),
      case when cyr then 'aeopcxykmthb' else 'аеорсхукмтнв' end,
      case when cyr then 'аеорсхукмтнв' else 'aeopcxykmthb' end),
    '[^a-zа-я]', '', 'g'), '(.)\\1+', '\\1', 'g');
$$;

-- null — ник подходит, иначе код причины (как checkNick() в src/nick.js)
create or replace function public.cl_nick_error(p_nick text) returns text language plpgsql stable
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare
  n text := regexp_replace(btrim(coalesce(p_nick, '')), '\\s+', ' ', 'g');
  letters text;
begin
  if char_length(n) < ${NICK_MIN} then return 'short'; end if;
  if char_length(n) > ${NICK_MAX} then return 'long'; end if;
  if n !~ ${q(`^[${LETTERS}0-9 _.\\-]+$`)} then return 'chars'; end if;
  letters := regexp_replace(n, ${q(`[^${LETTERS}]`)}, '', 'g');
  if char_length(letters) < 2 then return 'letters'; end if;
  if (select count(distinct c) from regexp_split_to_table(cl_lower(letters), '') c) < 2 then return 'junk'; end if;
  if exists (select 1 from cl_banned where whole and word = cl_lower(n)) then return 'reserved'; end if;
  if exists (select 1 from cl_banned where not whole and (
       case when char_length(cl_norm(word, true)) < 3 or char_length(cl_norm(word, false)) < 3
         then position(cl_lower(word) in cl_lower(n)) > 0
         else position(cl_norm(word, true) in cl_norm(n, true)) > 0 or position(cl_norm(word, false) in cl_norm(n, false)) > 0 end))
    then return 'bad'; end if;
  return null;
end $$;

-- Токен входа — ровно 48 шестнадцатеричных символов (так его создаёт cl_new_session)
create or replace function public.cl_token_ok(p_token text) returns boolean language sql immutable
set search_path = pg_catalog as $$
  select p_token is not null and p_token ~ '^[0-9a-f]{48}$';
$$;

create or replace function public.cl_new_session(p_player bigint) returns text language plpgsql
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare tok text := encode(gen_random_bytes(24), 'hex');
begin
  delete from cl_sessions where player_id = p_player and created_at < now() - interval '365 days';
  insert into cl_sessions (token, player_id) values (tok, p_player);
  return tok;
end $$;

-- Регистрация: ник + пароль; гостевой прогресс сразу кладём в аккаунт.
-- Всего не больше ${MAX_PLAYERS} аккаунтов (лимит в src/nick.js → MAX_PLAYERS).
create or replace function public.cl_register(p_nick text, p_pass text, p_progress jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare
  n text := regexp_replace(btrim(coalesce(p_nick, '')), '\\s+', ' ', 'g');
  err text := cl_nick_error(p_nick);
  pid bigint;
begin
  if err is not null then return jsonb_build_object('error', 'NICK', 'reason', err); end if;
  if char_length(coalesce(p_pass, '')) < ${PASS_MIN} or char_length(p_pass) > ${PASS_MAX} then return jsonb_build_object('error', 'PASS'); end if;
  if p_progress is null or jsonb_typeof(p_progress) <> 'object' then p_progress := '{}'::jsonb; end if;
  if octet_length(p_progress::text) > 262144 then return jsonb_build_object('error', 'TOO_BIG'); end if;
  if exists (select 1 from cl_players where nick_key = cl_lower(n)) then return jsonb_build_object('error', 'TAKEN'); end if;
  -- Лимит аккаунтов: считаем, сколько игроков сейчас в таблице (удалённые освобождают место).
  -- Блокировка нужна, чтобы две одновременные регистрации не проскочили 500-е место вдвоём.
  perform pg_advisory_xact_lock(hashtext('cl_register_limit'));
  if (select count(*) from cl_players) >= ${MAX_PLAYERS} then
    return jsonb_build_object('error', 'FULL', 'max', ${MAX_PLAYERS});
  end if;
  insert into cl_players (nick_key, nick, pass_hash, progress)
    values (cl_lower(n), n, crypt(p_pass, gen_salt('bf')), p_progress) returning id into pid;
  return jsonb_build_object('token', cl_new_session(pid), 'nick', n, 'progress', p_progress);
end $$;

-- Вход: после 5 неверных паролей подряд ник блокируется на 10 минут (защита от подбора)
create or replace function public.cl_login(p_nick text, p_pass text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare p cl_players;
begin
  if char_length(coalesce(p_nick, '')) > 100 then return jsonb_build_object('error', 'NO_USER'); end if;
  if char_length(coalesce(p_pass, '')) > ${PASS_MAX} then return jsonb_build_object('error', 'WRONG'); end if;
  select * into p from cl_players where nick_key = cl_lower(regexp_replace(btrim(coalesce(p_nick, '')), '\\s+', ' ', 'g'));
  if not found then return jsonb_build_object('error', 'NO_USER'); end if;
  if p.locked_until is not null and p.locked_until > now() then
    return jsonb_build_object('error', 'LOCKED', 'minutes', ceil(extract(epoch from p.locked_until - now()) / 60));
  end if;
  if p.pass_hash <> crypt(coalesce(p_pass, ''), p.pass_hash) then
    update cl_players set failed = case when failed + 1 >= 5 then 0 else failed + 1 end,
      locked_until = case when failed + 1 >= 5 then now() + interval '10 minutes' end
      where id = p.id;
    return jsonb_build_object('error', 'WRONG');
  end if;
  update cl_players set failed = 0, locked_until = null where id = p.id;
  return jsonb_build_object('token', cl_new_session(p.id), 'nick', p.nick, 'progress', p.progress);
end $$;

create or replace function public.cl_load(p_token text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare p cl_players;
begin
  if not cl_token_ok(p_token) then return jsonb_build_object('error', 'SESSION'); end if;
  select pl.* into p from cl_sessions s join cl_players pl on pl.id = s.player_id where s.token = p_token;
  if not found then return jsonb_build_object('error', 'SESSION'); end if;
  return jsonb_build_object('nick', p.nick, 'progress', p.progress);
end $$;

create or replace function public.cl_save(p_token text, p_progress jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare pid bigint;
begin
  if not cl_token_ok(p_token) then return jsonb_build_object('error', 'SESSION'); end if;
  select player_id into pid from cl_sessions where token = p_token;
  if not found then return jsonb_build_object('error', 'SESSION'); end if;
  if p_progress is null or jsonb_typeof(p_progress) <> 'object' then return jsonb_build_object('error', 'BAD'); end if;
  if octet_length(p_progress::text) > 262144 then return jsonb_build_object('error', 'TOO_BIG'); end if;
  update cl_players set progress = p_progress, updated_at = now() where id = pid;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cl_logout(p_token text)
returns jsonb language sql security definer
set search_path = pg_catalog, public, extensions, pg_temp as $$
  delete from cl_sessions where cl_token_ok(p_token) and token = p_token;
  select jsonb_build_object('ok', true);
$$;

-- Сколько всего зарегистрировано игроков (показывается на странице аккаунта)
create or replace function public.cl_stats()
returns jsonb language sql security definer
set search_path = pg_catalog, public, extensions, pg_temp as $$
  select jsonb_build_object('players', (select count(*) from cl_players), 'max', ${MAX_PLAYERS});
$$;

-- Таблица лидеров: топ-50 по XP и место игрока (если передан токен)
create or replace function public.cl_leaderboard(p_token text default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare
  me_id bigint;
  result jsonb;
begin
  if cl_token_ok(p_token) then select player_id into me_id from cl_sessions where token = p_token; end if;
  with ranked as (
    select id, nick,
      xp,
      (select count(*) from jsonb_each(case when jsonb_typeof(progress->'missions') = 'object' then progress->'missions' else '{}'::jsonb end) m
        where jsonb_typeof(m.value) = 'object' and jsonb_typeof(m.value->'stars') = 'number' and (m.value->>'stars')::numeric > 0) as missions,
      rank() over (order by xp desc) as place,
      row_number() over (order by xp desc, created_at) as rn
    from (
      -- XP берём только если это обычное число; огромные значения обрезаем,
      -- чтобы испорченный прогресс одного игрока не ломал таблицу для всех
      select id, nick, progress, created_at,
        least(greatest(floor((progress->>'xp')::numeric), 0), 1000000000)::bigint as xp
      from cl_players
      where jsonb_typeof(progress->'xp') = 'number'
    ) p
  )
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_object('nick', nick, 'xp', xp, 'missions', missions, 'place', place, 'me', coalesce(id = me_id, false)) order by rn)
                     from ranked where rn <= 50 and xp > 0), '[]'::jsonb),
    'me', (select jsonb_build_object('nick', nick, 'xp', xp, 'missions', missions, 'place', place) from ranked where id = me_id),
    'players', (select count(*) from cl_players),
    'max', ${MAX_PLAYERS})
  into result;
  return result;
end $$;

-- Сайту (ключ anon / publishable) разрешены только эти функции
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.cl_register(text, text, jsonb), public.cl_login(text, text), public.cl_load(text),
  public.cl_save(text, jsonb), public.cl_logout(text), public.cl_stats(), public.cl_leaderboard(text) to anon, authenticated;
-- Функции, которые появятся в будущем, тоже не будут открыты для сайта сами по себе
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
`;

writeFileSync(new URL('../supabase/setup.sql', import.meta.url), sql);
console.log('supabase/setup.sql обновлён');
