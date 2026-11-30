import { loadData, esc, asset } from '../util.js';
import { loadProgress } from '../storage.js';
import { t } from '../i18n.js';
import { accountsOn, currentUser } from '../account.js';
import { APP_VERSION } from '../update.js';

// Цвет зоны — как у её значка
const TINT = { logic: '#2563eb', combo: '#0ea5a4', memory: '#7c3aed', registers: '#ea580c', counter: '#d97706' };

export async function showMap(app) {
  const [zones, progress] = await Promise.all([loadData('data/zones.json'), loadProgress()]);
  const starsOf = (id) => progress.missions[id]?.stars || 0;
  const all = zones.flatMap(z => z.missions);
  const done = all.filter(m => starsOf(m.id) > 0).length;
  const next = all.find(m => starsOf(m.id) === 0) || all[0];
  const pct = Math.round((done / all.length) * 100);
  const locked = accountsOn && !currentUser();
  const LOCK = locked ? `<span class="lock" title="${t('gateLock')}" aria-label="${t('gateLock')}">🔒</span>` : '';

  app.innerHTML = `
    <section class="hero">
      <span class="pill">${t('heroBadge')}</span>
      <h1>${t('heroTitle')}</h1>
      <p class="lead">${t('tagline')}</p>
      <div class="hero-actions">
        <a class="btn primary" href="#/mission/${next.id}">${t('heroStart')} <span aria-hidden="true">→</span></a>
        <a class="btn" href="#/oral">🎓 ${t('heroOral')}</a>
        <a class="btn soft" href="#/progress">⚡ ${t('xp', { xp: progress.xp })}</a>
        ${accountsOn ? `<a class="btn" href="#/leaders">🏆 ${t('navLeaders')}</a>` : ''}
      </div>
      <div class="total"><div class="total-bar"><i style="width:${pct}%"></i></div>
        <span class="muted">${t('built', { done, all: all.length })}</span></div>
    </section>
    ${accountsOn && !currentUser() ? `<div class="notice guest-notice"><span class="notice-ico" aria-hidden="true">👤</span><div>${t('guestHint')}</div></div>` : ''}
    <div class="notice video-notice"><span class="notice-ico" aria-hidden="true">🎬</span><div><b>${t('videoNoticeTitle')}</b> ${t('videoNoticeText')} <span class="muted">${t('videoRu')}</span></div></div>
    <div class="features">
      <a class="feature" href="#/theory"><span class="f-ico" aria-hidden="true">📖</span><b>${t('navTheory')}</b><span class="muted">${t('featTheory')}</span></a>
      <a class="feature" href="#/cards"><span class="f-ico" aria-hidden="true">🗂</span><b>${t('navCards')}</b><span class="muted">${t('featCards')}</span></a>
      <a class="feature" href="#/exam"><span class="f-ico" aria-hidden="true">📝</span><b>${t('navExam')} ${LOCK}</b><span class="muted">${t('featExam')}</span></a>
    </div>
    <div class="zones">
      ${zones.map(z => {
        const zd = z.missions.filter(m => starsOf(m.id) > 0).length;
        return `
        <section class="zone" style="--tint:${TINT[z.id] || '#2563eb'}">
          <div class="zone-head">
            ${z.icon ? `<span class="zone-ico"><img src="${asset(z.icon)}" alt="" width="32" height="32"></span>` : ''}
            <div><h2>${esc(z.title)}</h2><p class="muted">${esc(z.block)}</p></div>
            <span class="zone-count">${zd}/${z.missions.length}</span>
          </div>
          <ol class="missions">
            ${z.missions.map((m, i) => {
              const s = starsOf(m.id);
              return `<li><a class="mission-row${s ? ' done' : ''}" href="#/mission/${m.id}">
                <span class="num">${i + 1}</span><span class="t">${esc(m.title)} ${LOCK}</span>
                <span class="stars" aria-label="${t('starsAria', { n: s })}">${'★'.repeat(s)}<span class="off">${'★'.repeat(3 - s)}</span></span></a></li>`;
            }).join('')}
          </ol>
        </section>`;
      }).join('')}
    </div>
    <footer class="site-footer">
      <p class="author">${t('author')} <b>Elnur</b></p>
      <p class="version">${t('version')} ${APP_VERSION}</p>
      <p class="disclaimer"><b>${t('disclaimerTitle')}</b> ${t('disclaimer')}</p>
    </footer>`;
}
