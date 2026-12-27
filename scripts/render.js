// Affichage des résultats.
// RÈGLE D'OR : les valeurs viennent de sites tiers non fiables.
// On n'utilise que textContent et createElement, jamais innerHTML.
import { PLATFORMS } from '../lib/fixes.js';
import { createIcon, STATUS_ICON } from './icons.js';

const STATUS_LABEL = { fail: 'Échec', warn: 'À améliorer', pass: 'Conforme', skip: 'Non applicable' };
const STATUS_ORDER = { fail: 0, warn: 1, pass: 2, skip: 3 };

const $ = (selector) => document.querySelector(selector);

export function renderReport(report, { target, headers, cookies, platform }) {
  $('#grade').textContent = report.grade;
  $('#grade-sr').textContent = report.grade;
  $('#score').textContent = String(report.score);
  $('#target').textContent = target;
  $('#meter').style.setProperty('--score', '0');
  // laisse le navigateur peindre 0 avant d'animer vers le score
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('#meter').style.setProperty('--score', String(report.score));
  }));

  renderCounts(report.counts);
  renderRules(report.results, platform);
  renderRawHeaders(headers, cookies);
}

function renderCounts(counts) {
  const list = $('#counts');
  list.replaceChildren();
  for (const status of ['fail', 'warn', 'pass']) {
    const item = document.createElement('li');
    const value = document.createElement('strong');
    value.textContent = String(counts[status]);
    item.append(value, ` ${countLabel(status, counts[status])}`);
    list.append(item);
  }
}

function countLabel(status, count) {
  const plural = count > 1 ? 's' : '';
  return { fail: `échec${plural}`, warn: 'à améliorer', pass: `conforme${plural}` }[status];
}

function renderRules(results, platform) {
  const list = $('#rule-list');
  const template = $('#rule-template');
  const sorted = [...results].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.weight - a.weight);

  list.replaceChildren(
    ...sorted.map((result, index) => {
      const node = template.content.firstElementChild.cloneNode(true);
      node.style.setProperty('--index', String(index));
      node.dataset.ruleId = result.id;

      const badge = node.querySelector('.status-badge');
      badge.dataset.status = result.status;
      badge.append(createIcon(STATUS_ICON[result.status]));
      const srLabel = document.createElement('span');
      srLabel.className = 'visually-hidden';
      srLabel.textContent = STATUS_LABEL[result.status];
      badge.append(srLabel);

      node.querySelector('.rule__title').textContent = result.title;
      node.querySelector('.rule__message').textContent = result.message;
      node.querySelector('.rule__category').textContent = result.category;
      node.querySelector('.rule__why').textContent = result.why;

      const details = node.querySelector('.rule__details');
      for (const text of result.details ?? []) {
        const li = document.createElement('li');
        li.textContent = text;
        details.append(li);
      }

      // pas de correctif à proposer pour une règle conforme ou non applicable
      if (result.status === 'pass' || result.status === 'skip') {
        node.querySelector('.fix').remove();
      } else {
        node.querySelector('.fix__note').textContent = result.note ?? '';
        node.querySelector('.fix').dataset.fixes = result.id;
        fillFix(node, result, platform);
      }
      // ouvre d'emblée les échecs : c'est là que l'utilisateur doit agir
      if (result.status === 'fail') node.querySelector('details').open = true;
      return node;
    }),
  );
}

function fillFix(node, result, platformId) {
  const platform = PLATFORMS.find((p) => p.id === platformId) ?? PLATFORMS[0];
  node.querySelector('.fix__file').textContent = platform.file;
  node.querySelector('.fix__code code').textContent = result.fixes?.[platform.id] ?? '';
}

/** Change la plateforme de tous les correctifs affichés. */
export function updateFixes(results, platformId) {
  for (const result of results) {
    const node = document.querySelector(`[data-rule-id="${CSS.escape(result.id)}"]`);
    if (node?.querySelector('.fix')) fillFix(node, result, platformId);
  }
}

export function renderPlatformPicker(selected, onChange) {
  const group = $('#platforms');
  group.replaceChildren(
    ...PLATFORMS.map((platform) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'segmented__btn';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(platform.id === selected));
      button.tabIndex = platform.id === selected ? 0 : -1;
      button.textContent = platform.label;
      button.dataset.platform = platform.id;
      return button;
    }),
  );

  group.onclick = (event) => {
    const button = event.target.closest('[data-platform]');
    if (button) select(button);
  };
  // navigation au clavier type « groupe radio » : flèches gauche/droite
  group.onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const buttons = [...group.children];
    const current = buttons.indexOf(document.activeElement);
    const next = buttons.at((current + (event.key === 'ArrowRight' ? 1 : -1)) % buttons.length);
    next.focus();
    select(next);
    event.preventDefault();
  };

  function select(button) {
    for (const other of group.children) {
      const isSelected = other === button;
      other.setAttribute('aria-checked', String(isSelected));
      other.tabIndex = isSelected ? 0 : -1;
    }
    onChange(button.dataset.platform);
  }
}

function renderRawHeaders(headers, cookies) {
  const body = $('#raw-headers');
  const rows = Object.entries(headers).sort(([a], [b]) => a.localeCompare(b));
  for (const cookie of cookies) rows.push(['set-cookie', cookie]);

  body.replaceChildren(
    ...rows.map(([name, value]) => {
      const row = document.createElement('tr');
      const nameCell = document.createElement('td');
      const valueCell = document.createElement('td');
      nameCell.textContent = name;
      valueCell.textContent = value;
      row.append(nameCell, valueCell);
      return row;
    }),
  );
}
