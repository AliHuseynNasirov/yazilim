// "Sehenswürdigkeiten in Berlin" (Das Leben A1, 6-cı bölmə): Wie findest du den / die / das …? — Ich finde … o.k. / super / toll / total toll / absolut klasse.
// DOM yoxdur — test olunur.

// Kitabdakı 6 şəkil (sıra ilə). g — cins; akk — Akkusativ ("Wie findest du DEN Potsdamer Platz?"); pron — "Ich finde IHN …"
// stars — Johanna-nın qiyməti (kitabdakı "Meine Favoriten"); Weltzeituhr siyahıda yoxdur — 2.
export const PLACES = [
  { id: 'kuppel', img: 'images/berlin/kuppel.jpg', credit: "Fulvio Spada from Torino, Italy, CC BY-SA 2.0", src: "https://commons.wikimedia.org/wiki/File:The_Reichstag_dome_(11851173483).jpg", n: 'Kuppel im Reichstag', g: 'die', e: '🏛️', az: 'Reyxstaq binasının şüşə günbəzi', note: 'Mein Tipp: die Kuppel im Reichstag', re: /k[uo]p+el/, stars: 3 },
  { id: 'potsdamer', img: 'images/berlin/potsdamer.jpg', credit: "Tuxyso, CC BY-SA 3.0", src: "https://commons.wikimedia.org/wiki/File:Potsdamer-Platz-Hochhaeuser-2015.jpg", n: 'Potsdamer Platz', g: 'der', e: '🏙️', az: 'Potsdam meydanı — çox müasir', note: 'Der Potsdamer Platz: sehr modern!', re: /\bpo(ts|st|s|z)dam+er?\b|\bpotsdam\b/, stars: 1 },
  { id: 'weltzeituhr', img: 'images/berlin/weltzeituhr.jpg', credit: "Christian Wolf (www.c-w-design.de), CC BY-SA 3.0 de", src: "https://commons.wikimedia.org/wiki/File:Urania-Weltzeituhr_auf_dem_Alexanderplatz_in_Berlin_2015.jpg", n: 'Weltzeituhr', g: 'die', e: '🕐', az: 'Dünya saatı (Alexanderplatz-da görüş yeri)', note: 'Unser Treffpunkt an der Weltzeituhr', re: /welt ?zeit/, stars: 2 },
  { id: 'museumsinsel', img: 'images/berlin/museumsinsel.jpg', credit: "Diego Delso, CC BY-SA 4.0", src: "https://commons.wikimedia.org/wiki/File:Museo_Bode,_Berl%C3%ADn,_Alemania,_2016-04-22,_DD_30.jpg", n: 'Museumsinsel', g: 'die', e: '🏛', az: 'Muzeylər adası', note: 'Die Museumsinsel', re: /museum/, stars: 3 },
  { id: 'fernsehturm', img: 'images/berlin/fernsehturm.jpg', credit: "Arild Vågen, CC BY-SA 3.0", src: "https://commons.wikimedia.org/wiki/File:Berliner_Fernsehturm_November_2013.jpg", n: 'Fernsehturm', g: 'der', e: '🗼', az: 'Televiziya qülləsi (Alexanderplatz)', note: 'Der Fernsehturm am Alexanderplatz', re: /fern ?seh/, stars: 1 },
  { id: 'checkpoint', img: 'images/berlin/checkpoint.jpg', credit: "Jorge Franganillo, CC BY 3.0", src: "https://commons.wikimedia.org/wiki/File:Checkpoint_Charlie_-_panoramio_(3).jpg", n: 'Checkpoint Charlie', g: 'der', e: '🚧', az: 'Çekpoint Çarli — keçmiş sərhəd məntəqəsi', note: 'Der Checkpoint Charlie', re: /check ?point|tschekpoint|charlie|tscharli/, stars: 2 },
];
export const AKK = { der: 'den', die: 'die', das: 'das' };
export const PRON = { der: 'ihn', die: 'sie', das: 'es' };
export const akkOf = (p) => `${AKK[p.g]} ${p.n}`; // den Potsdamer Platz

// Qiymət şkalası (kitab): 👍 o.k. · 👍👍 super/toll · 👍👍👍 total toll/absolut klasse
export const RATINGS = [
  { stars: 1, de: ['o.k.'], show: 'o.k.' },
  { stars: 2, de: ['super', 'toll'], show: 'super / toll' },
  { stars: 3, de: ['total toll', 'absolut klasse'], show: 'total toll / absolut klasse' },
];
export const thumbs = (n) => '👍'.repeat(n);

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä|ae/g, 'a')
    .replace(/ö|oe/g, 'o')
    .replace(/ü|ue/g, 'u')
    .replace(/o\.\s?k\.?/g, 'ok')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
// Mətndəki qiymət: 3 / 2 / 1 / null
export function ratingOf(text) {
  const n = norm(text);
  if (/\b(total|totally|voll) toll\b|\babsolut (klasse|toll|super)\b|\bklasse\b/.test(n)) return 3;
  if (/\b(super|toll)\b/.test(n)) return 2;
  if (/\b(ok|okay|o k|okey|oke|okai|o ka|oh ka|ou kei|o kay)\b/.test(n)) return 1;
  // səs tanıma "o.k." sözünü tez-tez "auch" yazır: cümlənin sonundakı "auch" = o.k.
  if (/\bauch$/.test(n)) return 1;
  return null;
}
const RATE_HELP = 'Kitabdakı sözlərlə qiymət ver: 👍 "o.k." · 👍👍 "super / toll" · 👍👍👍 "total toll / absolut klasse".';

// yer adının qarşısındakı artikl
function articleBefore(text, p) {
  const n = norm(text);
  const hit = p.re.exec(n);
  if (!hit) return null;
  const before = n.slice(0, hit.index).trim().split(' ').slice(-2);
  const ART = ['der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'einen'];
  if (ART.includes(before[1])) return before[1];
  if (ART.includes(before[0])) return before[0]; // arada bir söz ola bilər
  return null;
}
function placeError(text, p) {
  if (p.re.test(norm(text))) return null;
  const other = PLACES.find((x) => x.id !== p.id && x.re.test(norm(text)));
  return other ? `İndi "${p.n}" haqqında danışırıq ("${other.n}" yox).` : `Yerin adını de: "${akkOf(p)}".`;
}

// 1) Şagird cavab verir: "Ich finde den Potsdamer Platz super."  (və ya "Ich finde ihn super.")
export function checkAnswer(text, p) {
  const n = norm(text);
  if (/\bich (findest|findet|finden)\b/.test(n)) return { ok: false, az: '"ich" ilə: "ich finde".' };
  if (/\bdu finde?st\b/.test(n) && !/\bich finde\b/.test(n)) return { ok: false, az: 'Sual "du" ilədir — cavabı "ich" ilə ver: "Ich finde …".' };
  if (!/\bich finde\b|\bfinde ich\b/.test(n)) return { ok: false, az: `Cavab belə başlayır: "Ich finde ${akkOf(p)} …"` };
  const pron = new RegExp(`\\b(ich finde|finde ich) (ihn|sie|es)\\b`).exec(n);
  if (pron) {
    if (pron[2] !== PRON[p.g]) return { ok: false, az: `"${p.g} ${p.n}" → "${PRON[p.g]}": "Ich finde ${PRON[p.g]} …" ("${pron[2]}" yox).` };
  } else {
    const pe = placeError(text, p);
    if (pe) return { ok: false, az: pe };
    const art = articleBefore(text, p);
    if (art && art !== AKK[p.g]) return { ok: false, az: `"finden" Akkusativ istəyir: ${p.g} ${p.n} → "${akkOf(p)}" ("${art}" yox).` };
    if (!art) return { ok: false, az: `Artikl lazımdır: "Ich finde ${akkOf(p)} …"` };
  }
  const r = ratingOf(text);
  if (!r) return { ok: false, az: RATE_HELP };
  // kitabdakı kimi: şəkildəki bəyənilərə (👍) bax və ona uyğun cavab ver
  if (r !== p.stars) return { ok: false, az: `Şəkildə ${thumbs(p.stars)} var → "${RATINGS[p.stars - 1].show}": "Ich finde ${akkOf(p)} ${RATINGS[p.stars - 1].de[0]}" (${thumbs(r)} yox).` };
  return { ok: true, stars: r };
}
// 2) Şagird eyni sualı soruşur: "Wie findest du den Potsdamer Platz?"
export function checkQuestion(text, p) {
  const n = norm(text);
  if (!/\bwie (findest du|finden sie|findet ihr)\b/.test(n)) {
    if (/\bwie du findest\b|\bdu findest\b/.test(n)) return { ok: false, az: `Sualda fel ikinci yerdədir: "Wie findest du ${akkOf(p)}?"` };
    if (/\bwie (findet|finde|finden) du\b/.test(n)) return { ok: false, az: `"du" ilə: "findest": "Wie findest du ${akkOf(p)}?"` };
    return { ok: false, az: `İndi sən soruş: "Wie findest du ${akkOf(p)}?"` };
  }
  if (/\b(und du|du auch|und dir)\b/.test(n) && !p.re.test(n)) return { ok: true }; // "Und du? Wie findest du ihn?"
  const pron = /\bwie findest du (ihn|sie|es)\b/.exec(n);
  if (pron) return pron[1] === PRON[p.g] ? { ok: true } : { ok: false, az: `"${p.g} ${p.n}" → "${PRON[p.g]}": "Wie findest du ${PRON[p.g]}?"` };
  const pe = placeError(text, p);
  if (pe) return { ok: false, az: pe };
  const art = articleBefore(text, p);
  if (art && art !== AKK[p.g]) return { ok: false, az: `"finden" Akkusativ istəyir: ${p.g} ${p.n} → "Wie findest du ${akkOf(p)}?" ("${art}" yox).` };
  if (!art) return { ok: false, az: `Artikl lazımdır: "Wie findest du ${akkOf(p)}?"` };
  return { ok: true };
}

// nümunə cavab (şəkildəki bəyənilərə görə)
export const exAnswer = (p) => {
  const w = RATINGS[p.stars - 1].de[0];
  return `Ich finde ${akkOf(p)} ${w}${w.endsWith('.') ? '' : '.'}`;
};
// müəllimin sözləri
export const tAsk = (p) => `Wie findest du ${akkOf(p)}?`;
export function tAnswer(p) {
  const w = { 1: 'o.k.', 2: p.id === 'weltzeituhr' ? 'toll' : 'super', 3: p.id === 'kuppel' ? 'total toll' : 'absolut klasse' }[p.stars];
  return `Ich finde ${akkOf(p)} ${w}${w.endsWith('.') ? '' : '.'}`;
}
