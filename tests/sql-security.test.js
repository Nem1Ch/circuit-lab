import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Защита базы от SQL-инъекций: проверяем supabase/setup.sql, чтобы случайная правка
// генератора (tools/make-sql.mjs) не открыла дыру.
const sql = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8');
const code = sql.replace(/^\s*--.*$/gm, '');
const functions = [...code.matchAll(/create or replace function public\.(\w+)\(([\s\S]*?)\$\$([\s\S]*?)\$\$/g)]
  .map(m => ({ name: m[1], head: m[2], body: m[3] }));

test('sql: нет динамического SQL (EXECUTE / format) — ввод игрока никогда не склеивается в запрос', () => {
  assert.ok(functions.length >= 10);
  for (const f of functions) {
    assert.doesNotMatch(f.body, /\bexecute\b/i, f.name);
    assert.doesNotMatch(f.body, /\bformat\s*\(/i, f.name);
    assert.doesNotMatch(f.body, /\|\|/, `${f.name}: склейка строк`);
  }
});

test('sql: у каждой функции зафиксирован search_path', () => {
  for (const f of functions) assert.match(f.head, /set search_path = pg_catalog/, f.name);
  for (const f of functions.filter(f => /security definer/.test(f.head)))
    assert.match(f.head, /pg_temp/, `${f.name}: pg_temp должен идти последним`);
});

test('sql: таблицы закрыты, сайту открыты только нужные функции', () => {
  for (const t of ['cl_players', 'cl_sessions', 'cl_banned'])
    assert.match(code, new RegExp(`alter table public\\.${t} enable row level security`));
  assert.match(code, /revoke all on public\.cl_players, public\.cl_sessions, public\.cl_banned from public, anon, authenticated/);
  assert.match(code, /revoke execute on all functions in schema public from public, anon, authenticated/);
  assert.match(code, /revoke create on schema public/);
  assert.doesNotMatch(code, /create policy/i);
  const granted = [...code.matchAll(/grant execute on function ([\s\S]*?) to anon/g)]
    .flatMap(m => [...m[1].matchAll(/public\.(\w+)\(/g)].map(x => x[1])).sort();
  assert.deepEqual(granted, ['cl_leaderboard', 'cl_load', 'cl_login', 'cl_logout', 'cl_register', 'cl_save', 'cl_stats']);
  assert.doesNotMatch(code, /grant (all|select|insert|update|delete)[^;]* on (table )?public\.cl_/i);
});
