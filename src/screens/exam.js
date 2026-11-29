import { loadData, esc } from '../util.js';
import { t } from '../i18n.js';
import { buildExam, scoreExam, grade, mmss, EXAM_SIZE, EXAM_SECONDS } from '../exam.js';
import { saveExam, loadProgress } from '../storage.js';
import { topicForQuestion } from './theory.js';

export async function showExam(app) {
  const [questions, theory, progress] = await Promise.all([
    loadData('data/questions.json'), loadData('data/theory.json'), loadProgress()]);
  const byId = Object.fromEntries(questions.map(q => [q.id, q]));
  const best = (progress.exams || []).reduce((m, e) => Math.max(m, e.score), -1);

  app.innerHTML = `
    <header class="bar"><a class="back" href="#/">${t('back')}</a><h1>${t('examTitle')}</h1></header>
    <section class="card exam-intro">
      <span class="pill">${t('examBadge')}</span>
      <h2>${t('examLead', { n: EXAM_SIZE })}</h2>
      <ul class="exam-rules">
        <li>⏱ ${t('examRuleTime', { min: EXAM_SECONDS / 60 })}</li>
        <li>🎯 ${t('examRuleChoice')}</li>
        <li>📖 ${t('examRuleReview')}</li>
      </ul>
      ${best >= 0 ? `<p class="muted">${t('examBest', { score: best, n: EXAM_SIZE })}</p>` : ''}
      <button type="button" class="primary big" data-act="start">${t('examStart')}</button>
    </section>`;
  app.querySelector('[data-act="start"]').addEventListener('click', () => run(app, questions, byId, theory));
}

function run(app, questions, byId, theory) {
  const exam = buildExam(questions);
  const answers = {};
  let cur = 0;
  let left = EXAM_SECONDS;
  let warned = false;
  const started = Date.now();

  app.innerHTML = `
    <header class="bar exam-bar"><a class="back" href="#/">${t('back')}</a><h1>${t('examTitle')}</h1>
      <span class="timer" role="timer" aria-live="off"></span></header>
    <nav class="exam-dots" aria-label="${t('examNav')}"></nav>
    <section class="card exam-q"></section>
    <div class="exam-actions">
      <button type="button" data-act="prev">← ${t('examPrev')}</button>
      <button type="button" class="primary" data-act="next">${t('examNext')} →</button>
      <button type="button" data-act="finish">${t('examFinish')}</button>
    </div>
    <p class="msg warn" hidden></p>`;
  const $ = (s) => app.querySelector(s);

  const timer = setInterval(() => {
    if (!app.isConnected) return clearInterval(timer); // игрок ушёл с экрана
    left -= 1;
    paintTimer();
    if (left <= 0) finish();
  }, 1000);

  function paintTimer() {
    const el = $('.timer');
    el.textContent = '⏱ ' + mmss(Math.max(left, 0));
    el.classList.toggle('low', left <= 60);
  }

  function paint() {
    const item = exam[cur];
    const q = byId[item.id];
    $('.exam-dots').innerHTML = exam.map((it, i) =>
      `<button type="button" data-go="${i}" class="${i === cur ? 'cur' : ''}${answers[it.id] ? ' done' : ''}" aria-label="${t('questionN', { n: i + 1 })}">${i + 1}</button>`).join('');
    $('.exam-q').innerHTML = `
      <p class="q-meta"><span class="pill">${t('examQ', { i: cur + 1, n: exam.length })}</span> <span class="muted">${esc(q.topic)}</span></p>
      <h2>${esc(q.question)}</h2>
      <p class="muted small">${t('examPick')}</p>
      <div class="options" role="radiogroup">
        ${item.options.map((id, k) => `
          <label class="option${answers[item.id] === id ? ' picked' : ''}">
            <input type="radio" name="opt" value="${id}" ${answers[item.id] === id ? 'checked' : ''}>
            <span class="opt-key">${'ABCD'[k]}</span><span>${esc(byId[id].shortAnswer)}</span>
          </label>`).join('')}
      </div>`;
    $('.exam-q').querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
      answers[item.id] = inp.value;
      warned = false; $('.msg').hidden = true;
      paint();
    }));
    $('[data-act="prev"]').disabled = cur === 0;
    $('[data-act="next"]').hidden = cur === exam.length - 1;
    $('[data-act="finish"]').classList.toggle('primary', cur === exam.length - 1);
    $('.exam-dots').querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { cur = +b.dataset.go; paint(); }));
  }

  $('[data-act="prev"]').addEventListener('click', () => { if (cur > 0) { cur--; paint(); } });
  $('[data-act="next"]').addEventListener('click', () => { if (cur < exam.length - 1) { cur++; paint(); } });
  $('[data-act="finish"]').addEventListener('click', () => {
    const open = exam.filter(it => !answers[it.id]).length;
    if (open && !warned) {
      warned = true;
      $('.msg').hidden = false;
      $('.msg').textContent = t('examUnanswered', { n: open });
      return;
    }
    finish();
  });

  let done = false;
  async function finish() {
    if (done) return;
    done = true;
    clearInterval(timer);
    const score = scoreExam(exam, answers);
    const seconds = Math.min(EXAM_SECONDS, Math.round((Date.now() - started) / 1000));
    await saveExam({ date: new Date().toISOString(), score, total: exam.length, seconds,
      wrong: exam.filter(it => answers[it.id] !== it.id).map(it => it.id) });
    results(app, exam, answers, byId, theory, score, seconds, left <= 0);
  }

  paint();
  paintTimer();
}

function results(app, exam, answers, byId, theory, score, seconds, timeout) {
  const g = grade(score, exam.length);
  const pct = Math.round(score / exam.length * 100);
  app.innerHTML = `
    <header class="bar"><a class="back" href="#/">${t('back')}</a><h1>${t('examResult')}</h1></header>
    <section class="card result-card grade-${g}">
      <div class="ring" style="--p:${pct}"><b>${score}<small>/${exam.length}</small></b></div>
      <div>
        <h2>${t('grade.' + g)}</h2>
        <p class="muted">${timeout ? t('examTimeout') + ' ' : ''}${t('examSpent', { time: mmss(seconds) })}</p>
        <div class="actions">
          <button type="button" class="primary" data-act="again">${t('examAgain')}</button>
          <a class="btn" href="#/theory">📖 ${t('navTheory')}</a>
          <a class="btn" href="#/cards">🗂 ${t('navCards')}</a>
        </div>
      </div>
    </section>
    <h2 class="section-h">${t('examReview')}</h2>
    <ol class="review">
      ${exam.map((it, i) => {
        const q = byId[it.id];
        const mine = answers[it.id];
        const ok = mine === it.id;
        const topic = topicForQuestion(theory, q.number);
        return `<li class="review-item ${ok ? 'ok' : 'bad'}">
          <p class="q-meta"><span class="mark" aria-hidden="true">${ok ? '✓' : '✗'}</span>
            <b>${i + 1}. ${esc(q.question)}</b></p>
          ${ok ? '' : `<p class="your">${t('examYour')} ${mine ? esc(byId[mine].shortAnswer) : `<i>${t('examNoAnswer')}</i>`}</p>`}
          <p class="right">${t('examRight')} ${esc(q.shortAnswer)}</p>
          ${ok ? '' : `<details><summary>${t('full')}</summary><p>${esc(q.fullAnswer)}</p>
            <p class="muted small">${esc(t('sourceLabel', { src: q.source }))}</p></details>`}
          <p class="links small">${topic ? `<a href="#/theory/${topic.id}">📖 ${t('examToTheory', { title: esc(topic.title) })}</a>` : ''}
            <a href="#/oral/${q.id}">🎓 ${t('examToOral')}</a></p>
        </li>`;
      }).join('')}
    </ol>`;
  app.querySelector('[data-act="again"]').addEventListener('click', () => {
    run(app, Object.values(byId), byId, theory);
    window.scrollTo(0, 0);
  });
  window.scrollTo(0, 0);
}
