# Contribuer

Merci de ton intérêt. Le plus simple pour commencer : **ajouter une règle**.

## Ajouter une règle

1. Crée `lib/rules/ma-regle.js` :

```js
import { headerFix } from '../fixes.js';

export default {
  id: 'ma-regle',
  title: 'Nom affiché',
  category: 'Contenu',       // Transport, Contenu, Session ou Confidentialité
  weight: 5,                 // importance dans la note
  why: 'Ce que l’en-tête protège, en une ou deux phrases simples.',
  check({ headers, cookies, isHttps, httpsRedirect }) {
    // headers : noms en minuscules
    return { status: 'pass', message: 'Résumé court.', details: [] };
    // status : 'pass' | 'warn' | 'fail' | 'skip' (skip = ne compte pas dans la note)
  },
  fixes: headerFix('Nom-De-L-En-Tete', 'valeur recommandée'),
};
```

2. Importe-la dans `lib/rules/index.js`.
3. Ajoute des tests dans `tests/rules.test.js` (un cas pass, un cas fail au minimum).
4. Lance `npm test`.

## Règles de code

- HTML, CSS et JavaScript natifs, pas de framework.
- Noms de variables et fonctions en anglais, commentaires en français.
- Aucun `innerHTML` avec des données externes.
- Une pull request = un sujet.
