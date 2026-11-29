import { loadData, esc, asset } from '../util.js';
import { t } from '../i18n.js';

// Раздел «Теория»: все темы лекций по порядку. Текст — public/data/theory.json
// (казахский — наложение public/data/kk/theory.json). Слайд и таблица берутся
// из миссии темы, чтобы схема в теории была той же, что и в игре.

export const allTopics = (theory) => theory.flatMap(s => s.topics.map(tp => ({ ...tp, section: s })));

export function topicForQuestion(theory, number) {
  return allTopics(theory).find(tp => (tp.questions || []).includes(number)) || null;
}

const tableHtml = (tb) => tb ? `
  <div class="table-wrap"><table class="state-table">
    <thead><tr>${tb.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${tb.rows.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>` : '';

const bodyHtml = (body) => body.map(b => typeof b === 'string'
  ? `<p>${esc(b)}</p>`
  : `<ul>${b.list.map(li => `<li>${esc(li)}</li>`).join('')}</ul>`).join('');

export async function showTheory(app, id) {
  const theory = await loadData('data/theory.json');
  const topics = allTopics(theory);
  const idx = topics.findIndex(tp => tp.id === id);
  if (idx < 0) return overview(app, theory, topics);
  return topicPage(app, theory, topics, idx);
}

function overview(app, theory, topics) {
  let n = 0;
  app.innerHTML = `
    <section class="page-head">
      <span class="pill">${t('theoryBadge')}</span>
      <h1>${t('theoryTitle')}</h1>
      <p class="lead">${t('theoryLead', { n: topics.length })}</p>
      <div class="hero-actions">
        <a class="btn primary" href="#/theory/${topics[0].id}">${t('theoryStart')} →</a>
        <a class="btn" href="#/cards">🗂 ${t('navCards')}</a>
        <a class="btn" href="#/exam">📝 ${t('navExam')}</a>
      </div>
    </section>
    <div class="theory-grid">
      ${theory.map(s => `
        <section class="card theory-sec">
          <h2>${esc(s.title)}</h2>
          <p class="muted">${esc(s.lead)}</p>
          <ol class="topic-list">
            ${s.topics.map(tp => `<li><a href="#/theory/${tp.id}"><span class="num">${++n}</span><span>${esc(tp.title)}</span></a></li>`).join('')}
          </ol>
        </section>`).join('')}
    </div>
    <p class="muted small theory-src">${t('theorySources')}</p>`;
}

async function topicPage(app, theory, topics, idx) {
  const tp = topics[idx];
  const mission = tp.mission ? await loadData(`data/missions/${tp.mission}.json`).catch(() => null) : null;
  const table = tp.table || mission?.table;
  const prev = topics[idx - 1];
  const next = topics[idx + 1];

  app.innerHTML = `
    <div class="theory-layout">
      <aside class="toc">
        <details open>
          <summary>${t('theoryToc')}</summary>
          ${theory.map(s => `
            <p class="toc-sec">${esc(s.title)}</p>
            <ul>${s.topics.map(x => `<li><a href="#/theory/${x.id}"${x.id === tp.id ? ' class="cur" aria-current="page"' : ''}>${esc(x.title)}</a></li>`).join('')}</ul>`).join('')}
        </details>
      </aside>
      <article class="theory-topic">
        <nav class="crumbs small"><a href="#/theory">${t('theoryTitle')}</a> <span aria-hidden="true">/</span> <span class="muted">${esc(tp.section.title)}</span></nav>
        <h1>${esc(tp.title)}</h1>
        <div class="prose">${bodyHtml(tp.body)}</div>
        ${tp.formula ? `<p class="formula">${esc(tp.formula)}</p>` : ''}
        ${tableHtml(table)}
        ${mission?.slide ? `<figure class="slide"><img src="${asset(mission.slide)}" alt="${esc(t('slideAlt', { title: mission.title }))}" loading="lazy">
          <figcaption class="muted small">${t('theorySlide')}</figcaption></figure>` : ''}
        <div class="topic-actions">
          ${mission ? `<a class="btn primary" href="#/mission/${mission.id}">🔧 ${t('theoryBuild')}</a>` : ''}
          ${(tp.questions || []).map(n => `<a class="btn soft" href="#/oral/q${n}">🎓 ${t('questionN', { n })}</a>`).join('')}
        </div>
        <p class="muted small">${esc(t('sourceLabel', { src: tp.source }))}</p>
        <nav class="pager">
          ${prev ? `<a class="btn" href="#/theory/${prev.id}"><span>← ${t('prev')}</span><b>${esc(prev.title)}</b></a>` : '<span></span>'}
          ${next ? `<a class="btn next" href="#/theory/${next.id}"><span>${t('next')} →</span><b>${esc(next.title)}</b></a>` : ''}
        </nav>
      </article>
    </div>`;
  // на телефоне оглавление свёрнуто, чтобы текст был сразу виден
  if (matchMedia('(max-width: 900px)').matches) app.querySelector('.toc details').open = false;
}
