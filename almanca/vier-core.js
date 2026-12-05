// "Vier gewinnt" (Das Leben A1, Plateau 1, 6): 6×5 tapşırıq lövhəsi. Şagird (🔴) və müəllim (🔵) növbə ilə xana seçir,
// tapşırığı həll edir; düz olsa sikkə qoyulur. 4 sikkə → , ↓ və ya ↘ — qalib. DOM yoxdur — test olunur.
import { wordsToDigits } from './anmeldung-core.js';

export const COLS = 6;
export const ROWS = 5;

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
const has = (t, re) => re.test(norm(t));
const ok = { ok: true };
const no = (az) => ({ ok: false, az });
const digits = (t) => wordsToDigits(String(t || '')).replace(/\D/g, '');
const nums = (t) => (wordsToDigits(String(t || '')).match(/\d+/g) || []).map(Number);

// hərf-hərf deyilən (S-U-D-H… və ya "es u de ha …") → hərflər
const LETTER = { a: 'a', be: 'b', ce: 'c', ze: 'c', tse: 'c', de: 'd', e: 'e', ef: 'f', ge: 'g', ha: 'h', i: 'i', jot: 'j', ka: 'k', el: 'l', em: 'm', en: 'n', o: 'o', pe: 'p', ku: 'q', er: 'r', es: 's', te: 't', u: 'u', vau: 'v', fau: 'v', we: 'w', ve: 'w', ix: 'x', ypsilon: 'y', zett: 'z', zet: 'z' };
export function spelled(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-zäöüß]+/)
    .filter(Boolean)
    .map((w) => (w.length === 1 ? w : LETTER[w] || ''))
    .join('');
}
// "ordnen Sie zu": hər cüt yan-yana deyilibmi (aradakı köməkçi sözləri at)
const FILL = /\b(ist|in|liegt|die|der|das|hauptstadt|von|und|zu|gehort|passt|ist die|heisst|mit|ja|also|dann|nummer|eins|zwei|drei)\b/g;
function pairsOk(text, pairs, codes) {
  const n = norm(text);
  if (codes && codes.test(n.replace(/\s+/g, ''))) return true;
  const c = ` ${n.replace(FILL, ' ').replace(/\s+/g, ' ').trim()} `;
  return pairs.every(([a, b]) => new RegExp(` ${a} ${b} | ${b} ${a} `).test(c));
}

// "Pizza — Italien, Fastfood — USA": hər ölkə öz sözünə daha yaxın olmalıdır
function pizzaOk(t) {
  const n = norm(t);
  const ip = n.indexOf('pizza'), fi = n.search(/fast ?food/), it = n.indexOf('italien'), us = n.search(/\busa\b|amerika/);
  if (it < 0 || us < 0) return no('De: "… aus Italien. … aus den USA."');
  // hər sözdən SONRA gələn ilk ölkə ona aiddir ("Pizza kommt aus Italien")
  const after = (p) => [['it', it], ['us', us]].filter(([, x]) => x > p).sort((a, b) => a[1] - b[1])[0];
  const pz = ip >= 0 && after(ip), ff = fi >= 0 && after(fi);
  if ((pz && pz[0] !== 'it') || (ff && ff[0] !== 'us')) return no('Pizza — İtaliyadan, fastfood — ABŞ-dan: "Die Original-Pizza kommt aus Italien. Fastfood kommt aus den USA."');
  return ok;
}

// ---------- 30 xana (kitabdakı sıra ilə, sətir-sətir) ----------
// short — lövhədəki mətn; read — müəllimin oxuyacağı tapşırıq; az — izah; ex — düzgün cavab; bad / badAz — müəllimin "səhv" variantı
export const CELLS = [
  // 1-ci sətir
  { short: 'Buchstabieren Sie: Sudhakar Yakkanti', read: 'Buchstabieren Sie bitte: Sudhakar.', az: '"Sudhakar" adını hərf-hərf de: S – U – D – H – A – K – A – R.', ex: 'S, U, D, H, A, K, A, R.', bad: 'S, U, T, H, A, K, A, R.', badAz: 'Üçüncü hərf D-dir (de), T (te) deyil.', check: (t) => (spelled(t).includes('sudhakar') ? ok : has(t, /sudhakar/) && spelled(t).length < 6 ? no('Adı söz kimi yox, hərf-hərf de: "es, u, de, ha, a, ka, a, er".') : no('Hərf-hərf de: S – U – D – H – A – K – A – R ("es, u, de, ha, a, ka, a, er").')) },
  { short: 'Wie heißen Sie?', read: 'Wie heißen Sie?', az: 'Adını de.', ex: 'Ich heiße Ali.', bad: 'Ich heißt Ali.', badAz: '"ich" ilə: "ich heiße" ("heißt" — du/er üçündür).', check: (t) => (has(t, /\bich heisse\b|\bmein name ist\b|\bich bin [a-z]+/) ? ok : has(t, /\bich heisst\b/) ? no('"ich" ilə: "ich heiße".') : no('Cavab ver: "Ich heiße …" və ya "Mein Name ist …".')) },
  { short: 'Fragen Sie. Wie …? Woher …? Wo …?', read: 'Fragen Sie: Wie …? Woher …? Wo …?', az: 'Üç sual ver: adı, haradan gəldiyi, harada yaşadığı.', ex: 'Wie heißen Sie? Woher kommen Sie? Wo wohnen Sie?', bad: 'Wie heißen Sie? Woher wohnen Sie? Wo kommen Sie?', badAz: '"Woher" ilə "kommen", "Wo" ilə "wohnen" olur: Woher kommen Sie? Wo wohnen Sie?', check: (t) => (has(t, /\bwie (heissen|heisst|ist)\b/) && has(t, /\bwoher (kommen|kommst)\b/) && has(t, /\bwo (wohnen|wohnst|leben|lebst)\b/) ? ok : no('Üç sual: "Wie heißen Sie? Woher kommen Sie? Wo wohnen Sie?"')) },
  { short: 'Sagen Sie die Telefonnummer: 0162 2081430', read: 'Sagen Sie die Telefonnummer: null eins sechs zwei, zwei null acht eins vier drei null.', az: 'Nömrəni rəqəm-rəqəm de: 0162 2081430.', ex: 'null, eins, sechs, zwei – zwei, null, acht, eins, vier, drei, null', bad: 'null, eins, sechs, zwei – zwei, null, acht, eins, vier, zwei, null', badAz: 'Sondan ikinci rəqəm 3-dür (drei), 2 deyil.', check: (t) => (digits(t).includes('01622081430') || digits(t).includes('1622081430') ? ok : no('Rəqəmləri ardıcıl de: 0-1-6-2 – 2-0-8-1-4-3-0 ("null, eins, sechs, zwei …").')) },
  { short: 'Ergänzen Sie die Begrüßung: …, Ala. …, Konstantin.', read: 'Ergänzen Sie die Begrüßung: …, Ala. …, Konstantin.', az: 'Salamlaş: "Hallo, Ala! Guten Tag, Konstantin!"', ex: 'Hallo, Ala! Guten Tag, Konstantin!', bad: 'Tschüss, Ala! Tschüss, Konstantin!', badAz: '"Tschüss" — sağollaşmadır, salam deyil. Salam: Hallo / Guten Tag.', check: (t) => (has(t, /\b(hallo|hi|guten (tag|morgen|abend)|servus|gruss gott|moin)\b/) ? ok : has(t, /tschuss|wiedersehen/) ? no('Bu sağollaşmadır. Salam ver: "Hallo, Ala! Guten Tag, Konstantin!"') : no('Salam sözü əlavə et: "Hallo, Ala! Guten Tag, Konstantin!"')) },
  { short: 'Pizza, Spaghetti, Pommes frites – Was essen Sie gern?', read: 'Pizza, Spaghetti, Pommes frites – was essen Sie gern?', az: 'Nəyi yeməyi xoşladığını de.', ex: 'Ich esse gern Pizza.', bad: 'Ich isst gern Pizza.', badAz: '"ich" ilə: "ich esse" ("isst" — du/er üçündür).', check: (t) => (has(t, /\bich esse gerne?\b|\bich esse [a-z ]* gerne?\b|\bich mag\b/) ? ok : has(t, /\bich isst\b/) ? no('"ich" ilə: "ich esse".') : no('De: "Ich esse gern Pizza."')) },
  // 2-ci sətir
  { short: 'Fragen Sie. …? – Für mich bitte Tee. …? – Nein, ohne Milch.', read: 'Fragen Sie: … ? Für mich bitte Tee. … ? Nein, ohne Milch.', az: 'İki sual ver: nə içir? südlü?', ex: 'Was trinken Sie? Mit Milch?', bad: 'Was essen Sie? Mit Milch?', badAz: 'Cavab "Tee"-dir — içki: "Was trinken Sie?" ("Was essen Sie?" yox).', check: (t) => (has(t, /\bwas (trinken|trinkst|mochten|mochtest|nehmen|nimmst)\b/) && has(t, /\bmilch\b/) ? ok : !has(t, /\bmilch\b/) ? no('İkinci sual: "Mit Milch?"') : no('Birinci sual: "Was trinken Sie?"')) },
  { short: 'Ergänzen Sie. …, bitte. – Das macht 7 Euro 50.', read: 'Ergänzen Sie: … , bitte. Das macht sieben Euro fünfzig.', az: 'Ödəmək istədiyini de.', ex: 'Ich möchte zahlen, bitte.', bad: 'Ich möchte bestellen, bitte.', badAz: '"Das macht 7 Euro 50" — hesabdır, deməli: "zahlen" / "Die Rechnung, bitte."', check: (t) => (has(t, /\bzahlen\b|\brechnung\b/) ? ok : no('De: "Ich möchte zahlen, bitte." və ya "Die Rechnung, bitte."')) },
  { short: 'Wie ist Ihre Meinung? Fotos von Essen im Internet sind …', read: 'Wie ist Ihre Meinung? Fotos von Essen im Internet sind …', az: 'Fikrini de: toll / interessant / langweilig …', ex: 'Fotos von Essen im Internet sind interessant.', bad: 'Fotos von Essen im Internet ist interessant.', badAz: '"Fotos" cəmdir: "sind" ("ist" yox).', check: (t) => (has(t, /\bfotos\b[a-z ]* ist\b/) ? no('"Fotos" cəmdir: "sind" ("ist" yox).') : has(t, /\b(sind|finde|ist) [a-z ]*(toll|interessant|langweilig|super|gut|schlecht|nervig|blod|doof|schon|lustig|okay|ok)\b|\bdas nervt\b/) ? ok : no('Fikir bildir: "Fotos von Essen im Internet sind interessant / langweilig."')) },
  { short: 'Ordnen Sie zu: 1 Deutschland 2 Österreich 3 Schweiz – a Wien b Bern c Berlin', read: 'Ordnen Sie zu: Deutschland, Österreich, Schweiz – Wien, Bern, Berlin.', az: 'Ölkə + paytaxt: Deutschland – Berlin …', ex: 'Deutschland – Berlin, Österreich – Wien, Schweiz – Bern.', bad: 'Deutschland – Berlin, Österreich – Bern, Schweiz – Wien.', badAz: 'Avstriyanın paytaxtı Wien, İsveçrənin Bern-dir.', check: (t) => (pairsOk(t, [['deutschland', 'berlin'], ['osterreich', 'wien'], ['schweiz', 'bern']], /1c.*2a.*3b/) ? ok : no('Cütlər: Deutschland – Berlin, Österreich – Wien, Schweiz – Bern.')) },
  { short: 'Beantworten Sie: Kommen Sie aus Spanien? Wohnen Sie in Deutschland?', read: 'Beantworten Sie die Fragen: Kommen Sie aus Spanien? Wohnen Sie in Deutschland?', az: 'İki suala tam cümlə ilə cavab ver.', ex: 'Nein, ich komme aus Aserbaidschan. Nein, ich wohne in Baku.', bad: 'Nein, ich kommt aus Aserbaidschan. Nein, ich wohnt in Baku.', badAz: '"ich" ilə: "ich komme", "ich wohne".', check: (t) => (has(t, /\bich komme\b/) && has(t, /\bich wohne\b/) ? ok : has(t, /\bich (kommt|kommst|wohnt|wohnst)\b/) ? no('"ich" ilə: "ich komme", "ich wohne".') : no('İkisinə də cavab ver: "Nein, ich komme aus … . Ja/Nein, ich wohne in … ."')) },
  { short: 'Ergänzen Sie. Ich trinke Kaffee mit … und ohne …', read: 'Ergänzen Sie: Ich trinke Kaffee mit … und ohne …', az: 'Cümləni tamamla: mit Milch, ohne Zucker …', ex: 'Ich trinke Kaffee mit Milch und ohne Zucker.', bad: 'Ich trinke Kaffee mit Milch und ohne Milch.', badAz: 'Eyni şey həm "mit", həm "ohne" ola bilməz: "mit Milch und ohne Zucker".', check: (t) => { const m = norm(t).match(/\bmit (milch|zucker|sahne|eis|zitrone) und ohne (milch|zucker|sahne|eis|zitrone)\b/); return m && m[1] !== m[2] ? ok : no('De: "Ich trinke Kaffee mit Milch und ohne Zucker."'); } },
  // 3-cü sətir
  { short: 'Fragen Sie. …? – Ja, das ist vegetarisch. …? – Nein, das ist nicht scharf.', read: 'Fragen Sie: … ? Ja, das ist vegetarisch. … ? Nein, das ist nicht scharf.', az: 'İki sual ver: vegetariandır? acıdır?', ex: 'Ist das vegetarisch? Ist das scharf?', bad: 'Das ist vegetarisch? Das ist scharf?', badAz: 'Bəli/xeyr sualında fel əvvəldə olur: "Ist das vegetarisch? Ist das scharf?"', check: (t) => (has(t, /\bist (das|es) vegetarisch\b/) && has(t, /\bist (das|es) scharf\b/) ? ok : has(t, /\bdas ist (vegetarisch|scharf)\b/) ? no('Sualda fel əvvəldə: "Ist das vegetarisch? Ist das scharf?"') : no('İki sual: "Ist das vegetarisch? Ist das scharf?"')) },
  { short: 'Zählen Sie laut bis 20.', read: 'Zählen Sie laut bis zwanzig.', az: '1-dən 20-yə qədər say.', ex: 'eins, zwei, drei, vier, fünf, sechs, sieben, acht, neun, zehn, elf, zwölf, dreizehn, vierzehn, fünfzehn, sechzehn, siebzehn, achtzehn, neunzehn, zwanzig', bad: 'eins, zwei, drei, vier, fünf, sechs, sieben, acht, neun, zehn, elf, zwölf, dreizehn, vierzehn, fünfzehn, sechszehn, siebenzehn, achtzehn, neunzehn, zwanzig', badAz: '16 = sechzehn ("sechszehn" yox), 17 = siebzehn ("siebenzehn" yox).', check: (t) => { if (has(t, /sechszehn|siebenzehn/)) return no('16 = sechzehn, 17 = siebzehn.'); const n = new Set(nums(t)); const c = Array.from({ length: 20 }, (_, i) => i + 1).filter((x) => n.has(x)).length; return c >= 18 && n.has(20) ? ok : no(`1-dən 20-yə qədər hamısını say (${c}/20 eşidildi).`); } },
  { short: 'D-A-CH: Wie heißen die Länder?', read: 'D-A-CH: Wie heißen die Länder?', az: 'D-A-CH — üç ölkə: D, A, CH.', ex: 'Deutschland, Österreich und die Schweiz.', bad: 'Deutschland, Australien und China.', badAz: 'A = Austria (Österreich), CH = Confoederatio Helvetica (die Schweiz).', check: (t) => (has(t, /deutschland/) && has(t, /osterreich/) && has(t, /schweiz/) ? ok : no('Üç ölkə: Deutschland, Österreich, die Schweiz.')) },
  { short: 'Was machen Foodblogger?', read: 'Was machen Foodblogger?', az: 'Food blogerlər nə edir? (mətn: fotografieren, posten)', ex: 'Sie fotografieren Essen und posten die Fotos im Internet.', bad: 'Sie kochen Essen und verkaufen es im Restaurant.', badAz: 'Food bloger yeməyin şəklini çəkir və internetdə paylaşır.', check: (t) => (has(t, /fotografier|foto/) && has(t, /post|internet|instagram/) ? ok : no('De: "Sie fotografieren Essen und posten die Fotos im Internet."')) },
  { short: 'Konjugieren Sie: ich spreche, du …, er/es/sie …, wir …, ihr …, sie/Sie …', read: 'Konjugieren Sie: sprechen. Ich spreche, du …', az: '"sprechen" felini şəxslərə görə de.', ex: 'ich spreche, du sprichst, er spricht, wir sprechen, ihr sprecht, sie sprechen', bad: 'ich spreche, du sprechst, er sprecht, wir sprechen, ihr sprecht, sie sprechen', badAz: '"sprechen" qaydasızdır: du sprichst, er spricht (e → i).', check: (t) => (has(t, /\bsprichst\b/) && has(t, /\bspricht\b/) && has(t, /\bsprechen\b/) && has(t, /\bsprecht\b/) ? ok : has(t, /\bsprechst\b/) ? no('"sprechen" qaydasızdır: du sprichst, er spricht.') : no('Hamısını de: ich spreche, du sprichst, er spricht, wir sprechen, ihr sprecht, sie sprechen.')) },
  { short: 'Fisch, Gemüse, Steak – Was essen Sie nicht gern?', read: 'Fisch, Gemüse, Steak – was essen Sie nicht gern?', az: 'Nəyi yeməyi xoşlamadığını de.', ex: 'Ich esse nicht gern Fisch.', bad: 'Ich esse gern nicht Fisch.', badAz: '"nicht" "gern"-dən əvvəl: "Ich esse nicht gern Fisch."', check: (t) => (has(t, /\bich esse [a-z ]*nicht gerne?\b|\bich esse nicht gerne?\b|\bich mag [a-z ]*nicht\b|\bich esse kein/) ? ok : has(t, /gerne? nicht/) ? no('"nicht" "gern"-dən əvvəl: "Ich esse nicht gern Fisch."') : no('De: "Ich esse nicht gern Fisch."')) },
  // 4-cü sətir
  { short: 'Ordnen Sie zu: 1 Name 2 Ort 3 Land – a USA b Dallas c Lauren', read: 'Ordnen Sie zu: Name, Ort, Land – USA, Dallas, Lauren.', az: 'Name – Lauren, Ort – Dallas, Land – USA.', ex: 'Name – Lauren, Ort – Dallas, Land – USA.', bad: 'Name – Dallas, Ort – Lauren, Land – USA.', badAz: 'Lauren — addır, Dallas — şəhərdir (Ort).', check: (t) => (pairsOk(t, [['name', 'lauren'], ['ort', 'dallas'], ['land', 'usa']], /1c.*2b.*3a/) ? ok : no('Cütlər: Name – Lauren, Ort – Dallas, Land – USA.')) },
  { short: 'Ergänzen Sie W-Fragen. …? – Aus Syrien. …? – In Berlin.', read: 'Ergänzen Sie W-Fragen: … ? Aus Syrien. … ? In Berlin.', az: 'İki W-sual: haradan? harada?', ex: 'Woher kommen Sie? Wo wohnen Sie?', bad: 'Wo kommen Sie? Woher wohnen Sie?', badAz: '"Aus Syrien" → "Woher …?"; "In Berlin" → "Wo …?"', check: (t) => (has(t, /\bwoher\b/) && has(t, /\bwo (wohnen|wohnst|leben|lebst|arbeiten|arbeitest)\b/) ? ok : no('İki sual: "Woher kommen Sie? Wo wohnen Sie?"')) },
  { short: 'Ergänzen Sie. Kaffee … Milch und … Zucker, bitte. – Kommt sofort!', read: 'Ergänzen Sie: Kaffee … Milch und … Zucker, bitte.', az: 'Boşluqları doldur: mit / ohne.', ex: 'Kaffee mit Milch und ohne Zucker, bitte.', bad: 'Kaffee ohne Milch und mit ohne Zucker, bitte.', badAz: 'Hər boşluğa bir söz: "Kaffee mit Milch und ohne Zucker, bitte."', check: (t) => (has(t, /\b(mit|ohne|viel|wenig) milch und (mit|ohne|viel|wenig) zucker\b/) ? ok : no('De: "Kaffee mit Milch und ohne Zucker, bitte."')) },
  { short: 'Wie ist der Singular von die Pakete, die Namen, die Adressen?', read: 'Wie ist der Singular von: die Pakete, die Namen, die Adressen?', az: 'Təkini artikl ilə de.', ex: 'das Paket, der Name, die Adresse', bad: 'der Paket, das Name, die Adresse', badAz: 'das Paket, der Name — artikllar qarışıb.', check: (t) => (has(t, /\bdas paket\b/) && has(t, /\bder name\b/) && has(t, /\bdie adresse\b/) ? ok : no('Artikl ilə: das Paket, der Name, die Adresse.')) },
  { short: 'Fragen Sie. … heißt du? … Sprachen sprichst du?', read: 'Fragen Sie: … heißt du? … Sprachen sprichst du?', az: 'Sual sözlərini əlavə et: Wie …? Welche …?', ex: 'Wie heißt du? Welche Sprachen sprichst du?', bad: 'Wo heißt du? Was Sprachen sprichst du?', badAz: '"Wie heißt du?" və "Welche Sprachen sprichst du?"', check: (t) => (has(t, /\bwie heisst du\b/) && has(t, /\bwelche sprachen sprichst du\b/) ? ok : no('İki sual: "Wie heißt du? Welche Sprachen sprichst du?"')) },
  { short: 'Wie ist Ihre Adresse?', read: 'Wie ist Ihre Adresse?', az: 'Ünvanını de: küçə + nömrə + şəhər.', ex: 'Meine Adresse ist Goethestraße 5, 04109 Leipzig.', bad: 'Mein Adresse ist Goethestraße 5, Leipzig.', badAz: '"die Adresse" → "meine Adresse".', check: (t) => (has(t, /\bmein adresse\b/) ? no('"die Adresse" → "meine Adresse".') : has(t, /strasse|str |weg|platz|allee|gasse|adresse|ich wohne/) && nums(t).length ? ok : no('Küçə və ev nömrəsini de: "Meine Adresse ist Goethestraße 5, Leipzig."')) },
  // 5-ci sətir
  { short: 'Ergänzen Sie. Die Original-Pizza kommt aus … Fastfood kommt aus …', read: 'Ergänzen Sie: Die Original-Pizza kommt aus … Fastfood kommt aus …', az: 'Pizza haradan? Fastfood haradan?', ex: 'Die Original-Pizza kommt aus Italien. Fastfood kommt aus den USA.', bad: 'Die Original-Pizza kommt aus den USA. Fastfood kommt aus Italien.', badAz: 'Pizza — İtaliyadan, fastfood — ABŞ-dan.', check: (t) => pizzaOk(t) },
  { short: 'Lesen Sie laut: MEINNAMEISTLISAMEIERICHBINFÜNFUNDZWANZIGJAHREALTUNDKOMMEAUSBREMEN', read: 'Lesen Sie laut. Teilen Sie die Wörter.', az: 'Hərfləri sözlərə ayır və oxu.', ex: 'Mein Name ist Lisa Meier. Ich bin fünfundzwanzig Jahre alt und komme aus Bremen.', bad: 'Mein Name ist Lisa Meier. Ich bin fünfzig Jahre alt und komme aus Bremen.', badAz: '"FÜNFUNDZWANZIG" = 25, 50 deyil.', check: (t) => (has(t, /lisa/) && has(t, /bremen/) && nums(t).includes(25) ? ok : no('Oxu: "Mein Name ist Lisa Meier. Ich bin fünfundzwanzig Jahre alt und komme aus Bremen."')) },
  { short: 'Wie ist Ihre Handynummer?', read: 'Wie ist Ihre Handynummer?', az: 'Mobil nömrəni de (rəqəm-rəqəm).', ex: 'Meine Handynummer ist null, eins, sieben, sechs, eins, zwei, drei, vier, fünf, sechs, sieben.', bad: 'Meine Handynummer ist eins, zwei, drei.', badAz: 'Mobil nömrə çox qısadır — bütün rəqəmləri de.', check: (t) => (digits(t).length >= 7 ? ok : no('Bütün rəqəmləri de: "Meine Handynummer ist null, eins, sieben, sechs …"')) },
  { short: 'Wo spricht man …? Spanisch, Polnisch, Türkisch, Deutsch', read: 'Wo spricht man Spanisch, Polnisch, Türkisch und Deutsch?', az: 'Hər dil üçün ölkə de.', ex: 'Spanisch spricht man in Spanien, Polnisch in Polen, Türkisch in der Türkei und Deutsch in Deutschland.', bad: 'Spanisch spricht man in Spanien, Polnisch in Portugal, Türkisch in der Türkei und Deutsch in Deutschland.', badAz: 'Polnisch — Polşada (in Polen), Portuqaliyada yox.', check: (t) => (has(t, /spanien|mexiko|argentinien|kolumbien/) && has(t, /polen/) && has(t, /turkei/) && has(t, /deutschland|osterreich|schweiz/) ? ok : no('Dörd ölkə: Spanien, Polen, die Türkei, Deutschland.')) },
  { short: 'Konjugieren Sie: ich habe, du …, er/es/sie …, wir …', read: 'Konjugieren Sie: haben. Ich habe, du …', az: '"haben" felini şəxslərə görə de.', ex: 'ich habe, du hast, er hat, wir haben', bad: 'ich habe, du habst, er habt, wir haben', badAz: '"haben" qaydasızdır: du hast, er hat.', check: (t) => (has(t, /\bhast\b/) && has(t, /\bhat\b/) && has(t, /\bhaben\b/) ? ok : has(t, /\bhabst\b|\bhabt\b/) ? no('"haben" qaydasızdır: du hast, er hat.') : no('De: ich habe, du hast, er hat, wir haben.')) },
  { short: 'Ergänzen Sie. T…ü…, Ulrike! …sch…ss, Tom!', read: 'Ergänzen Sie: T … ü … , Ulrike! … sch … ss, Tom!', az: 'Sağollaşma sözünü tap.', ex: 'Tschüs, Ulrike! Tschüss, Tom!', bad: 'Tür, Ulrike! Schluss, Tom!', badAz: 'Söz "Tschüs / Tschüss"-dir (sağ ol, görüşənədək).', check: (t) => (has(t, /\btschus+\b/) ? ok : no('Söz: "Tschüss" — "Tschüs, Ulrike! Tschüss, Tom!"')) },
];
export const CELL = (i) => CELLS[i];

// ---------- lövhə ----------
// board: 30 elementli massiv: null | 'L' (şagird) | 'T' (müəllim)
export const DIRS = [
  [0, 1], // →
  [1, 0], // ↓
  [1, 1], // ↘
];
export function winLine(board, who) {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      for (const [dr, dc] of DIRS) {
        const line = [0, 1, 2, 3].map((k) => [r + dr * k, c + dc * k]);
        if (line.every(([rr, cc]) => rr < ROWS && cc < COLS && board[rr * COLS + cc] === who)) return line.map(([rr, cc]) => rr * COLS + cc);
      }
  return null;
}
// müəllimin seçimi: qalib gələ bilirsə → al; şagird 3-ü yığıbsa → bağla; yoxsa öz sikkələrinə yaxın; təsadüfi
export function teacherPick(board, rnd = Math.random) {
  const free = board.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
  if (!free.length) return -1;
  const tryWin = (who) => free.find((i) => {
    const b = board.slice();
    b[i] = who;
    return winLine(b, who);
  });
  let i = tryWin('T');
  if (i !== undefined) return i;
  i = tryWin('L');
  if (i !== undefined) return i;
  const near = free.filter((f) => {
    const r = Math.floor(f / COLS), c = f % COLS;
    return [-1, 0, 1].some((dr) => [-1, 0, 1].some((dc) => (dr || dc) && board[(r + dr) * COLS + (c + dc)] === 'T' && r + dr >= 0 && r + dr < ROWS && c + dc >= 0 && c + dc < COLS));
  });
  const pool = near.length && rnd() < 0.7 ? near : free;
  return pool[Math.floor(rnd() * pool.length) % pool.length];
}
