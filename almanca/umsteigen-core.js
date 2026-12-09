// "Variieren Sie den Dialog" (Das Leben A1, Kursbuch S. 85, 4c): yol soruşmaq — marşrut, nömrə, harada dəyişmək (umsteigen).
// "Sie fahren mit dem Bus 4. Dann fahren Sie mit der U-Bahn zum Hauptbahnhof." — "Sie steigen am Theaterplatz um und fahren mit der U2 weiter."
// DOM yoxdur — test olunur.

// Kitabdakı 4 əlaqə (Verbindung) — cədvəldəki kimi
export const CONNS = [
  {
    to: { n: 'Stadtpark', g: 'der', re: /stadt ?park/ },
    legs: [
      { k: 'U', no: 3, from: 'Universität', dir: 'Marktplatz', dep: '15:47', arr: '15:55', min: 8, stop: 'U Marktplatz' },
      { k: 'Bus', no: 4, from: 'Marktplatz', dir: 'Hauptbahnhof', dep: '16:01', arr: '16:05', min: 4, stop: 'Stadtpark' },
    ],
    walk: 5,
    at: { n: 'Marktplatz', re: /markt ?platz/ },
  },
  {
    to: { n: 'Theater', g: 'das', re: /\btheater\b/ },
    legs: [
      { k: 'Bus', no: 100, from: 'Marktstraße', dir: 'Marktplatz', dep: '10:03', arr: '10:10', min: 7, stop: 'Bahnhof' },
      { k: 'U', no: 4, from: 'U-Bahnhof', dir: 'Stadtpark', dep: '10:16', arr: '10:23', min: 7, stop: 'Theater' },
    ],
    walk: 2,
    at: { n: 'Bahnhof', re: /\bbahnhof\b/ },
  },
  {
    to: { n: 'Goethestraße', g: 'die', re: /go?the ?stra|gote ?stra/ },
    legs: [
      { k: 'Bus', no: 5, from: 'Museum', dir: 'Universität', dep: '19:45', arr: '19:56', min: 11, stop: 'Stadtpark' },
      { k: 'U', no: 1, from: 'U Stadtpark', dir: 'Hauptbahnhof', dep: '20:02', arr: '20:10', min: 8, stop: 'Goethestraße' },
    ],
    walk: 4,
    at: { n: 'Stadtpark', re: /stadt ?park/ },
  },
  {
    to: { n: 'Stadtpark', g: 'der', re: /stadt ?park/ },
    legs: [
      { k: 'U', no: 2, from: 'Marktstraße', dir: 'Stadtpark', dep: '07:02', arr: '07:09', min: 7, stop: 'U Museum' },
      { k: 'Bus', no: 18, from: 'Museum', dir: 'Universität', dep: '07:15', arr: '07:26', min: 11, stop: 'Stadtpark' },
    ],
    walk: 3,
    at: { n: 'Museum', re: /museum/ },
  },
];
const PLACES = [
  { n: 'Marktplatz', re: /markt ?platz/ },
  { n: 'Bahnhof', re: /\bbahnhof\b/ },
  { n: 'Stadtpark', re: /stadt ?park/ },
  { n: 'Museum', re: /museum/ },
  { n: 'Theater', re: /\btheater/ },
  { n: 'Universität', re: /universitat/ },
  { n: 'Goethestraße', re: /go?the ?stra|gote ?stra/ },
];
const ZU = { der: 'zum', das: 'zum', die: 'zur' };
const ART = { U: 'der', Bus: 'dem' }; // mit der U3 · mit dem Bus 4

export const lineName = (l) => (l.k === 'U' ? `U${l.no}` : `Bus ${l.no}`);
export const withLine = (l) => `mit ${ART[l.k]} ${lineName(l)}`; // mit dem Bus 4 · mit der U3
export const withType = (l) => (l.k === 'U' ? 'mit der U-Bahn' : 'mit dem Bus');
export const destOf = (c) => `${ZU[c.to.g]} ${c.to.n}`; // zum Stadtpark
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// dialoq (kitabdakı kimi): A — müəllim (yolu soruşur), B — şagird (cədvələ baxıb izah edir)
export const tOpen = (c) => `Entschuldigung, können Sie mir helfen? Ich möchte ${destOf(c)}.`;
export const tWhere = () => 'Und wo steige ich um?';
export const tThanks = () => 'Vielen Dank!';
export const exRoute = (c) => `${cap(destOf(c))}? Moment, ich sehe mal nach. Also … Sie fahren ${withLine(c.legs[0])}. Dann fahren Sie ${withType(c.legs[1])} ${destOf(c)}.`;
export const exChange = (c) => `Sie steigen am ${c.at.n} um und fahren ${withLine(c.legs[1])} weiter.`;

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä|ae/g, 'a')
    .replace(/ö|oe/g, 'o')
    .replace(/ü|ue/g, 'u')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const NUMW = { eins: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, funf: 5, achtzehn: 18, hundert: 100, einhundert: 100 };
const NUM = '(\\d+|eins|zwei|zwo|drei|vier|funf|achtzehn|einhundert|hundert)';
const toNum = (x) => (x == null ? null : /^\d+$/.test(x) ? Number(x) : NUMW[x]);
function wordBefore(n, idx) {
  const prev = n.slice(0, idx).trim().split(' ');
  return prev[prev.length - 1] || null;
}
// mətndəki nəqliyyat xətləri sıra ilə: [{k:'U'|'Bus', no, art}]
export function linesIn(text) {
  const n = norm(text);
  const re = new RegExp(`\\bu ?bahn\\b(?: (?:linie|nummer))?(?: ${NUM}\\b)?|\\bu ?${NUM}\\b|\\bbus(?: (?:linie|nummer))?(?: ${NUM}\\b)?`, 'g');
  const out = [];
  let m;
  while ((m = re.exec(n))) {
    const k = m[0].startsWith('bus') ? 'Bus' : 'U';
    const no = toNum(m[1] || m[2] || m[3]);
    const prevL = out[out.length - 1];
    // "mit der U-Bahn U3" → bir xətt
    if (prevL && prevL.k === k && prevL.no == null && no != null && m.index - prevL.end <= 1) {
      prevL.no = no;
      prevL.end = m.index + m[0].length;
      continue;
    }
    out.push({ k, no, art: wordBefore(n, m.index), end: m.index + m[0].length });
  }
  return out;
}
const legErr = (got, l, needNo) => {
  if (!got) return `"${withLine(l)}" de.`;
  if (got.k !== l.k) return `Cədvələ bax: burada ${l.k === 'U' ? 'U-Bahn' : 'avtobus'} — "${withLine(l)}" (${got.k === 'U' ? 'U-Bahn' : 'avtobus'} yox).`;
  if (got.no == null && needNo) return `Marşrutun nömrəsini de: "${withLine(l)}".`;
  if (got.no != null && got.no !== l.no) return `Cədvələ bax: "${lineName(l)}" (${got.k === 'U' ? 'U' : 'Bus '}${got.no} yox): "${withLine(l)}".`;
  if (got.art !== ART[l.k]) {
    if (['mit', 'der', 'die', 'das', 'den', 'dem'].includes(got.art)) return `"mit" Dativ istəyir: ${l.k === 'U' ? 'die U-Bahn → "mit der U…"' : 'der Bus → "mit dem Bus …"'} ("${got.art === 'mit' ? 'artiklsız' : got.art}" yox).`;
    return `"${withLine(l)}" de ("mit" + Dativ).`;
  }
  return null;
};

// 1) Şagird marşrutu izah edir: "Sie fahren mit der U3. Dann fahren Sie mit dem Bus zum Stadtpark."
export function checkRoute(text, c) {
  const n = norm(text);
  const ex = exRoute(c);
  const [l1, l2] = c.legs;
  if (/\bdu fahrst\b|\bfahrst du\b/.test(n)) return { ok: false, az: `Rəsmi danış — "Sie": "Sie fahren …". "${ex}"` };
  if (/\bsie (fahrt|fahrst|fahre)\b/.test(n)) return { ok: false, az: `"Sie" ilə: "Sie fahren". "${ex}"` };
  if (!/\bsie fahren\b|\bfahren sie\b/.test(n)) return { ok: false, az: `Belə izah et: "Sie fahren ${withLine(l1)}. Dann fahren Sie …" — "${ex}"` };
  const L = linesIn(text);
  if (!L.length) return { ok: false, az: `Nə ilə? Cədvələ bax: əvvəl "${withLine(l1)}", sonra "${withType(l2)}". "${ex}"` };
  // əvvəlcə ikinci xətti desə
  if (L[0].k === l2.k && L[0].no === l2.no && l1.k !== l2.k) return { ok: false, az: `Sıra ilə: əvvəl "${withLine(l1)}", sonra "${withType(l2)}". "${ex}"` };
  const e1 = legErr(L[0], l1, true);
  if (e1) return { ok: false, az: `${e1} "${ex}"` };
  if (!L[1]) return { ok: false, az: `Sonra nə ilə? — "Dann fahren Sie ${withType(l2)} ${destOf(c)}." "${ex}"` };
  const e2 = legErr(L[1], l2, false);
  if (e2) return { ok: false, az: `${e2} "${ex}"` };
  // hara: zum / zur
  const m = c.to.re.exec(n);
  if (!m) {
    const o = PLACES.find((p) => p.n !== c.to.n && p.re.test(n));
    return { ok: false, az: `${o ? `Turist "${c.to.n}"-a getmək istəyir (${o.n} yox). ` : ''}Sonda hara getdiyini de: "${destOf(c)}". "${ex}"` };
  }
  const w = wordBefore(n, m.index);
  if (w !== ZU[c.to.g]) {
    if (['zum', 'zur', 'zu', 'nach', 'in', 'ins', 'dem', 'der', 'die', 'das'].includes(w)) return { ok: false, az: `${c.to.g} ${c.to.n} → zu + Dativ: "${destOf(c)}" ("${w}" yox). "${ex}"` };
    return { ok: false, az: `"${destOf(c)}" de. "${ex}"` };
  }
  return { ok: true };
}
// 2) Şagird harada dəyişəcəyini deyir: "Sie steigen am Marktplatz um und fahren mit dem Bus 4 weiter."
export function checkChange(text, c) {
  const n = norm(text);
  const ex = exChange(c);
  const l2 = c.legs[1];
  if (/\bdu steigst\b|\bsteigst du\b/.test(n)) return { ok: false, az: `Rəsmi danış — "Sie": "Sie steigen … um". "${ex}"` };
  if (/\bsie (umsteigen|umsteigt)\b/.test(n)) return { ok: false, az: `"umsteigen" ayrılır: "Sie steigen am ${c.at.n} um". "${ex}"` };
  if (!/\bsteigen\b/.test(n)) return { ok: false, az: `"umsteigen" — "Sie steigen am ${c.at.n} um …". "${ex}"` };
  if (!c.at.re.test(n)) {
    const o = PLACES.find((p) => p.n !== c.at.n && p.re.test(n));
    return { ok: false, az: `Cədvələ bax: dəyişmə yeri — ${c.at.n}${o ? ` (${o.n} yox)` : ''}. "${ex}"` };
  }
  const w = wordBefore(n, c.at.re.exec(n).index);
  if (w !== 'am' && !/\ban dem\b/.test(n)) {
    if (['an', 'der', 'die', 'das', 'im', 'in', 'zum', 'zur', 'bei', 'beim', 'auf'].includes(w)) return { ok: false, az: `Harada? — "am ${c.at.n}" (an + dem = am; "${w}" yox). "${ex}"` };
    return { ok: false, az: `"am ${c.at.n}" de. "${ex}"` };
  }
  if (!/\bum\b/.test(n)) return { ok: false, az: `Ayrılan ön şəkilçi sona gedir: "Sie steigen am ${c.at.n} UM …". "${ex}"` };
  const L = linesIn(text);
  const got = L.find((x) => x.k === l2.k) || L[0];
  const e = legErr(got, l2, true);
  if (e) return { ok: false, az: `${e} "${ex}"` };
  if (!/\bweiter\b/.test(n)) return { ok: false, az: `"weiterfahren" — "weiter" sona gedir: "… und fahren ${withLine(l2)} weiter." "${ex}"` };
  return { ok: true };
}
