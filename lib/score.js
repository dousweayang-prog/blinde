// Calcul de la note : chaque règle rapporte son poids si elle passe,
// la moitié si elle avertit, rien si elle échoue. Les règles « skip » ne comptent pas.

const FACTORS = { pass: 1, warn: 0.5, fail: 0 };
const GRADES = [
  [95, 'A+'],
  [85, 'A'],
  [70, 'B'],
  [55, 'C'],
  [40, 'D'],
  [0, 'F'],
];

export function computeScore(results) {
  let earned = 0;
  let possible = 0;
  for (const result of results) {
    if (!(result.status in FACTORS)) continue;
    earned += result.weight * FACTORS[result.status];
    possible += result.weight;
  }
  const score = possible === 0 ? 0 : Math.round((earned / possible) * 100);
  const grade = GRADES.find(([min]) => score >= min)[1];
  return { score, grade };
}
