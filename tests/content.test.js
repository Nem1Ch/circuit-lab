import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildExam, scoreExam, grade, examPool, EXAM_SIZE, OPTIONS } from '../src/exam.js';

const json = (p) => JSON.parse(readFileSync(new URL('../public/' + p, import.meta.url)));
const questions = json('data/questions.json');
const theory = json('data/theory.json');
const cards = json('data/cards.json');

// Простой воспроизводимый генератор случайных чисел для тестов
const seeded = (s) => () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);

test('экзамен: 10 разных вопросов, у каждого 4 разных варианта и верный среди них', () => {
  for (let seed = 1; seed < 50; seed++) {
    const exam = buildExam(questions, { rng: seeded(seed) });
    assert.equal(exam.length, EXAM_SIZE);
    assert.equal(new Set(exam.map(e => e.id)).size, EXAM_SIZE);
    for (const item of exam) {
      assert.equal(item.options.length, OPTIONS);
      assert.equal(new Set(item.options).size, OPTIONS);
      assert.ok(item.options.includes(item.id));
    }
  }
});

test('экзамен: только вопросы, на которые есть ответ в лекциях', () => {
  const pool = new Set(examPool(questions).map(q => q.id));
  assert.ok(pool.size >= EXAM_SIZE);
  for (let seed = 1; seed < 30; seed++) {
    for (const item of buildExam(questions, { rng: seeded(seed) })) assert.ok(pool.has(item.id));
  }
});

test('экзамен: подсчёт баллов и оценка', () => {
  const exam = buildExam(questions, { rng: seeded(7) });
  const all = Object.fromEntries(exam.map(e => [e.id, e.id]));
  assert.equal(scoreExam(exam, all), EXAM_SIZE);
  assert.equal(scoreExam(exam, {}), 0);
  assert.equal(grade(10), 'excellent');
  assert.equal(grade(7), 'good');
  assert.equal(grade(5), 'pass');
  assert.equal(grade(4), 'fail');
});

test('теория: темы уникальны, миссии и вопросы существуют, слайды на месте', () => {
  const ids = theory.flatMap(s => s.topics.map(t => t.id));
  assert.equal(new Set(ids).size, ids.length);
  const numbers = new Set(questions.map(q => q.number));
  for (const s of theory) for (const t of s.topics) {
    assert.ok(t.title && t.body.length && t.source, t.id);
    for (const n of t.questions || []) assert.ok(numbers.has(n), `${t.id}: вопрос ${n}`);
    if (t.mission) {
      const m = json(`data/missions/${t.mission}.json`);
      if (m.slide) assert.ok(existsSync(new URL('../public/' + m.slide, import.meta.url)), m.slide);
    }
  }
});

test('теория и карточки: казахское наложение совпадает по форме с русским', () => {
  const same = (ru, kk, path) => {
    if (kk === null) return;
    if (Array.isArray(ru)) { assert.ok(Array.isArray(kk) && kk.length === ru.length, path); ru.forEach((v, i) => same(v, kk[i], `${path}[${i}]`)); return; }
    if (ru && typeof ru === 'object') { for (const k of Object.keys(kk)) assert.ok(k in ru, `${path}.${k}`); for (const k of Object.keys(ru)) same(ru[k], kk[k] ?? null, `${path}.${k}`); return; }
    assert.equal(typeof kk, typeof ru, path);
  };
  same(theory, json('data/kk/theory.json'), 'theory');
  same(cards, json('data/kk/cards.json'), 'cards');
});

test('карточки: ссылки на разделы и темы теории верные', () => {
  const topics = new Set(theory.flatMap(s => s.topics.map(t => `${s.id}/${t.id}`)));
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length);
  for (const c of cards) assert.ok(topics.has(`${c.section}/${c.topic}`), c.id);
});
