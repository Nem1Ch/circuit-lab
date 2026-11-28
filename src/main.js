import './style.css';
import { showMap } from './screens/map.js';
import { showMission } from './screens/mission.js';
import { showOral } from './screens/oral.js';
import { showProgress } from './screens/progress.js';
import { showPreview } from './screens/preview.js';
import { esc } from './util.js';

const app = document.getElementById('app');

// Хеш-маршруты (#/mission/m_xor_basic) работают на GitHub Pages
// без настройки сервера и не ломаются при обновлении страницы.
let navigation = 0;

async function route() {
  const myNavigation = ++navigation;
  const [, screen, id] = location.hash.split('/');
  // Экран рисуется в отдельный контейнер и показывается, только если игрок
  // не успел за это время перейти на другой экран (иначе старый экран «перебьёт» новый).
  const view = document.createElement('div');
  try {
    if (screen === 'mission') await showMission(view, id);
    else if (screen === 'oral') await showOral(view);
    else if (screen === 'progress') await showProgress(view);
    else if (screen === 'preview') await showPreview(view, id.split('?')[0]);
    else await showMap(view);
  } catch (err) {
    view.innerHTML = `<p class="msg error">Не удалось открыть экран: ${esc(err.message)}</p><a href="#/">На карту</a>`;
  }
  if (myNavigation !== navigation) return;
  app.replaceChildren(view);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
