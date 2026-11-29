import { loadJSON, loadData, esc, asset } from '../util.js';
import { t } from '../i18n.js';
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
      <summary>${t('lessonSummary')}</summary>
      <div class="lesson-grid">
        <div>${(m.theory || []).map(p => `<p>${esc(p)}</p>`).join('')}${table}</div>
        ${m.slide ? `<img src="${asset(m.slide)}" alt="${esc(t('slideAlt', { title: m.title }))}" loading="lazy">` : ''}
      </div>
    </details>`;
}

// Названия элементов на кнопках палитры — как в лекциях (словарь i18n, ключи pal.*)
const PALETTE_TYPES = ['AND', 'AND3', 'AND4', 'OR', 'OR3', 'OR4', 'NAND', 'NAND3', 'NOR', 'NOT', 'XOR',
  'RSL', 'RSCL', 'DL', 'DMS', 'RSCMS', 'JKMS', 'JKSR', 'JKSRN', 'DFFC', 'DFF', 'TFF', 'JKFF', 'LE2', 'ANDOR43'];

// Имя сигнала для диаграммы: «~X_1» → «X̄1»
const sigName = (c) => (c.label || c.id).replace(/~(\S)/g, '$1\u0305').replace(/_/g, '');

export async function showMission(app, id) {
  const mission = await loadData(`data/missions/${id}.json`);
  const clock = mission.fixed.find(c => c.type === 'CLOCK');
  // Миссия «как на скрине»: поле в координатах скриншота лекции
  const layout = mission.layout
    ? { ...mission.layout, overlay: mission.layout.overlay && { ...mission.layout.overlay, src: asset(mission.layout.overlay.src) } }
    : null;
  const viewBox = layout ? layout.viewBox.join(' ') : '0 0 640 360';
  const canvasCls = layout ? 'canvas gost' : 'canvas';
  const names = { ...Object.fromEntries(PALETTE_TYPES.map(k => [k, t('pal.' + k)])), ...(mission.paletteNames || {}) };
  // сколько таких элементов на рисунке — подсказка на кнопке
  const need = {};
  for (const sl of layout?.slots || []) need[sl.type] = (need[sl.type] || 0) + 1;

  app.innerHTML = `
    <header class="bar"><a class="back" href="#/">${t('back')}</a><h1>${esc(mission.title)}</h1>
      ${mission.exam ? `<span class="pill">${t('examQuestions', { list: mission.exam.join(', ') })}</span>` : ''}</header>
    <div class="task"><span class="task-label">${t('taskLabel')}</span>${esc(mission.task)}</div>
    ${mission.video ? `<p class="notice video-notice small">🎬 ${t('videoNoticeSmall')} <span class="muted">${t('videoRu')}</span></p>` : ''}
    ${lessonHtml(mission)}
    <div class="workspace">
      <section class="board">
        <div class="palette">
          ${mission.palette.map(tp => `<button type="button" class="pal" data-add="${tp}">${esc(names[tp] || tp)}${need[tp] ? `<span class="need">×${need[tp]}</span>` : ''}</button>`).join('')}
          <button type="button" class="danger" data-act="delete">${t('delete')}</button>
          ${clock ? `<button type="button" data-act="tick">${t('tick')}</button>` : ''}
        </div>
        ${layout ? `<div class="gost-tools">
          <label><input type="checkbox" id="opt-overlay" data-act="overlay"> ${t('overlay')}</label>
          <label><input type="checkbox" id="opt-plain" data-act="plain"> ${t('plain')}</label>
          <button type="button" class="ghost" data-act="hint">${t('hintBtn')}</button>
        </div>
        <p class="hint-line muted">${t('hintLine')}</p>` : ''}
        <div class="${layout ? 'sheet' : ''}">
        <svg class="${canvasCls}" viewBox="${viewBox}" role="img" aria-label="${t('fieldAria')}"></svg>
        ${layout?.caption ? `<div class="sheet-caption">${esc(layout.caption)}</div>` : ''}
        </div>
        <div class="actions">
          <button type="button" class="primary" data-act="check">${t('check')}</button>
          ${mission.video ? `<button type="button" data-act="video">🎬 ${t('videoGuide')}</button>` : ''}
          <button type="button" data-act="solo" hidden>${t('solo')}</button>
          ${AUTHOR ? `<button type="button" data-act="export">${t('exportJson')}</button>` : ''}
        </div>
        <div class="msg" role="status"></div>
        ${mission.timing ? '<div class="timing-wrap"></div>' : ''}
        <div class="after" hidden>
          <h3>${t('reference')}</h3>
          <div class="${layout ? 'sheet' : ''}"><svg class="${canvasCls} reference" viewBox="${viewBox}"></svg></div>
          ${mission.why ? `<p class="why"><b>${t('question')}</b> ${esc(mission.why)}</p>` : ''}
        </div>
      </section>
      <aside class="video-panel" hidden></aside>
    </div>
    <footer class="site-footer"><p class="author">${t('author')} <b>Elnur x Claude</b> · ${t('footerShort')}</p></footer>`;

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
        msg('warn', t('needAll', { name: missing.name || missing.type, btn: names[missing.type] || missing.type }));
        return;
      }
      const have = new Set(circuit.wires.map(w => {
        const [f, fp] = w.from.split('.'); const [t, tp] = w.to.split('.');
        return `${byId[f]?.slot || f}.${fp}->${byId[t]?.slot || t}.${tp}`;
      }));
      const next = layout.routes.find(r => !have.has(`${r.from}->${r.to}`));
      editor.setHint(next || null);
      msg('', next ? t('hintNext') : t('hintDone'));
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
    if (!stable) msg('warn', t('unstableLive'));
    else if ($('.msg').classList.contains('warn') && $('.msg').textContent === t('unstableLive')) msg('', '');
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
      msg('warn', t('incomplete', { list: result.problems.map(p => p.text).join('; ') }));
      return;
    }
    if (result.status === 'notIdentical') {
      attempts -= 1;
      msg('warn', t('notIdentical', { list: result.diffs.join('; ') }));
      return;
    }
    if (result.status === 'wrong') {
      msg('error', explainError(result, mission.check));
      if (attempts >= 2 && !soloMode && mission.video) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = t('watchStep');
        btn.addEventListener('click', () => { openVideo(); guide.showMyStep(); });
        $('.msg').append(' ', btn);
      }
      return;
    }

    const m = await markMission(mission.id, { withVideo: usedVideo });
    msg('ok', t('correct', { stars: usedVideo ? t('starsVideo') : t('starsSolo') }));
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
    msg('', t('soloMsg'));
    update();
  });
}
