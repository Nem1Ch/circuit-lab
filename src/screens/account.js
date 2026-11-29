import { t } from '../i18n.js';
import { esc } from '../util.js';
import { loadProgress } from '../storage.js';
import { currentUser, register, login, logout, playersCount, getSyncState, AccountError } from '../account.js';
import { checkNick, NICK_MAX, PASS_MAX, MAX_PLAYERS } from '../nick.js';

const errText = (err) => {
  if (!(err instanceof AccountError)) return t('err.SERVER');
  if (err.code === 'NICK') return t(`nick.${err.reason}`);
  if (err.code === 'LOCKED') return t('err.LOCKED', { m: err.minutes || 10 });
  if (err.code === 'FULL') return t('err.FULL', { max: err.max || MAX_PLAYERS });
  const key = `err.${err.code}`;
  return t(key) === key ? t('err.SERVER') : t(key);
};

let tab = 'login';

// gate: 'mission' | 'exam' — гость открыл закрытый раздел; форма показывается прямо на его месте,
// а после входа onDone() перерисовывает этот же раздел (миссию или экзамен).
export async function showAccount(app, { flash, gate, onDone, title, html: extra = '' } = {}) {
  const user = currentUser();
  app.innerHTML = `
    <header class="bar"><a class="back" href="#/">${t('back')}</a><h1>${esc(title || (gate ? t(`gate.${gate}`) : t('accTitle')))}</h1></header>
    ${gate && !user ? `<div class="notice gate-notice"><span class="notice-ico" aria-hidden="true">🔒</span><div><b>${t('gateTitle')}</b> ${t('gateText')}</div></div>` : ''}
    <div class="account">${user ? await signedIn(user) : form()}</div>
    <p class="muted small players-count" hidden></p>
    ${extra}`;

  playersCount().then(({ players, max }) => {
    const el = app.querySelector('.players-count');
    if (el) { el.textContent = t('playersOf', { n: players, max }); el.hidden = false; }
    // мест нет — предупреждаем сразу на вкладке регистрации, до того как человек всё заполнит
    const full = app.querySelector('.acc-full');
    if (full && players >= max) { full.textContent = t('err.FULL', { max }); full.hidden = false; }
  }).catch(() => {});

  if (user) {
    if (flash) app.querySelector('.acc-flash').innerHTML = `<p class="msg ok">${esc(flash)}</p>`;
    const sync = app.querySelector('.sync-line');
    const upd = () => { if (!sync.isConnected) { window.removeEventListener('account-change', upd); return; } const s = getSyncState(); sync.dataset.state = s; sync.textContent = t(`sync.${s}`); };
    upd();
    window.addEventListener('account-change', upd);
    app.querySelector('[data-act="logout"]').addEventListener('click', async (e) => {
      e.target.disabled = true;
      window.removeEventListener('account-change', upd);
      await logout();
      showAccount(app);
    });
    return;
  }

  app.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; showAccount(app, { gate, onDone, title, html: extra }); }));
  const f = app.querySelector('form');
  const nick = f.elements.nick;
  const hint = app.querySelector('.nick-hint');
  const msg = app.querySelector('.acc-msg');

  if (tab === 'register') {
    nick.addEventListener('input', () => {
      const r = nick.value.trim() ? checkNick(nick.value) : null;
      hint.textContent = !nick.value.trim() ? t('nickRules') : r ? t(`nick.${r}`) : t('nickOk');
      hint.className = `nick-hint small ${!nick.value.trim() ? 'muted' : r ? 'bad' : 'good'}`;
      nick.setAttribute('aria-invalid', String(Boolean(r)));
    });
  }
  app.querySelector('[data-act="show"]').addEventListener('change', (e) => {
    f.querySelectorAll('input[name^="pass"]').forEach(i => { i.type = e.target.checked ? 'text' : 'password'; });
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'msg acc-msg'; msg.textContent = '';
    const btn = f.querySelector('button[type="submit"]');
    try {
      if (tab === 'register' && f.elements.pass.value !== f.elements.pass2.value) throw new AccountError('MISMATCH');
      btn.disabled = true;
      const res = tab === 'register'
        ? await register(nick.value, f.elements.pass.value)
        : await login(nick.value, f.elements.pass.value);
      if (onDone) { onDone(); return; }
      showAccount(app, { flash: res.moved ? t('movedMsg') : t('welcomeNick', { nick: res.nick }) });
    } catch (err) {
      btn.disabled = false;
      msg.className = 'msg acc-msg error';
      msg.textContent = errText(err);
    }
  });
}

function form() {
  const reg = tab === 'register';
  return `
    <section class="card acc-card">
      <p class="muted">${t('accLead')}</p>
      <div class="acc-tabs" role="tablist">
        <button type="button" role="tab" data-tab="login" aria-selected="${!reg}">${t('tabLogin')}</button>
        <button type="button" role="tab" data-tab="register" aria-selected="${reg}">${t('tabRegister')}</button>
      </div>
      ${reg ? '<p class="msg error acc-full" role="alert" hidden></p>' : ''}
      <form novalidate>
        <label class="field"><span>${t('nickLabel')}</span>
          <input name="nick" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="${NICK_MAX + 10}" required></label>
        ${reg ? `<p class="nick-hint small muted" aria-live="polite">${t('nickRules')}</p>` : '<p class="nick-hint" hidden></p>'}
        <label class="field"><span>${t('passLabel')}</span>
          <input name="pass" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" maxlength="${PASS_MAX}" required></label>
        ${reg ? `<label class="field"><span>${t('pass2Label')}</span>
          <input name="pass2" type="password" autocomplete="new-password" maxlength="${PASS_MAX}" required></label>` : ''}
        <label class="check small"><input type="checkbox" data-act="show"> ${t('showPass')}</label>
        ${reg ? `<p class="small acc-note">⚠️ ${t('passWarn')}</p>` : ''}
        <p class="small muted">${t('guestMove')}</p>
        <div class="actions"><button type="submit" class="primary">${reg ? t('btnRegister') : t('btnLogin')}</button></div>
        <p class="msg acc-msg" role="alert"></p>
      </form>
    </section>`;
}

async function signedIn(user) {
  const p = await loadProgress();
  return `
    <section class="card acc-card">
      <div class="acc-flash"></div>
      <div class="acc-user">
        <span class="avatar" aria-hidden="true">${esc([...user.nick][0].toUpperCase())}</span>
        <div><span class="muted small">${t('accSignedIn')}</span><b>${esc(user.nick)}</b></div>
      </div>
      <p class="sync-line small" role="status"></p>
      <div class="stats">
        <div class="stat"><b>${p.xp}</b><span>XP</span></div>
        <div class="stat"><b>${Object.keys(p.missions).length}</b><span>${t('statMissions')}</span></div>
      </div>
      <div class="actions"><a class="btn primary" href="#/">${t('heroStart')}</a>
        <button type="button" data-act="logout">${t('logoutBtn')}</button></div>
      <p class="small muted">${t('logoutNote')}</p>
    </section>`;
}
