// Offline üçün tətbiq fayllarını keşləyir. Səsli məşq internet tələb edir.
const CACHE = 'deutsch-a1-v99';
const FILES = [
  './', './index.html', './style.css', './app.js', './data.js', './live.js',
  './prompt.js', './checker.js', './log.js', './drill.js', './drill-core.js', './scramble.js', './scramble-core.js', './wuerfel.js', './wuerfel-core.js', './wuerfel-verbs.js', './kein.js', './kein-core.js', './kellner.js', './kellner-core.js', './chat.js', './chat-core.js', './blog.js', './blog-core.js', './freunde.js', './freunde-core.js', './magst.js', './magst-core.js', './uhr.js', './uhr-core.js', './hoer.js', './hoer-core.js', './vier.js', './vier-core.js', './termin.js', './termin-core.js', './berlin.js', './berlin-core.js', './fahrrad.js', './fahrrad-core.js', './verkehr.js', './verkehr-core.js', './oft.js', './oft-core.js', './umsteigen.js', './umsteigen-core.js', './karte.js', './karte-core.js', './images/berlin/kuppel.jpg', './images/berlin/potsdamer.jpg', './images/berlin/weltzeituhr.jpg', './images/berlin/museumsinsel.jpg', './images/berlin/fernsehturm.jpg', './images/berlin/checkpoint.jpg', './asr.js', './numbers.js', './numbers-core.js', './anmeldung.js', './anmeldung-core.js', './nummer.js', './nummer-core.js', './kurs.js', './kurs-core.js', './kurs/h.js', './kurs/index.js', './kurs/e0.js', './kurs/e1.js', './kurs/e2.js', './kurs/e3.js', './kurs/e4.js', './kurs/e5.js', './kurs/e6.js', './kurs/e7.js', './kurs/e8.js', './azure.js', './pcm-worklet.js', './manifest.json',
  './images/thomas.jpg', './images/anna.jpg', './images/lukas.jpg', './images/maria.jpg', './images/ali.jpg', './images/elena.jpg', './images/leyla.jpg', './images/john.jpg', './images/mei.jpg', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Əvvəlcə şəbəkə, alınmasa keş — yeniləmələr dərhal görünsün.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
