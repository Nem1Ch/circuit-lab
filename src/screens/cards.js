import { loadData, esc } from '../util.js';
import { t } from '../i18n.js';
import { shuffle } from '../exam.js';

// Карточки терминов из лекций (public/data/cards.json). Какие термины уже выучены,
// помним в этом браузере (localStorage) — это удобство, а не прогресс игры.
const KEY = 'circuitlab-cards-known';
const readKnown = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch { return new Set(); } };
const writeKnown = (set) => { try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch { /* приватный режим */ } };

export async function showCards(app) {
  const [cards, theory] = await Promise.all([loadData('data/cards.json'), loadData('data/theory.json')]);
  const sections = theory.filter(s => cards.some(c => c.section === s.id));
  const known = readKnown();
  let filter = 'all';
  let onlyNew = false;
  let deck = [];
  let i = 0;
  let flipped = false;

  app.innerHTML = `
    <header class="bar"><a class="back" href="#/">${t('back')}</a><h1>${t('cardsTitle')}</h1></header>
    <p class="muted cards-lead">${t('cardsLead')}</p>
    <div class="chips" role="group" aria-label="${t('cardsFilter')}">
      <button type="button" data-f="all">${t('cardsAll')}</button>
      ${sections.map(s => `<button type="button" data-f="${s.id}">${esc(s.title)}</button>`).join('')}
    </div>
    <div class="cards-tools">
      <label class="switch"><input type="checkbox" data-act="onlynew"> ${t('cardsOnlyNew')}</label>
      <button type="button" class="ghost" data-act="shuffle">🔀 ${t('cardsShuffle')}</button>
      <span class="muted small known-count"></span>
    </div>
    <div class="flash-wrap"></div>
    <div class="flash-actions">
      <button type="button" data-act="prev" aria-label="${t('prev')}">←</button>
      <button type="button" class="again" data-act="again">↺ ${t('cardsAgain')}</button>
      <button type="button" class="primary" data-act="know">✓ ${t('cardsKnow')}</button>
      <button type="button" data-act="next" aria-label="${t('next')}">→</button>
    </div>
    <p class="muted small cards-keys">${t('cardsKeys')}</p>`;
  const $ = (s) => app.querySelector(s);

  function rebuild(keepOrder) {
    const base = cards.filter(c => (filter === 'all' || c.section === filter) && (!onlyNew || !known.has(c.id)));
    deck = keepOrder ? base : shuffle(base);
    i = 0; flipped = false;
    paint();
  }

  function paint() {
    app.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
    const inScope = cards.filter(c => filter === 'all' || c.section === filter);
    $('.known-count').textContent = t('cardsKnown', { k: inScope.filter(c => known.has(c.id)).length, n: inScope.length });
    const c = deck[i];
    if (!c) {
      $('.flash-wrap').innerHTML = `<div class="flash-empty card"><p>🎉 ${t('cardsDone')}</p>
        <button type="button" data-act="reset">${t('cardsReset')}</button></div>`;
      $('[data-act="reset"]').addEventListener('click', () => { onlyNew = false; $('[data-act="onlynew"]').checked = false; rebuild(); });
      app.querySelectorAll('.flash-actions button').forEach(b => { b.disabled = true; });
      return;
    }
    app.querySelectorAll('.flash-actions button').forEach(b => { b.disabled = false; });
    const sec = theory.find(s => s.id === c.section);
    const topic = sec?.topics.find(tp => tp.id === c.topic);
    $('.flash-wrap').innerHTML = `
      <button type="button" class="flash${flipped ? ' flipped' : ''}" aria-label="${t('cardsFlip')}">
        <span class="flash-in">
          <span class="face front">
            <span class="flash-top"><span class="pill">${esc(sec?.title || '')}</span><span class="muted small">${i + 1} / ${deck.length}</span></span>
            <span class="term">${esc(c.term)}</span>
            <span class="muted small">${known.has(c.id) ? '✓ ' + t('cardsIsKnown') + ' · ' : ''}${t('cardsTap')}</span>
          </span>
          <span class="face back">
            <span class="flash-top"><b>${esc(c.term)}</b><span class="muted small">${i + 1} / ${deck.length}</span></span>
            <span class="def">${esc(c.def)}</span>
            <span class="muted small">${esc(c.src)}</span>
          </span>
        </span>
      </button>
      ${topic ? `<p class="small flash-link"><a href="#/theory/${topic.id}">📖 ${t('examToTheory', { title: esc(topic.title) })}</a></p>` : ''}`;
    $('.flash').addEventListener('click', flip);
    $('[data-act="prev"]').disabled = i === 0;
  }

  function flip() { flipped = !flipped; $('.flash')?.classList.toggle('flipped', flipped); }
  function go(d) { if (!deck.length) return; i = Math.min(Math.max(i + d, 0), deck.length - 1); flipped = false; paint(); }
  function mark(isKnown) {
    const c = deck[i];
    if (!c) return;
    if (isKnown) known.add(c.id); else known.delete(c.id);
    writeKnown(known);
    if (onlyNew && isKnown) { deck.splice(i, 1); if (i >= deck.length) i = deck.length; flipped = false; paint(); return; }
    if (i < deck.length - 1) go(1); else { i = deck.length; paint(); }
  }

  app.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; rebuild(); }));
  $('[data-act="onlynew"]').addEventListener('change', (e) => { onlyNew = e.target.checked; rebuild(); });
  $('[data-act="shuffle"]').addEventListener('click', () => rebuild());
  $('[data-act="prev"]').addEventListener('click', () => go(-1));
  $('[data-act="next"]').addEventListener('click', () => go(1));
  $('[data-act="know"]').addEventListener('click', () => mark(true));
  $('[data-act="again"]').addEventListener('click', () => mark(false));

  const onKey = (e) => {
    if (!app.isConnected) return document.removeEventListener('keydown', onKey);
    if (e.target.closest?.('input, textarea, select')) return;
    // на кнопке пробел и Enter и так нажимают её саму
    if (e.key === ' ' || e.key === 'Enter') { if (!e.target.closest?.('button, a')) { e.preventDefault(); flip(); } }
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  };
  document.addEventListener('keydown', onKey);
  rebuild(true);
}
