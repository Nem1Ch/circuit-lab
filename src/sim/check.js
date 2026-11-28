import { GATES } from './gates.js';
import { simulate, readLeds, newState } from './simulator.js';

// 1. Структурная проверка: всё ли подключено
// open — выводы, которые на скрине оставлены свободными (например, «slotId.in2»)
export function structuralCheck(circuit, open = []) {
  const problems = [];
  const seenInputs = new Set();
  const usedOutputs = new Set();

  for (const w of circuit.wires) {
    if (seenInputs.has(w.to)) problems.push({ pin: w.to, text: 'К одному входу подключено два провода' });
    seenInputs.add(w.to);
    usedOutputs.add(w.from);
  }
  for (const comp of circuit.components) {
    const gate = GATES[comp.type];
    for (let k = 0; k < gate.inputs; k++) {
      const pin = `${comp.id}.in${k}`;
      if (comp.slot && open.includes(`${comp.slot}.in${k}`)) continue;
      if (!seenInputs.has(pin)) {
        problems.push({ pin, text: comp.type === 'LED'
          ? `Выход ${comp.id} ни к чему не подключён`
          : `У элемента ${comp.type} не подключён вход ${gate.pins ? gate.pins[k] : k + 1}` });
      }
    }
    // «Висящий» элемент: у него есть выходы, но ни один никуда не идёт
    const isSource = ['SWITCH', 'CLOCK', 'HIGH', 'NSRC'].includes(comp.type);
    if (gate.outputs > 0 && !isSource) {
      let used = false;
      for (let k = 0; k < gate.outputs; k++) if (usedOutputs.has(`${comp.id}.out${k}`)) used = true;
      if (!used) problems.push({ pin: `${comp.id}.out0`, text: `Выход элемента ${comp.type} никуда не подключён` });
    }
  }
  return problems;
}

// 2a. Комбинационная схема: перебираем все комбинации входов
// check = { inputs: ["A","B"], outputs: ["Y"], expected: { "00": "0", ... } }
export function checkTruthTable(circuit, check) {
  const n = check.inputs.length;
  // onlyRows — проверяем только строки из таблицы (шифратор: «1 из N», остальные комбинации не определены)
  const rows = check.onlyRows ? Object.keys(check.expected)
    : Array.from({ length: 2 ** n }, (_, m) => m.toString(2).padStart(n, '0'));
  for (const row of rows) {
    const sources = {};
    check.inputs.forEach((id, i) => { sources[id] = Number(row[i]); });

    const { pins, stable } = simulate(circuit, sources, newState());
    if (!stable) return { ok: false, row, reason: 'unstable' };

    const leds = readLeds(circuit, pins);
    const got = check.outputs.map(id => leds[id]).join('');
    const expected = check.expected[row];
    if (got !== expected) return { ok: false, row, expected, got };
  }
  return { ok: true };
}

// 2b. Последовательностная схема: подаём такты и сверяем состояния
// check = { clock: "CLK", outputs: ["Q2","Q1","Q0"], start: "000",
//           steps: [ { set: {...}, expect: "001" }, ... ] }
export function checkSequence(circuit, check) {
  const state = newState();
  const sources = { ...(check.initial || {}), [check.clock]: 0 };
  let res = simulate(circuit, sources, state);
  const read = () => check.outputs.map(id => readLeds(circuit, res.pins)[id]).join('');

  if (check.start && read() !== check.start) {
    return { ok: false, step: 0, expected: check.start, got: read() };
  }
  for (let i = 0; i < check.steps.length; i++) {
    const step = check.steps[i];
    Object.assign(sources, step.set || {});
    sources[check.clock] = 1; res = simulate(circuit, sources, state); // фронт такта
    sources[check.clock] = 0; res = simulate(circuit, sources, state); // конец импульса
    if (!res.stable) return { ok: false, step: i + 1, reason: 'unstable' };
    if (!sameBits(read(), step.expect)) return { ok: false, step: i + 1, expected: step.expect, got: read() };
  }
  return { ok: true };
}

// 2c. Асинхронная схема или схема, управляемая уровнем (RS-защёлка, RSC, D по уровню):
// такта нет, после каждого шага выставляем входы и сверяем выходы.
// Шаги повторяют строки таблицы со слайда — сверху вниз, как их проходит видео.
// check = { inputs: ["R","S"], outputs: ["Q","/Q"], initial: {...},
//           steps: [ { set: { S: 1 }, expect: "10" }, ... ] }
export function checkStates(circuit, check) {
  const state = newState();
  const sources = {};
  (check.inputs || []).forEach(id => { sources[id] = 0; });
  Object.assign(sources, check.initial || {});
  let res = simulate(circuit, sources, state);
  // reset — подготовительные шаги без проверки (например, «в начале Q=0», как в таблице слайда)
  for (const set of check.reset || []) {
    Object.assign(sources, set);
    res = simulate(circuit, sources, state);
  }
  const read = () => check.outputs.map(id => readLeds(circuit, res.pins)[id]).join('');
  for (let i = 0; i < check.steps.length; i++) {
    const step = check.steps[i];
    Object.assign(sources, step.set || {});
    res = simulate(circuit, sources, state);
    if (!res.stable) return { ok: false, step: i + 1, reason: 'unstable' };
    if (!sameBits(read(), step.expect)) return { ok: false, step: i + 1, expected: step.expect, got: read() };
  }
  return { ok: true };
}

// «x» в ожидаемом значении — «любое значение»
const sameBits = (got, expected) =>
  got.length === expected.length && [...expected].every((ch, i) => ch === 'x' || ch === got[i]);

// 3. Сравнение со скрином: те же элементы на тех же местах и те же провода на те же входы.
// Возвращает отличия понятным текстом (пустой список — схема идентична скрину).
export function compareLayout(circuit, layout) {
  const diffs = [];
  const byId = Object.fromEntries(circuit.components.map(c => [c.id, c]));
  const key = (id) => byId[id]?.slot || id; // у входов/выходов миссии ключ — их имя
  const names = Object.fromEntries(layout.slots.map(s => [s.id, s.name || s.id]));
  const ioNames = layout.ioNames || {};
  const pinLabel = (slotId, pin) => {
    const slot = layout.slots.find(s => s.id === slotId);
    const k = Number(pin.slice(pin.startsWith('in') ? 2 : 3));
    const g = slot && GATES[slot.type];
    if (pin.startsWith('in')) return g?.pins ? `вход ${g.pins[k]}` : `вход ${k + 1}`;
    if (g?.outputs === 2) return k ? 'выход Q̄' : 'выход Q';
    return '';
  };
  const pinName = (p) => {
    const [id, pin] = p.split('.');
    if (!names[id]) return ioNames[id] || id;
    const pl = pinLabel(id, pin);
    return pl ? `${names[id]} (${pl})` : names[id];
  };
  const missing = layout.slots.filter(s => !circuit.components.some(c => c.slot === s.id));
  if (missing.length) diffs.push(`не поставлены элементы: ${missing.map(s => names[s.id]).join(', ')}`);
  const IO = ['SWITCH', 'CLOCK', 'LED', 'HIGH', 'NSRC'];
  const extra = circuit.components.filter(c => !c.slot && !IO.includes(c.type));
  if (extra.length) diffs.push(`лишние элементы: ${extra.map(c => c.type).join(', ')} — на скрине их нет`);

  const have = new Set(circuit.wires.map(w => {
    const [f, fp] = w.from.split('.'); const [t, tp] = w.to.split('.');
    return `${key(f)}.${fp}->${key(t)}.${tp}`;
  }));
  const need = new Set(layout.routes.map(r => `${r.from}->${r.to}`));
  const miss = layout.routes.filter(r => !have.has(`${r.from}->${r.to}`));
  if (miss.length) diffs.push(`нет проводов (${miss.length}): ` + miss.slice(0, 4).map(r => `${pinName(r.from)} → ${pinName(r.to)}`).join('; ') + (miss.length > 4 ? ' …' : ''));
  const extraW = [...have].filter(h => !need.has(h));
  if (extraW.length) diffs.push(`на скрине нет проводов: ` + extraW.slice(0, 4).map(h => h.split('->').map(pinName).join(' → ')).join('; '));
  return diffs;
}

// Общая точка входа для кнопки «Проверить схему»
export function checkMission(circuit, mission) {
  const problems = structuralCheck(circuit, mission.layout?.open);
  if (problems.length) return { status: 'incomplete', problems };

  const t = mission.check.type;
  const result = t === 'sequence' ? checkSequence(circuit, mission.check)
    : t === 'states' ? checkStates(circuit, mission.check)
    : checkTruthTable(circuit, mission.check);
  if (!result.ok) return { status: 'wrong', ...result };
  // Миссия «как на скрине»: схема должна не только работать, но и совпадать с рисунком
  if (mission.check.identical && mission.layout) {
    const diffs = compareLayout(circuit, mission.layout);
    if (diffs.length) return { status: 'notIdentical', diffs };
  }
  return { status: 'correct' };
}

// Текст для игрока при ошибке
export function explainError(result, check) {
  if (result.reason === 'unstable' && result.step === undefined) return 'Схема не успокаивается (возможна генерация). Проверь обратные связи.';
  if (result.row !== undefined) {
    const ins = check.inputs.map((id, i) => `${id}=${result.row[i]}`).join(', ');
    const exp = check.outputs.map((id, i) => `${id}=${result.expected[i]}`).join(', ');
    const got = check.outputs.map((id, i) => `${id}=${result.got[i]}`).join(', ');
    return `Схема работает неправильно — переделай: при ${ins} ожидается ${exp}, у тебя ${got}.`;
  }
  // Последовательностная схема: показываем, какие входы подавали и после какого шага разошлось
  const step = check.steps[result.step - 1] || {};
  const set = Object.entries(step.set || {}).map(([k, v]) => `${k}=${v}`).join(', ');
  const outs = (bits) => check.outputs.map((id, i) => `${id}=${bits[i]}`).join(', ');
  const where = check.type === 'states'
    ? `на шаге ${result.step}${set ? ` (${set})` : ''}`
    : `после такта ${result.step}${set ? ` (при ${set})` : ''}`;
  if (result.reason === 'unstable') {
    return `Схема не успокаивается ${where} — выходы переключаются без конца (гонка сигналов). Проверь обратные связи.`;
  }
  return `Схема работает неправильно — переделай: ${where} ожидается ${outs(result.expected)}, у тебя ${outs(result.got)}.`;
}
