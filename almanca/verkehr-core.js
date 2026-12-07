// "Verkehrsmittel" (Das Leben A1, 6-cı bölmə): Wie kommst du zum Deutschkurs / zur …? — Ich fahre mit dem Bus zum Deutschkurs.
// mit + Dativ (dem / der), zu + Dativ (zum / zur). DOM yoxdur — test olunur.

// Kitabdakı cədvəl (5 sətir, sıra ilə)
export const ROWS = [
  { v: 'Bus', vg: 'der', vre: /\bbus\b|\bbuss\b/, ve: '🚌', vaz: 'avtobus', d: 'Deutschkurs', dg: 'der', dre: /deutsch ?kurs/, de: '📚', daz: 'alman dili kursu', dto: 'kursa' },
  { v: 'Fahrrad', vg: 'das', vre: /fahr ?rad|\brad\b/, ve: '🚲', vaz: 'velosiped', d: 'Sport', dg: 'der', dre: /\bsport\b/, de: '⚽', daz: 'idman', dto: 'idmana' },
  { v: 'Auto', vg: 'das', vre: /\bauto\b/, ve: '🚗', vaz: 'maşın', d: 'Museum', dg: 'das', dre: /museum/, de: '🏛️', daz: 'muzey', dto: 'muzeyə' },
  { v: 'U-Bahn', vg: 'die', vre: /\bu ?bahn\b|\bubahn\b/, ve: '🚇', vaz: 'metro', d: 'Arbeit', dg: 'die', dre: /\barbeit\b/, de: '💼', daz: 'iş', dto: 'işə' },
  { v: 'S-Bahn', vg: 'die', vre: /\b(s|es) ?bahn\b|\bsbahn\b/, ve: '🚆', vaz: 'şəhərətrafı qatar', d: 'Universität', dg: 'die', dre: /universitat|\buni\b/, de: '🎓', daz: 'universitet', dto: 'universitetə' },
];
export const MIT = { der: 'dem', das: 'dem', die: 'der' }; // mit + Dativ
export const ZU = { der: 'zum', das: 'zum', die: 'zur' }; // zu + Dativ
export const vehicle = (r) => `mit ${MIT[r.vg]} ${r.v}`; // mit dem Bus
export const dest = (r) => `${ZU[r.dg]} ${r.d}`; // zum Deutschkurs

export const askLine = (r) => `Wie kommst du ${dest(r)}?`;
export const answerLine = (r) => `Ich fahre ${vehicle(r)} ${dest(r)}.`;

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
// sözdən əvvəlki söz (artikl / zum / zur)
function wordBefore(n, re) {
  const m = re.exec(n);
  if (!m) return null;
  const prev = n.slice(0, m.index).trim().split(' ');
  return prev[prev.length - 1] || null;
}
const destErr = (n, r) => {
  if (!r.dre.test(n)) {
    const o = ROWS.find((x) => x !== r && x.dre.test(n));
    return o ? `Cədvələ bax: bu sətirdə "${dest(r)}" ("${o.d}" yox).` : `Hara? — "${dest(r)}".`;
  }
  const w = wordBefore(n, r.dre);
  const good = ZU[r.dg];
  if (w === good) return null;
  if (['zum', 'zur', 'zu', 'nach', 'in', 'ins', 'zu der', 'zu dem'].includes(w) || w === 'dem' || w === 'der') return `"${r.dg} ${r.d}" → zu + Dativ: "${dest(r)}" ("${w}" yox). ${r.dg === 'die' ? 'zu + der = zur' : 'zu + dem = zum'}.`;
  return `"${dest(r)}" de ("zu" + Dativ: ${r.dg === 'die' ? 'zur' : 'zum'}).`;
};

// 1) Şagird soruşur: "Wie kommst du zum Deutschkurs?"
export function checkAsk(text, r) {
  const n = norm(text);
  if (!/\bwie\b/.test(n)) return { ok: false, az: `"Wie …?" ilə soruş: "${askLine(r)}"` };
  if (!/\bwie (kommst du|kommen sie|kommt ihr|fahrst du|fahren sie)\b/.test(n)) {
    if (/\bwie (kommt|komme|kommen) du\b/.test(n)) return { ok: false, az: `"du" ilə: "kommst": "${askLine(r)}"` };
    if (/\bwie du kommst\b/.test(n)) return { ok: false, az: `Sualda fel ikinci yerdədir: "${askLine(r)}"` };
    return { ok: false, az: `Soruş: "${askLine(r)}"` };
  }
  const e = destErr(n, r);
  if (e) return { ok: false, az: `${e} — "${askLine(r)}"` };
  return { ok: true };
}
// 2) Şagird cavab verir: "Ich fahre mit dem Bus zum Deutschkurs."
export function checkAnswer(text, r) {
  const n = norm(text);
  const ex = answerLine(r);
  if (/\bich (fahrst|fahrt|fahren)\b/.test(n)) return { ok: false, az: `"ich" ilə: "ich fahre" ("fährst" — du, "fährt" — er üçündür). "${ex}"` };
  if (!/\bich (fahre|komme)\b|\b(fahre|komme) ich\b/.test(n)) return { ok: false, az: `Cavab belə başlayır: "Ich fahre …" — "${ex}"` };
  if (!r.vre.test(n)) {
    const o = ROWS.find((x) => x !== r && x.vre.test(n));
    return { ok: false, az: o ? `Cədvələ bax: bu sətirdə "${vehicle(r)}" ("${o.v}" yox). "${ex}"` : `Nə ilə? — "${vehicle(r)}". "${ex}"` };
  }
  const w = wordBefore(n, r.vre);
  if (w !== MIT[r.vg]) {
    if (w === 'mit' || ['den', 'das', 'die', 'dem', 'der'].includes(w)) return { ok: false, az: `"mit" Dativ istəyir: ${r.vg} ${r.v} → "${vehicle(r)}" ("${w === 'mit' ? 'artiklsız' : w}" yox). "${ex}"` };
    return { ok: false, az: `"${vehicle(r)}" de. "${ex}"` };
  }
  if (!/\bmit\b/.test(n)) return { ok: false, az: `"mit" lazımdır: "${vehicle(r)}". "${ex}"` };
  const e = destErr(n, r);
  if (e) return { ok: false, az: `${e} "${ex}"` };
  return { ok: true };
}
