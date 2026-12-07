// "Mit dem Fahrrad durch Berlin" (Das Leben A1, 6-cı bölmə): Präteritum von sein — die Gruppe WAR / die Touristen WAREN.
// DOM yoxdur — test olunur. Saat oxunuşu uhr-core.js-dən (orada heç nə dəyişmir).
import { informal, parseOfficial, parseInformal, norm as unorm } from './uhr-core.js';

// Kitabdakı proqram (7 dayanacaq)
export const STOPS = [
  { t: 14 * 60, what: 'Start', pl: 'auf dem Alexanderplatz', re: /alexander/, e: '🚲', az: 'Start — Aleksandr meydanı' },
  { t: 14 * 60 + 15, what: 'Fotostopp', pl: 'am Pergamonmuseum', re: /pergamon/, e: '🏛️', az: 'Foto — Perqamon muzeyi' },
  { t: 14 * 60 + 30, what: 'Fotostopp', pl: 'am Brandenburger Tor', re: /brandenburg/, e: '🚪', az: 'Foto — Brandenburq darvazası' },
  { t: 14 * 60 + 45, what: 'Pause', pl: 'am Reichstag', re: /reichstag/, e: '☕', az: 'Fasilə — Reyxstaq' },
  { t: 15 * 60 + 30, what: 'Fotostopp', pl: 'am Potsdamer Platz', re: /\bpo(ts|st|s|z)dam+er?\b|\bpotsdam\b/, e: '🏙️', az: 'Foto — Potsdam meydanı' },
  { t: 15 * 60 + 50, what: 'Fotostopp', pl: 'am Checkpoint Charlie', re: /check ?point|tschekpoint|charlie|tscharli/, e: '🚧', az: 'Foto — Çekpoint Çarli' },
  { t: 16 * 60 + 15, what: 'Ende', pl: 'am Fernsehturm', re: /fern ?seh/, e: '🗼', az: 'Son — Televiziya qülləsi' },
];
export const SUBJ = {
  gruppe: { de: 'die Gruppe', verb: 'war', re: /\bgruppe\b/ },
  touristen: { de: 'die Touristen', verb: 'waren', re: /\btouristen\b/ },
};
export const hhmm = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
// "um zwei Uhr", "um Viertel nach zwei", "um halb drei" … (kitabdakı kimi qeyri-rəsmi)
export const timeWords = (t) => (t % 60 === 0 ? `um ${informal(t).replace(/ Uhr$/, '')} Uhr` : `um ${informal(t)}`);

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä|ae/g, 'a')
    .replace(/ö|oe/g, 'o')
    .replace(/ü|ue/g, 'u')
    .replace(/[^a-z0-9: ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
// mətndəki saat → 12 saat üzrə dəqiqə (0..719); yoxdursa null
export function timeOf(text) {
  const m = String(text || '').match(/\bum\b([^?!.]*)/i);
  if (!m) return null;
  const seg = m[1].replace(/\b(war|waren|die|der|das|gruppe|touristen|am|auf|im|beim|wo)\b.*$/i, '').trim();
  if (!seg) return null;
  const o = parseOfficial(seg);
  if (o != null) return o % 720;
  const i = parseInformal(seg);
  return i != null ? i % 720 : null;
}
const stopAt = (t12) => STOPS.find((s) => s.t % 720 === t12);
const stopIn = (text) => STOPS.find((s) => s.re.test(norm(text)));

// müəllimin / şagirdin sualı: "Wo war die Gruppe um Viertel nach zwei?" · "Wo waren die Touristen um halb drei?"
export const question = (s, subj) => `Wo ${SUBJ[subj].verb} ${SUBJ[subj].de} ${timeWords(s.t)}?`;
// cavab: "Um Viertel nach zwei war die Gruppe am Pergamonmuseum."
export function answerLine(s, subj) {
  const tw = timeWords(s.t);
  return `${tw.charAt(0).toUpperCase()}${tw.slice(1)} ${SUBJ[subj].verb} ${SUBJ[subj].de} ${s.pl}.`;
}

function verbCheck(n, subj) {
  const S = SUBJ[subj];
  const other = subj === 'gruppe' ? 'touristen' : 'gruppe';
  if (!S.re.test(n)) return SUBJ[other].re.test(n) ? `Sual "${S.de}" haqqındadır — cavabda da "${S.de}" de.` : `Kim? — "${S.de}" de: "… ${S.verb} ${S.de} …"`;
  if (subj === 'gruppe' && /\bwaren\b/.test(n)) return '"die Gruppe" təkdir: "die Gruppe WAR" ("waren" yox).';
  if (subj === 'touristen' && /\bwar\b/.test(n) && !/\bwaren\b/.test(n)) return '"die Touristen" cəmdir: "die Touristen WAREN" ("war" yox).';
  if (!new RegExp(`\\b${S.verb}\\b`).test(n)) return `Fel lazımdır (Präteritum von sein): "${S.de} ${S.verb}".`;
  if (/\b(ist|sind)\b/.test(n)) return `Keçmiş zaman: "ist/sind" yox, "${S.verb}".`;
  return null;
}

// 1) Şagird cavab verir
export function checkAnswer(text, s, subj) {
  const n = norm(text);
  const ex = answerLine(s, subj);
  const st = stopIn(text);
  if (!st) return { ok: false, az: `Proqrama bax: ${hhmm(s.t)} — ${s.pl}. "${ex}"` };
  if (st !== s) return { ok: false, az: `Proqrama bax: ${hhmm(s.t)}-də ${s.pl} (${st.pl} — ${hhmm(st.t)}-dədir). "${ex}"` };
  const v = verbCheck(n, subj);
  if (v) return { ok: false, az: `${v} "${ex}"` };
  const t = timeOf(text);
  if (t != null && t !== s.t % 720) return { ok: false, az: `Saat düz deyil: ${timeWords(s.t)} (${hhmm(s.t)}). "${ex}"` };
  return { ok: true };
}
// 2) Şagird soruşur: düzgün sual + proqramdakı (hələ soruşulmamış) saat
export function checkQuestion(text, subj, askedTimes = []) {
  const n = norm(text);
  const S = SUBJ[subj];
  const ex = `Wo ${S.verb} ${S.de} um …?`;
  if (!/\bwo\b/.test(n)) return { ok: false, az: `"Wo …?" ilə soruş: "${ex}"` };
  const v = verbCheck(n, subj);
  if (v) return { ok: false, az: `${v} "${ex}"` };
  if (!/^wo (war|waren)\b/.test(n)) return { ok: false, az: `Sualda fel ikinci yerdədir: "${ex}"` };
  const t = timeOf(text);
  if (t == null) return { ok: false, az: `Saatı da de (proqrama bax): "${ex}"` };
  const s = stopAt(t);
  if (!s) return { ok: false, az: `Bu saat proqramda yoxdur. Proqramdakı saatlar: ${STOPS.map((x) => hhmm(x.t)).join(', ')}.` };
  if (askedTimes.includes(s.t)) return { ok: false, az: 'Bu saatı artıq soruşdun — başqa saatı soruş.' };
  return { ok: true, stop: s };
}
