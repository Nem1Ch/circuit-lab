// Описание всех элементов: сколько входов и выходов и как считаются выходы.
// У триггеров последний вход — тактовый (C), а выходы Q и /Q
// берутся из сохранённого состояния q.
const fromState = (ins, ctx) => [ctx.q, ctx.q ? 0 : 1];

export const GATES = {
  SWITCH: { inputs: 0, outputs: 1, label: 'SW', calc: (ins, ctx) => [ctx.value ?? 0] },
  CLOCK:  { inputs: 0, outputs: 1, label: 'C',  calc: (ins, ctx) => [ctx.value ?? 0] },
  HIGH:   { inputs: 0, outputs: 1, label: '1',  calc: () => [1] },
  // Инверсная шина входа (x̄3 на рисунке дешифратора): всегда противоположна входу comp.src
  NSRC:   { inputs: 0, outputs: 1, label: '¬',  calc: (ins, ctx) => [ctx.value ? 0 : 1] },
  LED:    { inputs: 1, outputs: 0, label: 'Y',  calc: () => [] },

  NOT:  { inputs: 1, outputs: 1, label: '1',  invert: true, calc: ([a]) => [a ? 0 : 1] },
  AND:  { inputs: 2, outputs: 1, label: '&',  calc: ([a, b]) => [a & b] },
  OR:   { inputs: 2, outputs: 1, label: '1',  calc: ([a, b]) => [a | b] },
  NAND: { inputs: 2, outputs: 1, label: '&',  invert: true, calc: ([a, b]) => [(a & b) ? 0 : 1] },
  NOR:  { inputs: 2, outputs: 1, label: '1',  invert: true, calc: ([a, b]) => [(a | b) ? 0 : 1] },
  XOR:  { inputs: 2, outputs: 1, label: '=1', calc: ([a, b]) => [a ^ b] },
  XNOR: { inputs: 2, outputs: 1, label: '=1', invert: true, calc: ([a, b]) => [(a ^ b) ? 0 : 1] },
  // И-НЕ на три входа — нужен для схемы управления JK-триггера (J, C, обратная связь)
  NAND3: { inputs: 3, outputs: 1, label: '&', invert: true, calc: ([a, b, c]) => [(a & b & c) ? 0 : 1] },

  // next(входы, текущее q) -> новое q; вызывается только на фронте такта 0 -> 1
  // pins — подписи выводов на корпусе (как на слайдах лекции), title — знак «T» триггера.
  // Треугольник у входа C рисуется автоматически: эти триггеры управляются фронтом.
  DFF:  { inputs: 2, outputs: 2, label: 'D',  clocked: true, calc: fromState,
          title: 'T', pins: ['D', 'C'], outPins: ['Q', '/Q'],
          next: ([d]) => d },
  TFF:  { inputs: 2, outputs: 2, label: 'T',  clocked: true, calc: fromState,
          title: 'T', pins: ['T', 'C'], outPins: ['Q', '/Q'],
          next: ([t], q) => (t ? (q ? 0 : 1) : q) },
  JKFF: { inputs: 3, outputs: 2, label: 'JK', clocked: true, calc: fromState,
          title: 'T', pins: ['J', 'K', 'C'], outPins: ['Q', '/Q'],
          pinOrder: [0, 2, 1], // на корпусе сверху вниз J, C, K — как на слайде
          next: ([j, k], q) => {
            if (j && k) return q ? 0 : 1; // 11 — переключение
            if (j) return 1;               // 10 — установка
            if (k) return 0;               // 01 — сброс
            return q;                      // 00 — хранение
          } },

  // ---- Блоки для схем «как на скрине» (регистры, шифраторы, мультиплексоры) ----
  // Защёлки (latch) управляются уровнем: latch(входы, q) -> новое q, считается сразу.
  // Двухступенчатые триггеры «TT» переключаются по спаду такта (edge: 'fall'), clk — номер входа такта.
  RSL:   { inputs: 2, outputs: 2, label: 'RS', calc: fromState, pins: ['S', 'R'],
           latch: ([s, r], q) => (s && !r ? 1 : r && !s ? 0 : q) },
  RSCL:  { inputs: 3, outputs: 2, label: 'SCR', calc: fromState, pins: ['S', 'C', 'R'],
           latch: ([s, c, r], q) => (!c ? q : s && !r ? 1 : r && !s ? 0 : q) },
  DL:    { inputs: 2, outputs: 2, label: 'DC', calc: fromState, pins: ['D', 'C'],
           latch: ([d, c], q) => (c ? d : q) },
  DMS:   { inputs: 2, outputs: 2, label: 'DTT', calc: fromState, pins: ['D', 'C'], clocked: true, clk: 1, edge: 'fall',
           next: ([d]) => d },
  RSCMS: { inputs: 3, outputs: 2, label: 'SCRTT', calc: fromState, pins: ['S', 'C', 'R'], clocked: true, clk: 1, edge: 'fall',
           next: ([s, , r], q) => (s && !r ? 1 : r && !s ? 0 : q) },
  JKMS:  { inputs: 3, outputs: 2, label: 'JCK', calc: fromState, pins: ['J', 'C', 'K'], clocked: true, clk: 1, edge: 'fall',
           next: ([j, , k], q) => (j && k ? (q ? 0 : 1) : j ? 1 : k ? 0 : q) },
  // JK-триггер с асинхронной установкой Sa и сбросом R (регистр логических операций)
  JKSR:  { inputs: 5, outputs: 2, label: 'SaJCKR', calc: fromState, pins: ['Sa', 'J', 'C', 'K', 'R'], clocked: true, clk: 2, edge: 'fall',
           latch: ([sa, , , , r], q) => (sa && !r ? 1 : r && !sa ? 0 : q),
           next: ([, j, , k], q) => (j && k ? (q ? 0 : 1) : j ? 1 : k ? 0 : q) },
  // JK-триггер с инверсными асинхронными входами: 0 на Sa ставит 1, 0 на R сбрасывает (рис. 4.11)
  JKSRN: { inputs: 5, outputs: 2, label: 'SaJCKR', calc: fromState, pins: ['S̅a', 'J', 'C', 'K', 'R̅'], clocked: true, clk: 2, edge: 'fall',
           latch: ([sa, , , , r], q) => (!sa && r ? 1 : !r && sa ? 0 : q),
           next: ([, j, , k], q) => (j && k ? (q ? 0 : 1) : j ? 1 : k ? 0 : q) },
  // ЛЭ-2 из рис. 4.11: даёт 0 только при ЛУ = 1 и X = 0 (выводы: X, ЛУ)
  LE2:   { inputs: 2, outputs: 1, label: '&', calc: ([x, lu]) => [lu && !x ? 0 : 1] },
  // D-триггер с динамическим входом C сверху (T-триггер, схема «а»): выводы C, D
  DFFC:  { inputs: 2, outputs: 2, label: 'CD', calc: fromState, pins: ['C', 'D'], clocked: true, clk: 0,
           next: ([, d]) => d },
};

// Элементы И, ИЛИ, И-НЕ, ИЛИ-НЕ на 3–6 входов: AND3, OR5, NAND4 ...
const ops = {
  AND:  { label: '&', f: (v) => (v.every(Boolean) ? 1 : 0) },
  OR:   { label: '1', f: (v) => (v.some(Boolean) ? 1 : 0) },
  NAND: { label: '&', invert: true, f: (v) => (v.every(Boolean) ? 0 : 1) },
  NOR:  { label: '1', invert: true, f: (v) => (v.some(Boolean) ? 0 : 1) },
};
for (const [name, op] of Object.entries(ops)) {
  for (let n = 3; n <= 6; n++) {
    if (GATES[name + n]) continue;
    GATES[name + n] = { inputs: n, outputs: 1, label: op.label, invert: op.invert, calc: (ins) => [op.f(ins)] };
  }
}
// И-ИЛИ мультиплексора: четыре И на 3 входа и общее ИЛИ (рисунок 2.42) — один корпус
GATES.ANDOR43 = { inputs: 12, outputs: 1, label: '&1', calc: (v) => [[0, 3, 6, 9].some(i => v[i] && v[i + 1] && v[i + 2]) ? 1 : 0] };
