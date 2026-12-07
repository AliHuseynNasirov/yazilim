// "Wie oft nutzen Sie die Verkehrsmittel?" (Das Leben A1, 6-cı bölmə): nie / manchmal / oft / immer + mit dem / mit der …
// "Ich fahre immer mit der U-Bahn zur Arbeit. Und du?" DOM yoxdur — test olunur.

// Kitabdakı 6 nəqliyyat vasitəsi (sıra ilə). t — müəllimin öz cavabı (tezlik) və istəyə görə hara.
export const VEH = [
  { v: 'Bus', g: 'der', re: /\bbus+\b/, e: '🚌', az: 'avtobus', t: 'oft' },
  { v: 'U-Bahn', g: 'die', re: /\bu ?bahn\b|\bubahn\b/, e: '🚇', az: 'metro', t: 'immer', to: 'zur Arbeit' },
  { v: 'S-Bahn', g: 'die', re: /\b(s|es) ?bahn\b|\bsbahn\b/, e: '🚆', az: 'şəhərətrafı qatar', t: 'manchmal' },
  { v: 'Motorrad', g: 'das', re: /motor ?rad/, e: '🏍️', az: 'motosiklet', t: 'nie' },
  { v: 'E-Roller', g: 'der', re: /roller/, e: '🛴', az: 'elektrik samokat', t: 'manchmal' },
  { v: 'Fahrrad', g: 'das', re: /fahr ?rad/, e: '🚲', az: 'velosiped', t: 'oft', to: 'zum Sport' },
];
// Tezlik şkalası (kitab): − nie · manchmal · oft · immer +
export const FREQ = [
  { de: 'nie', az: 'heç vaxt', e: '⚪' },
  { de: 'manchmal', az: 'bəzən', e: '🟡' },
  { de: 'oft', az: 'tez-tez', e: '🟠' },
  { de: 'immer', az: 'həmişə', e: '🟢' },
];
export const MIT = { der: 'dem', das: 'dem', die: 'der' };
const ZU = { der: 'zum', das: 'zum', die: 'zur' };
export const withV = (x) => `mit ${MIT[x.g]} ${x.v}`; // mit dem Bus

export const tAsk = (x) => `Wie oft fährst du ${withV(x)}?`;
export const tAnswer = (x) => `Ich fahre ${x.t} ${withV(x)}${x.to ? ` ${x.to}` : ''}.`;
export const exAnswer = (x, f = 'oft') => `Ich fahre ${f} ${withV(x)}.`;
export const exAsk = (x) => `Und du? Wie oft fährst du ${withV(x)}?`;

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
function wordBefore(n, re) {
  const m = re.exec(n);
  if (!m) return null;
  const prev = n.slice(0, m.index).trim().split(' ');
  return prev[prev.length - 1] || null;
}
// mətndəki tezlik sözü (kitabdakı 4 söz; səs tanıma variantları ilə)
export function freqOf(text) {
  const n = norm(text);
  if (/\bimmer\b|\bimma\b/.test(n)) return 'immer';
  if (/\bmanch ?mal+\b|\bmanchmahl\b/.test(n)) return 'manchmal';
  if (/\boft\b|\bofft\b/.test(n)) return 'oft';
  if (/\bnie\b|\bnih\b/.test(n)) return 'nie';
  return null;
}
const FREQ_HELP = 'Nə qədər tez-tez? Kitabdakı sözlərlə: nie (heç vaxt) · manchmal (bəzən) · oft (tez-tez) · immer (həmişə).';

// nəqliyyat vasitəsi + artikl (mit dem / mit der)
function vehErr(n, x) {
  if (!x.re.test(n)) {
    const o = VEH.find((y) => y !== x && y.re.test(n));
    return o ? `İndi "${x.v}" haqqında danışırıq ("${o.v}" yox): "${withV(x)}".` : `Nə ilə? — "${withV(x)}".`;
  }
  const w = wordBefore(n, x.re);
  if (w === MIT[x.g]) return /\bmit\b/.test(n) ? null : `"mit" lazımdır: "${withV(x)}".`;
  if (w === 'e' && x.v === 'E-Roller') {
    const w2 = wordBefore(n, /\be roller/);
    if (w2 === MIT[x.g]) return null;
    if (['der', 'die', 'das', 'den', 'dem', 'mit'].includes(w2)) return `"mit" Dativ istəyir: ${x.g} ${x.v} → "${withV(x)}" ("${w2 === 'mit' ? 'artiklsız' : w2}" yox).`;
    return `"${withV(x)}" de.`;
  }
  if (w === 'mit' || ['der', 'die', 'das', 'den', 'dem'].includes(w)) return `"mit" Dativ istəyir: ${x.g} ${x.v} → "${withV(x)}" ("${w === 'mit' ? 'artiklsız' : w}" yox).`;
  return `"${withV(x)}" de.`;
}
// istəyə görə hara: "zur Arbeit", "zum Deutschkurs" … — deyilibsə zum / zur yoxlanır
const DEST = [
  { d: 'Arbeit', g: 'die', re: /\barbeit\b/ },
  { d: 'Universität', g: 'die', re: /universitat|\buni\b/ },
  { d: 'Schule', g: 'die', re: /\bschule\b/ },
  { d: 'Deutschkurs', g: 'der', re: /deutsch ?kurs/ },
  { d: 'Sport', g: 'der', re: /\bsport\b/ },
  { d: 'Supermarkt', g: 'der', re: /supermarkt/ },
  { d: 'Bahnhof', g: 'der', re: /bahnhof/ },
  { d: 'Museum', g: 'das', re: /museum/ },
];
function destErr(n) {
  for (const x of DEST) {
    if (!x.re.test(n)) continue;
    const w = wordBefore(n, x.re);
    if (['zum', 'zur', 'zu'].includes(w) && w !== ZU[x.g]) return `"${x.g} ${x.d}" → zu + Dativ: "${ZU[x.g]} ${x.d}" ("${w}" yox).`;
  }
  return null;
}

// 1) Şagird cavab verir: "Ich fahre oft mit dem Bus (zur Arbeit)."
export function checkAnswer(text, x) {
  const n = norm(text);
  const f = freqOf(text);
  const ex = exAnswer(x, f || 'oft');
  if (/\bich (fahrst|fahrt|fahren)\b/.test(n)) return { ok: false, az: `"ich" ilə: "ich fahre" ("fährst" — du, "fährt" — er üçündür). "${ex}"` };
  if (/\bdu fahrst\b/.test(n) && !/\bich fahre\b|\bfahre ich\b/.test(n)) return { ok: false, az: `Sual "du" ilədir — cavabı "ich" ilə ver: "${ex}"` };
  if (/^(nie|manchmal|oft|immer) ich fahre\b/.test(n)) return { ok: false, az: `Tezlik əvvəldədirsə, fel ikinci yerdədir: "${f.charAt(0).toUpperCase() + f.slice(1)} fahre ich ${withV(x)}." və ya "${ex}"` };
  if (!/\bich fahre\b|\bfahre ich\b/.test(n)) return { ok: false, az: `Cavab belə başlayır: "Ich fahre …" — "${ex}"` };
  if (!f) {
    if (/\bnicht\b/.test(n)) return { ok: false, az: `"nicht" yox, tezlik sözü: "nie" (heç vaxt): "Ich fahre nie ${withV(x)}."` };
    return { ok: false, az: `${FREQ_HELP} "${ex}"` };
  }
  const v = vehErr(n, x);
  if (v) return { ok: false, az: `${v} "${ex}"` };
  const d = destErr(n);
  if (d) return { ok: false, az: `${d} "${ex}"` };
  return { ok: true, f };
}
// 2) Şagird soruşur: "Und du? Wie oft fährst du mit dem Bus?" (və ya sadəcə "Und du?")
export function checkAsk(text, x) {
  const n = norm(text);
  const ex = exAsk(x);
  if (/\bwie oft (fahrst du|fahren sie|fahrt ihr|nutzt du|nutzen sie)\b/.test(n)) {
    if (/\bnutz/.test(n)) return { ok: true }; // "Wie oft nutzt du den Bus?" — Akkusativ, olar
    if (!x.re.test(n)) {
      const o = VEH.find((y) => y !== x && y.re.test(n));
      if (o) return { ok: false, az: `İndi "${x.v}" haqqında soruş ("${o.v}" yox): "${ex}"` };
      return /\b(und du|und sie|und dir)\b/.test(n) ? { ok: true } : { ok: false, az: `Nə ilə? — "${ex}"` };
    }
    const v = vehErr(n, x);
    return v ? { ok: false, az: `${v} "${ex}"` } : { ok: true };
  }
  if (/\bwie oft (fahrt|fahre|fahren) du\b/.test(n)) return { ok: false, az: `"du" ilə: "fährst": "${ex}"` };
  if (/\bwie oft du fahrst\b|\bdu fahrst\b/.test(n)) return { ok: false, az: `Sualda fel ikinci yerdədir: "${ex}"` };
  if (/\bwie (fahrst du|fahren sie)\b/.test(n)) return { ok: false, az: `"Nə qədər tez-tez?" — "Wie oft …?": "${ex}"` };
  if (/^(und du|und sie)$/.test(n)) return { ok: true }; // kitabdakı kimi: "Und du?"
  return { ok: false, az: `İndi sən soruş: "${ex}"` };
}
