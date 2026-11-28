import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, readLeds, newState } from '../src/sim/simulator.js';
import { checkMission, explainError, structuralCheck } from '../src/sim/check.js';
import { isStepDone, currentStep } from '../src/sim/steps.js';

const io = [
  { id: 'A', type: 'SWITCH' }, { id: 'B', type: 'SWITCH' }, { id: 'Y', type: 'LED' },
];
const xorMission = { check: { type: 'truthTable', inputs: ['A', 'B'], outputs: ['Y'],
  expected: { '00': '0', '01': '1', '10': '1', '11': '0' } } };

// Y = A·¬B + ¬A·B
const xorGood = { components: [...io,
  { id: 'n1', type: 'NOT' }, { id: 'n2', type: 'NOT' },
  { id: 'a1', type: 'AND' }, { id: 'a2', type: 'AND' }, { id: 'o1', type: 'OR' }],
  wires: [
    { from: 'A.out0', to: 'n1.in0' }, { from: 'B.out0', to: 'n2.in0' },
    { from: 'A.out0', to: 'a1.in0' }, { from: 'n2.out0', to: 'a1.in1' },
    { from: 'n1.out0', to: 'a2.in0' }, { from: 'B.out0', to: 'a2.in1' },
    { from: 'a1.out0', to: 'o1.in0' }, { from: 'a2.out0', to: 'o1.in1' },
    { from: 'o1.out0', to: 'Y.in0' } ] };

test('правильный XOR принимается', () => {
  assert.equal(checkMission(xorGood, xorMission).status, 'correct');
});

test('XOR с перепутанными проводами отклоняется с понятным текстом', () => {
  const bad = structuredClone(xorGood);
  bad.wires[5] = { from: 'A.out0', to: 'a2.in1' };  // на второй AND вместо B подали A
  const r = checkMission(bad, xorMission);
  assert.equal(r.status, 'wrong');
  assert.equal(r.row, '01');
  assert.match(explainError(r, xorMission.check), /при A=0, B=1 ожидается Y=1, у тебя Y=0/);
});

test('XOR только из NAND тоже засчитывается (сравнение по поведению)', () => {
  const nandXor = { components: [...io,
    { id: 'g1', type: 'NAND' }, { id: 'g2', type: 'NAND' }, { id: 'g3', type: 'NAND' }, { id: 'g4', type: 'NAND' }],
    wires: [
      { from: 'A.out0', to: 'g1.in0' }, { from: 'B.out0', to: 'g1.in1' },
      { from: 'A.out0', to: 'g2.in0' }, { from: 'g1.out0', to: 'g2.in1' },
      { from: 'g1.out0', to: 'g3.in0' }, { from: 'B.out0', to: 'g3.in1' },
      { from: 'g2.out0', to: 'g4.in0' }, { from: 'g3.out0', to: 'g4.in1' },
      { from: 'g4.out0', to: 'Y.in0' } ] };
  assert.equal(checkMission(nandXor, xorMission).status, 'correct');
});

test('незаконченная схема: не подключён выход', () => {
  const part = structuredClone(xorGood);
  part.wires.pop();
  const r = checkMission(part, xorMission);
  assert.equal(r.status, 'incomplete');
  assert.ok(r.problems.some(p => p.pin === 'Y.in0'));
});

test('два провода на один вход — ошибка структуры', () => {
  const dbl = structuredClone(xorGood);
  dbl.wires.push({ from: 'B.out0', to: 'Y.in0' });
  assert.ok(structuralCheck(dbl).some(p => p.text.includes('два провода')));
});

test('кольцо из NOT распознаётся как нестабильное', () => {
  const ring = { components: [{ id: 'n', type: 'NOT' }, { id: 'Y', type: 'LED' }],
    wires: [{ from: 'n.out0', to: 'n.in0' }, { from: 'n.out0', to: 'Y.in0' }] };
  assert.equal(simulate(ring, {}).stable, false);
});

test('RS-защёлка на NOR помнит состояние', () => {
  const rs = { components: [
    { id: 'S', type: 'SWITCH' }, { id: 'R', type: 'SWITCH' },
    { id: 'g1', type: 'NOR' }, { id: 'g2', type: 'NOR' }, { id: 'Q', type: 'LED' }],
    wires: [
      { from: 'R.out0', to: 'g1.in0' }, { from: 'g2.out0', to: 'g1.in1' },
      { from: 'S.out0', to: 'g2.in0' }, { from: 'g1.out0', to: 'g2.in1' },
      { from: 'g1.out0', to: 'Q.in0' } ] };
  const st = newState();
  const q = src => readLeds(rs, simulate(rs, src, st).pins).Q;
  assert.equal(q({ S: 1, R: 0 }), 1); // установка
  assert.equal(q({ S: 0, R: 0 }), 1); // хранение
  assert.equal(q({ S: 0, R: 1 }), 0); // сброс
  assert.equal(q({ S: 0, R: 0 }), 0); // хранение
});

const counterMission = { check: { type: 'sequence', clock: 'CLK', outputs: ['Q2', 'Q1', 'Q0'], start: '000',
  steps: ['001', '010', '011', '100', '101', '110', '111', '000'].map(e => ({ expect: e })) } };
const leds = [{ id: 'Q0', type: 'LED' }, { id: 'Q1', type: 'LED' }, { id: 'Q2', type: 'LED' }];

test('синхронный счётчик M=8 на T-триггерах', () => {
  const c = { components: [{ id: 'CLK', type: 'CLOCK' }, { id: 'H', type: 'HIGH' },
    { id: 't0', type: 'TFF' }, { id: 't1', type: 'TFF' }, { id: 't2', type: 'TFF' }, { id: 'a', type: 'AND' }, ...leds],
    wires: [
      { from: 'H.out0', to: 't0.in0' }, { from: 'CLK.out0', to: 't0.in1' },
      { from: 't0.out0', to: 't1.in0' }, { from: 'CLK.out0', to: 't1.in1' },
      { from: 't0.out0', to: 'a.in0' }, { from: 't1.out0', to: 'a.in1' },
      { from: 'a.out0', to: 't2.in0' }, { from: 'CLK.out0', to: 't2.in1' },
      { from: 't0.out0', to: 'Q0.in0' }, { from: 't1.out0', to: 'Q1.in0' }, { from: 't2.out0', to: 'Q2.in0' } ] };
  assert.equal(checkMission(c, counterMission).status, 'correct');
});

test('асинхронный (пульсирующий) счётчик M=8', () => {
  const c = { components: [{ id: 'CLK', type: 'CLOCK' }, { id: 'H', type: 'HIGH' },
    { id: 't0', type: 'TFF' }, { id: 't1', type: 'TFF' }, { id: 't2', type: 'TFF' }, ...leds],
    wires: [
      { from: 'H.out0', to: 't0.in0' }, { from: 'CLK.out0', to: 't0.in1' },
      { from: 'H.out0', to: 't1.in0' }, { from: 't0.out1', to: 't1.in1' }, // такт от /Q предыдущего
      { from: 'H.out0', to: 't2.in0' }, { from: 't1.out1', to: 't2.in1' },
      { from: 't0.out0', to: 'Q0.in0' }, { from: 't1.out0', to: 'Q1.in0' }, { from: 't2.out0', to: 'Q2.in0' } ] };
  assert.equal(checkMission(c, counterMission).status, 'correct');
});

test('неверный счётчик отклоняется на нужном такте', () => {
  const c = { components: [{ id: 'CLK', type: 'CLOCK' }, { id: 'H', type: 'HIGH' },
    { id: 't0', type: 'TFF' }, { id: 't1', type: 'TFF' }, { id: 't2', type: 'TFF' }, ...leds],
    wires: [ // ошибка: все триггеры тактируются общим CLK с T=1
      { from: 'H.out0', to: 't0.in0' }, { from: 'CLK.out0', to: 't0.in1' },
      { from: 'H.out0', to: 't1.in0' }, { from: 'CLK.out0', to: 't1.in1' },
      { from: 'H.out0', to: 't2.in0' }, { from: 'CLK.out0', to: 't2.in1' },
      { from: 't0.out0', to: 'Q0.in0' }, { from: 't1.out0', to: 'Q1.in0' }, { from: 't2.out0', to: 'Q2.in0' } ] };
  const r = checkMission(c, counterMission);
  assert.equal(r.status, 'wrong');
  assert.equal(r.step, 1);
  assert.equal(r.got, '111');
});

test('JK и D-триггеры по таблице переходов', () => {
  const c = { components: [{ id: 'J', type: 'SWITCH' }, { id: 'K', type: 'SWITCH' }, { id: 'D', type: 'SWITCH' },
    { id: 'CLK', type: 'CLOCK' }, { id: 'jk', type: 'JKFF' }, { id: 'd', type: 'DFF' },
    { id: 'QJ', type: 'LED' }, { id: 'QD', type: 'LED' }],
    wires: [
      { from: 'J.out0', to: 'jk.in0' }, { from: 'K.out0', to: 'jk.in1' }, { from: 'CLK.out0', to: 'jk.in2' },
      { from: 'D.out0', to: 'd.in0' }, { from: 'CLK.out0', to: 'd.in1' },
      { from: 'jk.out0', to: 'QJ.in0' }, { from: 'd.out0', to: 'QD.in0' } ] };
  const m = { check: { type: 'sequence', clock: 'CLK', outputs: ['QJ', 'QD'], start: '00', steps: [
    { set: { J: 1, K: 0, D: 1 }, expect: '11' },  // установка / D=1
    { set: { J: 0, K: 0, D: 0 }, expect: '10' },  // хранение / D=0
    { set: { J: 1, K: 1, D: 1 }, expect: '01' },  // переключение
    { set: { J: 1, K: 1, D: 1 }, expect: '11' },  // переключение
    { set: { J: 0, K: 1, D: 0 }, expect: '00' },  // сброс
  ] } };
  assert.equal(checkMission(c, m).status, 'correct');
});

test('шаги видео: определение текущего шага', () => {
  const chapters = [
    { step: 1, start: 0, doneWhen: { components: { not: 2, and: 2 } } },
    { step: 2, start: 20, doneWhen: { minWires: 6 } },
    { step: 3, start: 45, doneWhen: { outputConnected: 'Y' } },
    { step: 4, start: 70 } ];
  const empty = { components: [...io], wires: [] };
  assert.equal(currentStep(empty, chapters).step, 1);
  assert.equal(currentStep(xorGood, chapters).step, 4);
  const noOut = structuredClone(xorGood); noOut.wires.pop();
  assert.equal(currentStep(noOut, chapters).step, 3);
  assert.equal(isStepDone(xorGood, chapters[1].doneWhen), true);
});

// Каждая эталонная схема должна проходить проверку своей миссии.
// Добавил новую миссию — этот тест сразу скажет, если в эталоне ошибка.
test('все эталоны проходят свои миссии', () => {
  const dir = 'public/data/missions';
  for (const file of readdirSync(dir)) {
    const mission = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8'));
    const ref = JSON.parse(readFileSync(`public/${mission.reference}`, 'utf8'));
    assert.equal(checkMission(ref, mission).status, 'correct', file);
  }
});

// ---------- Зона Memory Lab: триггеры ----------
const loadMission = (id) => JSON.parse(readFileSync(`public/data/missions/${id}.json`, 'utf8'));
const loadRef = (m) => JSON.parse(readFileSync(`public/${m.reference}`, 'utf8'));

test('RS на ИЛИ-НЕ без перекрёстной связи отклоняется с понятным шагом', () => {
  const m = loadMission('m_rs_async');
  const bad = loadRef(m);
  bad.wires = bad.wires.map(w => (w.to === 'nor_g1.in1' ? { from: 'S.out0', to: 'nor_g1.in1' } : w));
  const r = checkMission(bad, m);
  assert.equal(r.status, 'wrong');
  assert.match(explainError(r, m.check), /на шаге \d+ \(.*\) ожидается Q=., \/Q=./);
});

test('JK на И-НЕ: при J=K=C=1 — гонка (схема не успокаивается)', () => {
  const m = loadMission('m_jk_trigger');
  const ref = loadRef(m);
  const st = newState();
  simulate(ref, { C: 1, J: 0, K: 1 }, st);
  simulate(ref, { C: 0, J: 0, K: 0 }, st);
  assert.equal(simulate(ref, { C: 1, J: 1, K: 1 }, st).stable, false);
});

test('JK: перепутаны обратные связи — проверка ловит', () => {
  const m = loadMission('m_jk_trigger');
  const bad = loadRef(m);
  bad.wires = bad.wires.map(w => w.to === 'nand3_n1.in0' ? { from: 'nand_g3.out0', to: 'nand3_n1.in0' }
    : w.to === 'nand3_n2.in2' ? { from: 'nand_g4.out0', to: 'nand3_n2.in2' } : w);
  assert.notEqual(checkMission(bad, m).status, 'correct');
});

test('T-триггер с входом T: решение на D + XOR тоже засчитывается', () => {
  const m = loadMission('m_t_from_jk');
  const c = { components: [...m.fixed, { id: 'd', type: 'DFF' }, { id: 'x', type: 'XOR' }],
    wires: [
      { from: 'T.out0', to: 'x.in0' }, { from: 'd.out0', to: 'x.in1' },
      { from: 'x.out0', to: 'd.in0' }, { from: 'C.out0', to: 'd.in1' },
      { from: 'd.out0', to: 'Q.in0' }, { from: 'd.out1', to: '/Q.in0' } ] };
  assert.equal(checkMission(c, m).status, 'correct');
});

test('D-триггер без инвертора (R = D) отклоняется', () => {
  const m = loadMission('m_d_trigger');
  const bad = loadRef(m);
  bad.wires = bad.wires.map(w => (w.to === 'nand_g3.in0' ? { from: 'D.out0', to: 'nand_g3.in0' } : w));
  bad.components = bad.components.filter(c => c.id !== 'not_inv');
  bad.wires = bad.wires.filter(w => !w.to.startsWith('not_inv.'));
  assert.equal(checkMission(bad, m).status, 'wrong');
});
