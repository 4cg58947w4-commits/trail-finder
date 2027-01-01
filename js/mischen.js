// Zusammenführen zweier Geräte: je Eintrag gewinnt der jüngere Stand, Gelöschtes bleibt gelöscht, bis es jemand neu anlegt
export function fuehreZusammen(hier, dort) {
  const aus = { eintraege: {}, gpx: {}, bilder: {}, geloescht: { ...dort.geloescht } }, jung = (a, b) => (a?.stand || a?.zeit || '') >= (b?.stand || b?.zeit || '') ? a || b : b;
  for (const [k, z] of Object.entries(hier.geloescht || {})) if (z > (aus.geloescht[k] || '')) aus.geloescht[k] = z;
  for (const l of ['eintraege', 'gpx', 'bilder']) for (const k of new Set([...Object.keys(hier[l] || {}), ...Object.keys(dort[l] || {})])) { const w = jung(hier[l]?.[k], dort[l]?.[k]); if ((aus.geloescht[l + '/' + k] || '') < (w.stand || w.zeit || '0')) aus[l][k] = w; }
  return aus;
}
export const gleich = (a, b) => { const f = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v); return f(a) === f(b); };
