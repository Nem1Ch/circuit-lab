import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkNick, checkPass, normVariants } from '../src/nick.js';
import { mergeProgress } from '../src/merge.js';

test('ник: нормальные имена (RU / KZ / EN) проходят', () => {
  for (const n of ['Elnur', 'Эльнур', 'Әлихан', 'Айгерім', 'Нұрсұлтан', 'Ерасыл 07', 'Dana_Lee', 'Мухтар Аблязов', 'Команда', 'Глеба', 'есік'])
    assert.equal(checkNick(n), null, n);
});

test('ник: мусор и цифры не проходят', () => {
  assert.equal(checkNick('ab'), 'short');
  assert.equal(checkNick('123'), 'letters');
  assert.equal(checkNick('1 2 3'), 'letters');
  assert.equal(checkNick('12a'), 'letters');
  assert.equal(checkNick('ааааа'), 'junk');
  assert.equal(checkNick('<script>'), 'chars');
  assert.equal(checkNick('x'.repeat(21)), 'long');
  assert.equal(checkNick('Admin'), 'reserved');
  assert.equal(checkNick('ГОСТЬ'), 'reserved');
});

test('ник: мат и маскировка (латиница, цифры, повторы) ловятся', () => {
  for (const n of ['Хуйло', 'XyЙ', 'h.u.y', 'сyка', 'Cyka_228', 'fuuuck', 'FUCK', 'pid0r', 'Shit_happens', 'Қотақ', 'qotaq', 'Сігейін'])
    assert.equal(checkNick(n), 'bad', n);
});

test('нормализация: похожие буквы сводятся к одной форме', () => {
  assert.deepEqual(normVariants('Cyкa'), normVariants('сука'));
});

test('пароль: от 4 символов', () => {
  assert.equal(checkPass('123'), 'short');
  assert.equal(checkPass('1234'), null);
});

test('слияние прогресса: звёзды не теряются, экзамены объединяются', () => {
  const guest = { xp: 100, missions: { a: { stars: 2, attempts: 1 } }, questions: { q1: { attempts: 1, lastScore: 1, max: 3 } }, exams: [{ date: 1, score: 5, total: 10 }] };
  const acc = { xp: 150, missions: { a: { stars: 1, attempts: 3 }, b: { stars: 1, attempts: 1 } }, questions: { q1: { attempts: 2, lastScore: 3, max: 3 } }, exams: [{ date: 2, score: 7, total: 10 }] };
  const m = mergeProgress(acc, guest, { guest: true });
  assert.deepEqual(m.missions.a, { stars: 2, attempts: 3 });
  assert.equal(m.missions.b.stars, 1);
  assert.equal(m.questions.q1.attempts, 2);
  assert.equal(m.exams.length, 2);
  // XP гостя добавляется, но звезда за миссию «a», которая была в обоих, не считается дважды
  assert.equal(m.xp, 150 + 100 - 50);
  assert.equal(mergeProgress(acc, acc).xp, 150);
});

test('ник: дополнительный список — ловит новые слова и не трогает обычные имена', () => {
  for (const n of ['Lox', 'хач', 'Гитлер1', 'dolbaeb_kz', 'kkk_boy', 'Ali1488', 'Ит баласы', 'ақымақ', 'Мал']) assert.notEqual(checkNick(n), null, n);
  for (const n of ['Себастьян', 'Глеба', 'Хлебников', 'Котин', 'Semen', 'Kirill', 'Diana', 'Ақмарал', 'Малика', 'Kemal', 'Асель'])
    assert.equal(checkNick(n), null, n);
});
