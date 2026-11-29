import { t } from '../i18n.js';
import { esc } from '../util.js';
import { leaderboard, currentUser } from '../account.js';
import { MAX_PLAYERS } from '../nick.js';

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };

export async function showLeaders(app) {
  app.innerHTML = `
    <header class="bar"><a class="back" href="#/">${t('back')}</a><h1>${t('leadersTitle')}</h1></header>
    <p class="muted">${t('leadersLead')}</p>
    <div class="leaders"><p class="muted">${t('loading')}</p></div>`;
  const box = app.querySelector('.leaders');
  let data;
  try {
    data = await leaderboard();
  } catch {
    box.innerHTML = `<p class="msg error">${t('err.NETWORK')}</p>`;
    return;
  }
  const row = (r) => `
    <li class="lead-row${r.me ? ' me' : ''}">
      <span class="place">${MEDAL[r.place] || r.place}</span>
      <span class="lead-nick">${esc(r.nick)}${r.me ? ` <span class="badge">${t('leadersYou')}</span>` : ''}</span>
      <span class="lead-m muted small">${t('leadersMissions', { n: r.missions })}</span>
      <b class="lead-xp">${r.xp} XP</b>
    </li>`;
  const inTop = data.top.some(r => r.me);
  box.innerHTML = `
    ${data.top.length ? `<ol class="lead-list card">${data.top.map(row).join('')}</ol>` : `<p class="card muted">${t('leadersEmpty')}</p>`}
    ${data.me && !inTop ? `<p class="muted small lead-sep">${t('leadersYourPlace')}</p><ol class="lead-list card">${row({ ...data.me, me: true })}</ol>` : ''}
    ${!currentUser() ? `<div class="notice guest-notice"><span class="notice-ico" aria-hidden="true">🏆</span><div>${t('leadersJoin')}</div></div>` : ''}
    <p class="muted small">${t('playersOf', { n: data.players, max: data.max || MAX_PLAYERS })}</p>`;
}
