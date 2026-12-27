# Blindé

**Ton site est-il blindé ?** Blindé analyse les en-têtes de sécurité HTTP d'un site, explique chaque problème en français et donne le correctif prêt à copier pour Vercel, Netlify, Nginx, Apache ou Express.

[Démo en ligne](https://blinde.vercel.app) · ![Tests](https://github.com/dousweayang-prog/blinde/actions/workflows/test.yml/badge.svg)

![Capture d'écran de Blindé](assets/capture.png)

## Ce que Blindé vérifie

| Catégorie | Vérifications |
|---|---|
| Transport | HTTPS, redirection http → https (301/308), HSTS |
| Contenu | Content-Security-Policy (analyse directive par directive), anti-clickjacking, `nosniff`, CORS, `X-XSS-Protection` obsolète |
| Session | Attributs `Secure`, `HttpOnly`, `SameSite` des cookies |
| Confidentialité | `Referrer-Policy`, `Permissions-Policy`, fuites de versions (`Server`, `X-Powered-By`) |

Chaque règle donne une note pondérée. Le total donne une note de **A+ à F**.

Deux modes :

- **Par adresse** : une fonction serverless récupère les en-têtes du site.
- **Coller des en-têtes** : l'analyse se fait entièrement dans le navigateur, rien n'est envoyé. Pratique pour un site interne ou en local.

## Architecture

```
Navigateur ──(URL)──> /api/scan (fonction Vercel) ──> site analysé
          <──(en-têtes bruts, JSON)──
          ↓
   lib/analyze.js : règles + note + correctifs (exécuté dans le navigateur)
```

L'API ne fait que **récupérer** les en-têtes. Toute l'analyse vit dans `lib/`, un module pur (sans réseau) partagé entre le navigateur et les tests.

```
├── index.html
├── styles/main.css
├── scripts/            # interface (rendu sans innerHTML)
├── lib/                # moteur d'analyse partagé
│   ├── analyze.js
│   ├── score.js
│   ├── csp-parser.js
│   ├── parse-headers.js
│   ├── fixes.js
│   └── rules/          # une règle par fichier
├── api/
│   ├── scan.js         # fonction serverless
│   └── _lib/           # garde anti-SSRF, limitation du débit
└── tests/              # node:test, zéro dépendance
```

HTML, CSS et JavaScript natifs, sans framework. Une seule dépendance : [`undici`](https://github.com/nodejs/undici), côté serveur.

## Sécurité de l'outil

Un outil qui fait des requêtes vers n'importe quelle URL saisie par un inconnu est une cible idéale pour le **SSRF** (Server-Side Request Forgery). Voici les protections en place :

1. **Validation de l'URL** : `http`/`https` uniquement, ports 80 et 443, pas d'identifiants, longueur limitée.
2. **Blocage des adresses non publiques** : loopback, réseaux privés, lien local, métadonnées cloud (`169.254.169.254`), CGNAT… En IPv6, seule la plage publique `2000::/3` est acceptée, sans les adresses qui cachent une IPv4 (6to4, Teredo). Les encodages détournés (`2130706433`, `0x7f.0.0.1`) sont normalisés puis refusés.
3. **Anti DNS rebinding** : l'adresse IP est vérifiée **au moment de l'ouverture de la connexion** (fonction `lookup` personnalisée dans l'agent undici), pas seulement avant. Un DNS qui change de réponse entre-temps ne passe pas.
4. **Redirections suivies à la main**, chaque destination étant revalidée (max. 5).
5. **Ressources limitées** : 15 secondes maximum par analyse, corps de réponse jamais lu, 10 analyses par minute et par IP (compteur partagé avec Upstash Redis, sinon en mémoire dans chaque instance).
6. **Anti-XSS** : les valeurs d'en-têtes viennent de sites tiers non fiables. Elles sont affichées uniquement via `textContent`, jamais `innerHTML`. En plus, une CSP stricte (`script-src 'self'`) bloquerait toute injection.
7. **Blindé obtient A+ sur lui-même** (voir `vercel.json`).

Détail intéressant rencontré pendant le développement : une `BlockList` Node qui mélange des règles IPv4 et IPv6 compare aussi les IPv4 à la plage `::ffff:0:0/96`, ce qui bloquait **tout** l'IPv4. Les deux familles utilisent donc des listes séparées (voir `api/_lib/ssrf.js` et ses tests).

## Lancer en local

Prérequis : Node.js 20.18 ou plus, et la [CLI Vercel](https://vercel.com/docs/cli).

```bash
git clone https://github.com/TON-PSEUDO/blinde.git
cd blinde
npm install
npm test          # tests unitaires
npx vercel dev    # site + API sur http://localhost:3000
```

Sans les variables `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` (voir `.env.example`), la limitation du débit se fait en mémoire : c'est suffisant en local.

## Déployer

1. Pousse le dépôt sur GitHub.
2. Sur [vercel.com](https://vercel.com), importe le dépôt (aucun réglage de build nécessaire).
3. Conseillé en production, pour une limite de débit commune à toutes les instances : crée une base gratuite sur [Upstash](https://upstash.com) et ajoute les deux variables d'environnement dans le projet Vercel.

## Ajouter une règle

Voir [CONTRIBUTING.md](CONTRIBUTING.md). En résumé : un fichier dans `lib/rules/`, une ligne dans `lib/rules/index.js`, un test.

## Usage responsable

Blindé fait une requête HTTP ordinaire, comme un navigateur : c'est une analyse passive, pas un test d'intrusion. Analyse en priorité les sites que tu gères.

## Licence

[MIT](LICENSE) — Ayang Douswe, 2026.
