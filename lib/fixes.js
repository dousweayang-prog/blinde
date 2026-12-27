// Génère les correctifs prêts à copier pour chaque plateforme.

export const PLATFORMS = [
  { id: 'vercel', label: 'Vercel', file: 'vercel.json' },
  { id: 'netlify', label: 'Netlify', file: 'netlify.toml' },
  { id: 'nginx', label: 'Nginx', file: 'nginx.conf (bloc server)' },
  { id: 'apache', label: 'Apache', file: '.htaccess' },
  { id: 'express', label: 'Express', file: 'server.js' },
];

/** Correctif standard pour ajouter un en-tête de réponse. */
export function headerFix(name, value) {
  const json = JSON.stringify(value);
  return {
    vercel: `{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [{ "key": "${name}", "value": ${json} }]
    }
  ]
}`,
    netlify: `[[headers]]
  for = "/*"
  [headers.values]
    ${name} = ${json}`,
    nginx: `add_header ${name} ${json} always;`,
    apache: `<IfModule mod_headers.c>
  Header always set ${name} ${json}
</IfModule>`,
    express: `app.use((req, res, next) => {
  res.setHeader('${name}', ${json});
  next();
});`,
  };
}

/** Correctif pour retirer un en-tête qui révèle la technologie utilisée. */
export function removeHeaderFix(name) {
  return {
    vercel: `// Vercel n'ajoute pas ${name} lui-même.
// Vérifie ton framework ou ton serveur d'origine.`,
    netlify: `// Netlify n'ajoute pas ${name} lui-même.
// Vérifie ton framework ou tes fonctions.`,
    nginx: name.toLowerCase() === 'server' ? 'server_tokens off;' : `proxy_hide_header ${name};\nfastcgi_hide_header ${name};`,
    apache: name.toLowerCase() === 'server'
      ? 'ServerTokens Prod\nServerSignature Off'
      : `<IfModule mod_headers.c>\n  Header always unset ${name}\n</IfModule>`,
    express: name.toLowerCase() === 'x-powered-by' ? "app.disable('x-powered-by');" : `res.removeHeader('${name}');`,
  };
}
