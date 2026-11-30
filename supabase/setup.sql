-- CIRCUIT LAB: аккаунты игроков (ник + пароль) и сохранение прогресса.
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
('хуй', false),
('хуе', false),
('хуё', false),
('хуя', false),
('хуи', false),
('нахуй', false),
('пизд', false),
('ебат', false),
('ебан', false),
('ебал', false),
('ебло', false),
('ебну', false),
('ебуч', false),
('ебёт', false),
('уеб', false),
('уёб', false),
('заеб', false),
('выеб', false),
('долбоеб', false),
('бляд', false),
('блят', false),
('сука', false),
('суки', false),
('сучк', false),
('сучар', false),
('мудак', false),
('мудил', false),
('мудоз', false),
('пидор', false),
('пидар', false),
('пидр', false),
('педик', false),
('педераст', false),
('гандон', false),
('гондон', false),
('шлюх', false),
('залуп', false),
('дроч', false),
('жопа', false),
('говн', false),
('дерьм', false),
('дебил', false),
('чмо', false),
('шалав', false),
('проститут', false),
('секс', false),
('порн', false),
('huy', false),
('huj', false),
('xuy', false),
('xyu', false),
('nahui', false),
('pizd', false),
('pzdc', false),
('ebat', false),
('eban', false),
('ebal', false),
('yeban', false),
('yebat', false),
('ebla', false),
('blyat', false),
('bliat', false),
('suka', false),
('pidor', false),
('pidar', false),
('mudak', false),
('gandon', false),
('zalup', false),
('shluh', false),
('shlyuh', false),
('zhopa', false),
('jopa', false),
('dolboeb', false),
('debil', false),
('сігейін', false),
('сігем', false),
('сіктір', false),
('сікті', false),
('сігіп', false),
('сікейін', false),
('қотақ', false),
('қутақ', false),
('жәлеп', false),
('жалап', false),
('көтіңе', false),
('амыңды', false),
('шешеңді', false),
('шешеңнің', false),
('иттіңбаласы', false),
('sigeyin', false),
('sigeiin', false),
('sikeyin', false),
('siktir', false),
('kotak', false),
('qotaq', false),
('jalap', false),
('zhalap', false),
('sheshendi', false),
('fuck', false),
('fuk', false),
('fck', false),
('shit', false),
('bitch', false),
('cunt', false),
('dick', false),
('cock', false),
('pussy', false),
('whore', false),
('slut', false),
('nigg', false),
('nigga', false),
('faggot', false),
('asshole', false),
('bastard', false),
('porn', false),
('sex', false),
('nazi', false),
('hitler', false),
('rape', false),
('penis', false),
('vagina', false),
('dildo', false),
('boobs', false),
('tits', false),
('1488', false),
('akendi', false),
('akennin', false),
('amyndy', false),
('asshat', false),
('biatch', false),
('bljad', false),
('blowjob', false),
('blyad', false),
('bollock', false),
('clit', false),
('cocksuck', false),
('cumshot', false),
('dalbaeb', false),
('dolbaeb', false),
('dumbass', false),
('fuq', false),
('fvck', false),
('gnida', false),
('gomik', false),
('gondon', false),
('handjob', false),
('hentai', false),
('horny', false),
('huesos', false),
('huilo', false),
('incest', false),
('itbalasy', false),
('itinbalasy', false),
('ittinbalasy', false),
('jackass', false),
('jezokshe', false),
('jizz', false),
('kanshyk', false),
('kike', false),
('killyourself', false),
('kkk', false),
('kotindi', false),
('kotine', false),
('kutak', false),
('malghun', false),
('malgun', false),
('masturbat', false),
('milf', false),
('motherfuck', false),
('mraz', false),
('nahuj', false),
('nahuy', false),
('naxui', false),
('naxuy', false),
('nude', false),
('orgasm', false),
('pedophil', false),
('phuck', false),
('qanshyq', false),
('qutaq', false),
('retard', false),
('scrotum', false),
('shalav', false),
('sheshennin', false),
('siegheil', false),
('sigem', false),
('sikti', false),
('skank', false),
('suchk', false),
('testicl', false),
('tranny', false),
('twat', false),
('ublyud', false),
('uebok', false),
('wanker', false),
('xuesos', false),
('zaeb', false),
('zhezokshe', false),
('әкеңді', false),
('әкеңе', false),
('әкеңнің', false),
('амынды', false),
('въеб', false),
('гитлер', false),
('гнида', false),
('гомик', false),
('далбаеб', false),
('долбаеб', false),
('долбоёб', false),
('ёбан', false),
('ебаш', false),
('ебыр', false),
('ёбыр', false),
('жалаб', false),
('жезокше', false),
('жезөкше', false),
('жоп', false),
('зигхайл', false),
('итбалас', false),
('иттинбаласы', false),
('каншык', false),
('қаншық', false),
('кацап', false),
('қотағ', false),
('котак', false),
('көтіңді', false),
('котине', false),
('қутағ', false),
('кутак', false),
('лошар', false),
('малғұн', false),
('минет', false),
('мраз', false),
('мудач', false),
('наеб', false),
('нахер', false),
('нацист', false),
('нигер', false),
('отсос', false),
('отъеб', false),
('педофил', false),
('пздц', false),
('писька', false),
('писюн', false),
('подъеб', false),
('похер', false),
('проеб', false),
('разъеб', false),
('сдохни', false),
('сигейин', false),
('сигем', false),
('сігер', false),
('сігіл', false),
('сикейин', false),
('сикти', false),
('сиктир', false),
('сиськ', false),
('съеб', false),
('трахат', false),
('трахну', false),
('убейся', false),
('ублюд', false),
('урод', false),
('фашист', false),
('херня', false),
('хую', false),
('шешенди', false),
('шешеңе', false),
('шешеннин', false),
('admin', true),
('administrator', true),
('админ', true),
('администратор', true),
('moderator', true),
('модератор', true),
('root', true),
('system', true),
('система', true),
('claude', true),
('circuitlab', true),
('circuit lab', true),
('support', true),
('поддержка', true),
('guest', true),
('гость', true),
('қонақ', true),
('user', true),
('юзер', true),
('пользователь', true),
('player', true),
('игрок', true),
('ойыншы', true),
('test', true),
('тест', true),
('name', true),
('имя', true),
('аты', true),
('nick', true),
('ник', true),
('nickname', true),
('никнейм', true),
('login', true),
('логин', true),
('null', true),
('undefined', true),
('qwerty', true),
('йцукен', true),
('asdf', true),
('фыва', true),
('abc', true),
('абв', true),
('aaa', true),
('ааа', true),
('xxx', true),
('ххх', true),
('akmak', true),
('akymak', true),
('anal', true),
('anus', true),
('aqymaq', true),
('arse', true),
('ass', true),
('blya', true),
('boner', true),
('boq', true),
('chink', true),
('chmo', true),
('churka', true),
('coon', true),
('cum', true),
('daun', true),
('donghyz', true),
('donyz', true),
('dyke', true),
('esek', true),
('eshak', true),
('eshek', true),
('esuas', true),
('fag', true),
('hach', true),
('heil', true),
('hoe', true),
('hohol', true),
('homo', true),
('hui', true),
('ishak', true),
('isis', true),
('kys', true),
('loh', true),
('lox', true),
('mal', true),
('manda', true),
('mankurt', true),
('mf', true),
('negr', true),
('negro', true),
('onbagan', true),
('ongbagan', true),
('paedo', true),
('pedik', true),
('pedo', true),
('prick', true),
('shoshka', true),
('shoshqa', true),
('sik', true),
('sosi', true),
('spic', true),
('stfu', true),
('wank', true),
('wtf', true),
('zhid', true),
('акмак', true),
('ақмақ', true),
('акымак', true),
('ақымақ', true),
('албасты', true),
('амың', true),
('бля', true),
('боқ', true),
('даун', true),
('доныз', true),
('доңыз', true),
('ёба', true),
('ёбн', true),
('елда', true),
('есек', true),
('есуас', true),
('ешак', true),
('ешек', true),
('жид', true),
('ит', true),
('ишак', true),
('көт', true),
('көтін', true),
('лох', true),
('мал', true),
('мәңгүрт', true),
('манда', true),
('мисыз', true),
('москаль', true),
('негр', true),
('оңбаған', true),
('путана', true),
('сік', true),
('соси', true),
('хач', true),
('хер', true),
('хохол', true),
('хули', true),
('член', true),
('чурка', true),
('шошка', true),
('шошқа', true)
on conflict (word) do nothing;

-- нижний регистр, не зависящий от настроек базы (кириллица и казахские буквы)
create or replace function public.cl_lower(t text) returns text language sql immutable
set search_path = pg_catalog as $$
  select lower(translate(t, 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯӘҒҚҢӨҰҮҺІ', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюяәғқңөұүһі'));
$$;

-- та же «очистка», что normVariants() в src/nick.js
create or replace function public.cl_norm(t text, cyr boolean) returns text language sql immutable
set search_path = pg_catalog as $$
  select regexp_replace(regexp_replace(
    translate(translate(translate(public.cl_lower(t), 'әғқңөұүһіё', 'агкноуухие'), '013457@$', 'oieastas'),
      case when cyr then 'aeopcxykmthb' else 'аеорсхукмтнв' end,
      case when cyr then 'аеорсхукмтнв' else 'aeopcxykmthb' end),
    '[^a-zа-я]', '', 'g'), '(.)\1+', '\1', 'g');
$$;

-- null — ник подходит, иначе код причины (как checkNick() в src/nick.js)
create or replace function public.cl_nick_error(p_nick text) returns text language plpgsql stable
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare
  n text := regexp_replace(btrim(coalesce(p_nick, '')), '\s+', ' ', 'g');
  letters text;
begin
  if char_length(n) < 3 then return 'short'; end if;
  if char_length(n) > 20 then return 'long'; end if;
  if n !~ '^[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі0-9 _.\-]+$' then return 'chars'; end if;
  letters := regexp_replace(n, '[^A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]', '', 'g');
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
-- Всего не больше 500 аккаунтов (лимит в src/nick.js → MAX_PLAYERS).
create or replace function public.cl_register(p_nick text, p_pass text, p_progress jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, extensions, pg_temp as $$
declare
  n text := regexp_replace(btrim(coalesce(p_nick, '')), '\s+', ' ', 'g');
  err text := cl_nick_error(p_nick);
  pid bigint;
begin
  if err is not null then return jsonb_build_object('error', 'NICK', 'reason', err); end if;
  if char_length(coalesce(p_pass, '')) < 4 or char_length(p_pass) > 64 then return jsonb_build_object('error', 'PASS'); end if;
  if p_progress is null or jsonb_typeof(p_progress) <> 'object' then p_progress := '{}'::jsonb; end if;
  if octet_length(p_progress::text) > 262144 then return jsonb_build_object('error', 'TOO_BIG'); end if;
  if exists (select 1 from cl_players where nick_key = cl_lower(n)) then return jsonb_build_object('error', 'TAKEN'); end if;
  -- Лимит аккаунтов: считаем, сколько игроков сейчас в таблице (удалённые освобождают место).
  -- Блокировка нужна, чтобы две одновременные регистрации не проскочили 500-е место вдвоём.
  perform pg_advisory_xact_lock(hashtext('cl_register_limit'));
  if (select count(*) from cl_players) >= 500 then
    return jsonb_build_object('error', 'FULL', 'max', 500);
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
  if char_length(coalesce(p_pass, '')) > 64 then return jsonb_build_object('error', 'WRONG'); end if;
  select * into p from cl_players where nick_key = cl_lower(regexp_replace(btrim(coalesce(p_nick, '')), '\s+', ' ', 'g'));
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
  select jsonb_build_object('players', (select count(*) from cl_players), 'max', 500);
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
    'max', 500)
  into result;
  return result;
end $$;

-- Сайту (ключ anon / publishable) разрешены только эти функции
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.cl_register(text, text, jsonb), public.cl_login(text, text), public.cl_load(text),
  public.cl_save(text, jsonb), public.cl_logout(text), public.cl_stats(), public.cl_leaderboard(text) to anon, authenticated;
-- Функции, которые появятся в будущем, тоже не будут открыты для сайта сами по себе
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
