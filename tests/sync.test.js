import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rebaseProgress } from '../src/merge.js';

const P = (xp, extra = {}) => ({ xp, missions: {}, questions: {}, exams: [], ...extra });

test('синхронизация: админ убрал XP в базе — старая копия в браузере его не возвращает', () => {
  // браузер видел 100000 XP, админ вернул 300; новых действий в браузере нет
  const r = rebaseProgress(P(300), P(100000), P(100000));
  assert.equal(r.xp, 300);
});

test('синхронизация: новый XP из браузера добавляется к значению из базы', () => {
  // браузер видел 100000, набрал ещё 50; в базе уже исправили на 300
  const r = rebaseProgress(P(300), P(100050), P(100000));
  assert.equal(r.xp, 350);
});

test('синхронизация: звёзды, удалённые в базе, не возвращаются; новые — добавляются', () => {
  const base = P(100, { missions: { a: { stars: 2, attempts: 1 } } });
  const local = P(150, { missions: { a: { stars: 2, attempts: 1 }, b: { stars: 1, attempts: 1 } } });
  const server = P(0, { missions: {} });
  const r = rebaseProgress(server, local, base);
  assert.equal(r.missions.a, undefined);
  assert.deepEqual(r.missions.b, { stars: 1, attempts: 1 });
  assert.equal(r.xp, 50);
});

test('синхронизация: новые экзамены из браузера добавляются без дублей', () => {
  const e1 = { date: '2026-11-01', score: 5, total: 10 };
  const e2 = { date: '2026-11-02', score: 7, total: 10 };
  const r = rebaseProgress(P(0, { exams: [e1] }), P(0, { exams: [e1, e2] }), P(0, { exams: [e1] }));
  assert.deepEqual(r.exams, [e1, e2]);
});
