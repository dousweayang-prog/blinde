// Applique toutes les règles à un jeu d'en-têtes. Fonction pure :
// même entrée, même sortie, aucun réseau. Utilisée par le navigateur et les tests.
import { rules } from './rules/index.js';
import { computeScore } from './score.js';

/**
 * @param {object} input
 * @param {Record<string,string>} input.headers  en-têtes, noms en minuscules
 * @param {string[]} [input.cookies]              valeurs brutes de Set-Cookie
 * @param {boolean|null} [input.isHttps]          null si inconnu
 * @param {object|null} [input.httpsRedirect]     résultat du test http:// (null si non testé)
 */
export function analyze({ headers = {}, cookies = [], isHttps = null, httpsRedirect = null }) {
  const normalized = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const context = { headers: normalized, cookies, isHttps, httpsRedirect };

  const results = rules.map((rule) => {
    let outcome;
    try {
      outcome = rule.check(context);
    } catch {
      outcome = { status: 'skip', message: 'Analyse impossible pour cette règle.' };
    }
    return {
      id: rule.id,
      title: rule.title,
      category: rule.category,
      weight: rule.weight,
      why: rule.why,
      note: rule.note ?? null,
      fixes: rule.fixes,
      details: [],
      ...outcome,
    };
  });

  const counts = { pass: 0, warn: 0, fail: 0, skip: 0 };
  for (const result of results) counts[result.status] += 1;

  return { ...computeScore(results), counts, results };
}
