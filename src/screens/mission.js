import { loadJSON, esc, asset } from '../util.js';
import { simulate, newState, readLeds } from '../sim/simulator.js';
import { checkMission, explainError } from '../sim/check.js';
import { createEditor } from '../ui/editor.js';
import { createVideoGuide } from '../ui/videoGuide.js';
import { createTiming } from '../ui/timing.js';
import { markMission } from '../storage.js';

// Режим автора: откройте сайт с ?author (например /circuit-lab/?author#/mission/m_xor_basic) —
// появится кнопка, которая скачивает собранную схему как эталон для public/circuits.
const AUTHOR = new URLSearchParams(location.search).has('author');

// Теория, таблица состояний и слайд лекции — над рабочим полем, сворачиваются
function lessonHtml(m) {
  if (!m.theory && !m.table && !m.slide) return '';
  const table = m.table ? `
    <table class="state-table">
      <thead><tr>${m.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${m.table.rows.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>` : '';
  return `
    <details class="lesson" open>
      <summary>Теория и схема со слайда</summary>
      <div class="lesson-grid">
        <div>${(m.theory || []).map(p => `<p>${esc(p)}</p>`).join('')}${table}</div>
        ${m.slide ? `<img src="${asset(m.slide)}" alt="Слайд лекции: ${esc(m.title)}" loading="lazy">` : ''}
      </div>
    </details>`;
}

// Названия элементов на кнопках палитры — как в лекциях
const PALETTE_NAMES = {
  AND: 'И (&)', AND3: 'И, 3 входа', AND4: 'И, 4 входа', OR: 'ИЛИ (1)', OR3: 'ИЛИ, 3 входа', OR4: 'ИЛИ, 4 входа',
  NAND: 'И-НЕ', NAND3: 'И-НЕ, 3 входа', NOR: 'ИЛИ-НЕ', NOT: 'НЕ (инвертор)', XOR: 'Искл. ИЛИ',
  RSL: 'RS-триггер', RSCL: 'RS-триггер с C', DL: 'D-триггер (по уровню)', DMS: 'D-триггер TT',
  RSCMS: 'RS-триггер TT', JKMS: 'JK-триггер TT', JKSR: 'JK-триггер с Sa, R', JKSRN: 'JK-триггер с S̅a, R̅',
  DFFC: 'D-триггер (фронт)', DFF: 'D-триггер', TFF: 'T-триггер', JKFF: 'JK-триггер', LE2: 'ЛЭ-2', ANDOR43: 'И-ИЛИ',
};

// Имя сигнала для диаграммы: «~X_1» → «X̄1»
const sigName = (c) => (c.label || c.id).replace(/~(\S)/g, '$1\u0305').replace(/_/g, '');

export async function showMission(app, id) {
  const mission = await loadJSON(`data/missions/${id}.json`);
  const clock = mission.fixed.find(c => c.type === 'CLOCK');
  // Миссия «как на скрине»: поле в координатах скриншота лекции
  const layout = mission.layout
    ? { ...mission.layout, overlay: mission.layout.overlay && { ...mission.layout.overlay, src: asset(mission.layout.overlay.src) } }
    : null;
  const viewBox = layout ? layout.viewBox.join(' ') : '0 0 640 360';
  const canvasCls = layout ? 'canvas gost' : 'canvas';
  const names = { ...PALETTE_NAMES, ...(mission.paletteNames || {}) };
  // сколько таких элементов на рисунке — подсказка на кнопке
  const need = {};
  for (const sl of layout?.slots || []) need[sl.type] = (need[sl.type] || 0) + 1;

  app.innerHTML = `
    <header class="bar"><a href="#/">← Карта</a><h1>${esc(mission.title)}</h1></header>
    ${mission.exam ? `<p class="exam">Контрольные вопросы: ${mission.exam.join(', ')}</p>` : ''}
    <p class="task">${esc(mission.task)}</p>
    ${mission.video ? '<p class="notice video-notice small">🎬 Обязательно посмотрите видео-гид (кнопка под схемой), прежде чем собирать.</p>' : ''}
    ${lessonHtml(mission)}
    <div class="workspace">
      <section class="board">
        <div class="palette">
          ${mission.palette.map(t => `<button type="button" class="pal" data-add="${t}">${esc(names[t] || t)}${need[t] ? `<span class="need">×${need[t]}</span>` : ''}</button>`).join('')}
          <button type="button" data-act="delete">Удалить</button>
          ${clock ? '<button type="button" data-act="tick">Такт ⏵</button>' : ''}
        </div>
        ${layout ? `<div class="gost-tools">
          <label><input type="checkbox" id="opt-overlay" data-act="overlay"> Калька со скрина</label>
          <label><input type="checkbox" id="opt-plain" data-act="plain"> Без подсветки сигналов</label>
          <button type="button" class="ghost" data-act="hint">Подсказка: следующий провод</button>
        </div>
        <p class="hint-line muted">Нажми на элемент в палитре — он встанет на своё место. Провод: нажми на выход, потом на вход. Входы схемы переключаются нажатием на букву.</p>` : ''}
        <div class="${layout ? 'sheet' : ''}">
        <svg class="${canvasCls}" viewBox="${viewBox}" role="img" aria-label="Рабочее поле"></svg>
        ${layout?.caption ? `<div class="sheet-caption">${esc(layout.caption)}</div>` : ''}
        </div>
        <div class="actions">
          <button type="button" class="primary" data-act="check">Проверить схему</button>
          ${mission.video ? '<button type="button" data-act="video">Видео-гид</button>' : ''}
          <button type="button" data-act="solo" hidden>Повторить без видео</button>
          ${AUTHOR ? '<button type="button" data-act="export">Скачать схему (JSON)</button>' : ''}
        </div>
        <div class="msg" role="status"></div>
        ${mission.timing ? '<div class="timing-wrap"></div>' : ''}
        <div class="after" hidden>
          <h3>Эталонный вариант</h3>
          <div class="${layout ? 'sheet' : ''}"><svg class="${canvasCls} reference" viewBox="${viewBox}"></svg></div>
          ${mission.why ? `<p><b>Вопрос:</b> ${esc(mission.why)}</p>` : ''}
        </div>
      </section>
      <aside class="video-panel" hidden></aside>
    </div>
    <footer class="site-footer"><p class="author">Автор: <b>Elnur x Claude</b> · сайт на 99% создан ИИ, может содержать ошибки, автор ответственности не несёт</p></footer>`;

  const $ = (sel) => app.querySelector(sel);
  const msg = (cls, text) => { $('.msg').className = 'msg ' + cls; $('.msg').textContent = text; };

  // Входы и выходы миссии стоят заранее и закреплены — по их именам идёт проверка
  const circuit = { components: mission.fixed.map(c => ({ ...c, locked: true })), wires: [] };
  const state = newState();
  let usedVideo = false;
  let soloMode = false;
  let attempts = 0;
  let guide = null;

  const editor = createEditor($('.canvas'), circuit, { onChange: update, layout });

  if (layout) {
    $('[data-act="overlay"]').addEventListener('change', (e) => { layout.showOverlay = e.target.checked; editor.render(); });
    $('[data-act="plain"]').addEventListener('change', (e) => { layout.plain = e.target.checked; editor.render(); });
    $('[data-act="hint"]').addEventListener('click', () => {
      const byId = Object.fromEntries(circuit.components.map(c => [c.id, c]));
      const missing = layout.slots.find(s => !circuit.components.some(c => c.slot === s.id));
      if (missing) {
        msg('warn', `Сначала поставь все элементы: не хватает — ${missing.name || missing.type} (кнопка «${names[missing.type] || missing.type}»).`);
        return;
      }
      const have = new Set(circuit.wires.map(w => {
        const [f, fp] = w.from.split('.'); const [t, tp] = w.to.split('.');
        return `${byId[f]?.slot || f}.${fp}->${byId[t]?.slot || t}.${tp}`;
      }));
      const next = layout.routes.find(r => !have.has(`${r.from}->${r.to}`));
      editor.setHint(next || null);
      msg('', next ? 'Синий пунктир — следующий провод. Проведи его: выход → вход.' : 'Все провода со скрина уже проведены.');
    });
  }
  Object.assign(editor.sources, mission.check.initial || {});

  // Сигналы для временной диаграммы: входы миссии, потом выходы
  const timing = mission.timing && createTiming($('.timing-wrap'), [
    ...mission.fixed.filter(c => !['LED', 'NSRC', 'HIGH'].includes(c.type)).map(c => ({ id: c.id, name: sigName(c), kind: 'in' })),
    ...mission.fixed.filter(c => c.type === 'LED').map(c => ({ id: c.id, name: sigName(c), kind: 'out' })),
  ]);

  // Пока игрок меняет саму схему, она каждый раз «включается заново» и встаёт в устойчивое
  // состояние. Переключение входов считается с задержками элементов — так видны гонки.
  let shape = '';
  function update() {
    const nowShape = JSON.stringify([circuit.components.map(c => c.id), circuit.wires]);
    if (nowShape !== shape) { state.powered = false; shape = nowShape; }
    const { pins, stable } = simulate(circuit, editor.sources, state);
    editor.setPins(pins);
    if (!stable) msg('warn', 'Схема не успокаивается: выходы переключаются без конца (гонка сигналов). Проверь обратные связи или смени входы.');
    else if ($('.msg').classList.contains('warn') && $('.msg').textContent.startsWith('Схема не успокаивается')) msg('', '');
    if (timing) timing.record({ ...editor.sources, ...readLeds(circuit, pins) });
    if (guide) guide.refresh();
    if (layout) editor.setHint(null);
  }
  update();

  app.querySelectorAll('[data-add]').forEach(b =>
    b.addEventListener('click', () => {
      const comp = editor.addComponent(b.dataset.add);
      // Расположение выводов как на слайде этой миссии (например, у D-триггера C сверху)
      const order = mission.palettePins?.[b.dataset.add];
      if (order) { comp.pinOrder = order; editor.render(); }
    }));
  $('[data-act="delete"]').addEventListener('click', () => editor.deleteSelected());
  document.onkeydown = (e) => { if (e.key === 'Delete') editor.deleteSelected(); };

  if (clock) {
    $('[data-act="tick"]').addEventListener('click', () => {
      editor.sources[clock.id] = 1; update();
      editor.sources[clock.id] = 0; update();
    });
  }

  function openVideo() {
    const panel = $('.video-panel');
    panel.hidden = false;
    $('.workspace').classList.add('with-video');
    if (!guide) {
      const v = mission.video;
      guide = createVideoGuide(panel, {
        ...v,
        src: asset(v.src),
        subtitles: v.subtitles ? asset(v.subtitles) : null,
      }, () => circuit);
      guide.videoEl.addEventListener('play', () => { usedVideo = true; });
    }
  }

  if (mission.video) {
    $('[data-act="video"]').addEventListener('click', () => {
      const panel = $('.video-panel');
      if (panel.hidden) openVideo();
      else { panel.hidden = true; $('.workspace').classList.remove('with-video'); }
    });
  }

  $('[data-act="check"]').addEventListener('click', async () => {
    attempts += 1;
    msg('', '');
    const result = checkMission(circuit, mission);

    if (result.status === 'incomplete') {
      attempts -= 1; // незаконченная схема не считается ошибкой
      msg('warn', 'Схема не закончена: ' + result.problems.map(p => p.text).join('; '));
      return;
    }
    if (result.status === 'notIdentical') {
      attempts -= 1;
      msg('warn', 'Схема работает правильно, но пока не совпадает со скрином: ' + result.diffs.join('; ') + '.');
      return;
    }
    if (result.status === 'wrong') {
      msg('error', explainError(result, mission.check));
      if (attempts >= 2 && !soloMode && mission.video) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Посмотреть этот шаг в видео';
        btn.addEventListener('click', () => { openVideo(); guide.showMyStep(); });
        $('.msg').append(' ', btn);
      }
      return;
    }

    const m = await markMission(mission.id, { withVideo: usedVideo });
    msg('ok', `Схема работает правильно! ${usedVideo ? '★ Собрано с видео' : '★★ Собрано самостоятельно'}`);
    await showReference();
    $('[data-act="solo"]').hidden = !usedVideo || m.stars === 2;
  });

  async function showReference() {
    const ref = await loadJSON(mission.reference);
    $('.after').hidden = false;
    const refEditor = createEditor($('.reference'), ref, { readOnly: true,
      layout: layout && { ...layout, showSlots: false, showOverlay: false, plain: true } });
    refEditor.setPins(simulate(ref, {}, newState()).pins);
  }

  if (AUTHOR) {
    $('[data-act="export"]').addEventListener('click', () => {
      const ref = {
        components: circuit.components.map(({ locked, ...c }) => c), // флаг locked в эталоне не нужен
        wires: circuit.wires,
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(ref, null, 2)], { type: 'application/json' }));
      a.download = `${mission.id.replace(/^m_/, '')}_reference.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  // «Повторить без видео»: очищаем поле, видео недоступно
  $('[data-act="solo"]').addEventListener('click', () => {
    soloMode = true;
    usedVideo = false;
    attempts = 0;
    circuit.components = circuit.components.filter(c => c.locked);
    circuit.wires = [];
    $('.video-panel').hidden = true;
    $('.workspace').classList.remove('with-video');
    if (mission.video) $('[data-act="video"]').hidden = true;
    $('[data-act="solo"]').hidden = true;
    $('.after').hidden = true;
    msg('', 'Собери схему без видео, чтобы получить ★★.');
    update();
  });
}
