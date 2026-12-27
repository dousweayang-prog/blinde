// Découpe une Content-Security-Policy en directives et détecte ses faiblesses.

/** "default-src 'self'; script-src 'self' cdn.com" → Map { 'default-src' => ["'self'"], ... } */
export function parseCsp(policy) {
  const directives = new Map();
  for (const part of String(policy).split(';')) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (!name) continue;
    const key = name.toLowerCase();
    // la spécification ignore les directives en double : la première gagne
    if (!directives.has(key)) directives.set(key, sources);
  }
  return directives;
}

/** Sources effectives pour les scripts (script-src, sinon default-src). */
function scriptSources(directives) {
  return directives.get('script-src') ?? directives.get('default-src') ?? null;
}

/** Liste des problèmes trouvés, du plus grave au moins grave. */
export function auditCsp(policy) {
  const directives = parseCsp(policy);
  const issues = [];
  const scripts = scriptSources(directives);

  if (!scripts) {
    issues.push('Ni script-src ni default-src : les scripts ne sont pas restreints.');
  } else {
    const lower = scripts.map((source) => source.toLowerCase());
    const hasNonceOrHash = lower.some((source) => /^'(nonce|sha256|sha384|sha512)-/.test(source));
    const hasStrictDynamic = lower.includes("'strict-dynamic'");

    // avec un nonce ou un hash, les navigateurs modernes ignorent 'unsafe-inline'
    if (lower.includes("'unsafe-inline'") && !hasNonceOrHash) {
      issues.push("'unsafe-inline' autorise les scripts inline : la protection contre le XSS est très affaiblie.");
    }
    if (lower.includes("'unsafe-eval'")) {
      issues.push("'unsafe-eval' autorise eval() et new Function().");
    }
    if (!hasStrictDynamic) {
      if (lower.includes('*')) issues.push('Le joker * autorise des scripts depuis n’importe quel domaine.');
      for (const scheme of ['http:', 'https:', 'data:']) {
        if (lower.includes(scheme)) issues.push(`La source « ${scheme} » autorise des scripts depuis trop d’origines.`);
      }
    }
  }

  const objects = directives.get('object-src') ?? directives.get('default-src');
  if (!objects || !objects.map((s) => s.toLowerCase()).includes("'none'")) {
    issues.push("object-src devrait valoir 'none' (bloque les plugins type Flash/applets).");
  }
  if (!directives.has('base-uri')) {
    issues.push("base-uri manquant : une balise <base> injectée pourrait détourner les URL relatives.");
  }
  return { directives, issues };
}
