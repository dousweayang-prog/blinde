// Point d'entrée : formulaires, appel à l'API, état de la page.
import { analyze } from '../lib/analyze.js';
import { parseRawHeaders } from '../lib/parse-headers.js';
import { PLATFORMS } from '../lib/fixes.js';
import { renderReport, renderPlatformPicker, updateFixes } from './render.js';

const PLATFORM_KEY = 'blinde:platform';

const state = {
  platform: validPlatform(readPreference(PLATFORM_KEY)),
  results: [],
};

const urlForm = document.querySelector('#panel-url');
const pasteForm = document.querySelector('#panel-paste');
const urlInput = document.querySelector('#url-input');
const message = document.querySelector('#form-message');
const resultsSection = document.querySelector('#results');

setupTabs();
setupCopyButtons();

renderPlatformPicker(state.platform, (platformId) => {
  state.platform = platformId;
  writePreference(PLATFORM_KEY, platformId);
  updateFixes(state.results, platformId);
});

urlForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = urlInput.value.trim();
  if (!value) return showMessage('Saisis l’adresse d’un site, par exemple exemple.com.');
  await scanUrl(value);
});

pasteForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const { headers, cookies } = parseRawHeaders(document.querySelector('#paste-input').value);
  if (Object.keys(headers).length === 0 && cookies.length === 0) {
    return showMessage('Aucun en-tête reconnu. Format attendu : « nom: valeur », un par ligne.');
  }
  hideMessage();
  showReport({ headers, cookies, isHttps: null, httpsRedirect: null }, 'En-têtes collés');
});

// lien partageable : /?url=exemple.com lance l'analyse directement
const sharedUrl = new URLSearchParams(location.search).get('url');
if (sharedUrl) {
  urlInput.value = sharedUrl.slice(0, 2048);
  scanUrl(urlInput.value);
}

async function scanUrl(value) {
  const button = urlForm.querySelector('button[type="submit"]');
  button.setAttribute('aria-busy', 'true');
  button.disabled = true;
  hideMessage();

  try {
    const response = await fetch(`/api/scan?url=${encodeURIComponent(value)}`, {
      headers: { Accept: 'application/json' },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error ?? 'Analyse impossible, réessaie plus tard.');

    showReport(
      {
        headers: data.headers ?? {},
        cookies: data.cookies ?? [],
        isHttps: String(data.finalUrl).startsWith('https://'),
        httpsRedirect: data.httpsRedirect ?? null,
      },
      data.finalUrl,
    );
    history.replaceState(null, '', `?url=${encodeURIComponent(value)}`);
  } catch (error) {
    showMessage(error instanceof TypeError ? 'Connexion au service impossible.' : error.message);
  } finally {
    button.removeAttribute('aria-busy');
    button.disabled = false;
  }
}

function showReport(input, target) {
  const report = analyze(input);
  state.results = report.results;

  const update = () => {
    resultsSection.hidden = false;
    renderReport(report, { target, headers: input.headers, cookies: input.cookies, platform: state.platform });
  };
  // transition douce si le navigateur gère les View Transitions
  const done = document.startViewTransition
    ? document.startViewTransition(update).updateCallbackDone
    : Promise.resolve(update());

  done.then(() => {
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    resultsSection.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    // le focus va au titre des résultats pour les lecteurs d'écran
    const title = resultsSection.querySelector('h2');
    title.setAttribute('tabindex', '-1');
    title.focus({ preventScroll: true });
  });
}

function setupTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const activate = (tab) => {
    for (const other of tabs) {
      const selected = other === tab;
      other.setAttribute('aria-selected', String(selected));
      other.tabIndex = selected ? 0 : -1;
      document.getElementById(other.getAttribute('aria-controls')).hidden = !selected;
    }
    hideMessage();
  };
  for (const tab of tabs) {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const next = tabs.at((tabs.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : -1)) % tabs.length);
      next.focus();
      activate(next);
    });
  }
}

function setupCopyButtons() {
  document.querySelector('#rule-list').addEventListener('click', async (event) => {
    const button = event.target.closest('.fix__copy');
    if (!button) return;
    const code = button.closest('.fix').querySelector('code').textContent;
    const label = button.querySelector('.fix__copy-label');
    try {
      await navigator.clipboard.writeText(code);
      label.textContent = 'Copié';
    } catch {
      label.textContent = 'Échec';
    }
    setTimeout(() => { label.textContent = 'Copier'; }, 1800);
  });
}

function showMessage(text) {
  message.textContent = text;
  message.hidden = false;
}

function hideMessage() {
  message.hidden = true;
  message.textContent = '';
}

function validPlatform(id) {
  return PLATFORMS.some((platform) => platform.id === id) ? id : 'vercel';
}

// localStorage peut être indisponible (navigation privée) : jamais bloquant
function readPreference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writePreference(key, value) {
  try { localStorage.setItem(key, value); } catch { /* ignoré */ }
}
