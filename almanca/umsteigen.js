// "Variieren Sie den Dialog" (Kursbuch S. 85, 4c) — yol soruşmaq: marşrut nömrəsi, harada dəyişmək (umsteigen).
// app.js yalnız renderUmsteigen(ctx) çağırır.
//
// Kitabdakı 4 əlaqə (Verbindung) sıra ilə. Müəllim — turist (yolu soruşur), şagird cədvələ baxıb izah edir:
// marşrutu və nömrəni, sonra harada dəyişəcəyini. Düz/səhv qərarını TƏTBİQ verir.

import { LiveSession } from './live.js';
import { plausibleTranscript } from './checker.js';
import { correctionRules } from './prompt.js';
import { CONNS, lineName, destOf, tOpen, tWhere, tThanks, exRoute, exChange, checkRoute, checkChange } from './umsteigen-core.js';
import { dlog, showLogOverlay } from './log.js';

const LANG = { az: 'Azerbaijani', tr: 'Turkish', de: 'very simple German' };

function umsteigenPrompt(expl) {
  return `You are a friendly German teacher. The learner is an A1.1 beginner whose native language is Azerbaijani.
Topic: asking for and giving directions by public transport (formal "Sie"): "Entschuldigung, können Sie mir helfen? Ich möchte zum Stadtpark." — "Sie fahren mit der U3. Dann fahren Sie mit dem Bus zum Stadtpark." — "Und wo steige ich um?" — "Sie steigen am Marktplatz um und fahren mit dem Bus 4 weiter." You play the person asking the way; the learner gives the directions from a timetable.

THE APP CONTROLS THE LESSON. It decides what you say and whether the learner's sentence is correct. Messages starting with "[App]" come from the app — follow them silently and exactly.

YOUR JOB — strictly:
1. Say ONLY what the app tells you, in German, exactly as given, slowly and clearly.
2. After EVERY sentence of the learner, call the function learner_said with heard = EXACTLY what the learner said, word by word, uncorrected (wrong forms like "mit die U3", "zum Goethestraße" or a wrong line number must stay as they were; numbers as digits, e.g. "U3", "Bus 100"). Then follow the function response exactly.
3. If the response says WRONG: explain in ${expl} using the content the app gives you (naturally, no label or prefix), say the correct German sentence slowly, and ask the learner in ${expl} to say it again. Then end your turn and wait.
4. If the response says CORRECT: say only what the response tells you.
5. Keep everything short. Never answer questions that are not about this lesson.

${correctionRules(expl)}`;
}
const TOOLS = [
  {
    name: 'learner_said',
    description: "Send the learner's sentence to the app. Call after EVERY sentence of the learner; the app checks it and tells you what to say.",
    parameters: { type: 'OBJECT', properties: { heard: { type: 'STRING', description: 'Exactly what the learner said, word by word, uncorrected.' } }, required: ['heard'] },
  },
];

export function renderUmsteigen(ctx) {
  const { $app, d, cat, store, esc, header, fx, confetti, saveMistake, closeMessage, MODELS } = ctx;
  const s = ctx.settings();
  const ptt = s.mode === 'ptt';
  const expl = LANG[s.explainLang] || LANG.az;
  const KEY = `umsteigen.${d.id}`;
  // k — əlaqə (0–3); phase: 'route' (turist soruşdu — marşrutu izah et) → 'change' (harada dəyişir?)
  const fresh = () => ({ v: 1, k: 0, phase: 'route', ok: 0, bad: 0, tries: 0, lastLine: '', started: false, finished: false });
  const save = () => store.set(KEY, st);
  let st = store.get(KEY, null);
  if (!st || st.v !== 1) {
    st = fresh();
    save();
  }
  const N = CONNS.length;
  const R = () => CONNS[st.k];

  $app.innerHTML = `
    ${header(esc(d.title), `#/d/${d.id}`)}
    <main class="practice bl">
      <div class="bl-top"><span id="frProg"></span><span id="blScore"></span></div>
      ${st.started && !st.finished ? '<div class="resume-bar bl-rb">↩️ Qaldığın yerdən davam <button type="button" id="blRestart">🔄 Yenidən başla</button></div>' : ''}
      <div class="bl-mid" id="blMid">
        <div class="fr-q" id="frQ"></div>
        <div class="bl-task" id="blTask"></div>
        <div class="us-grid" id="vkTable"></div>
        <div class="fr-memo"><b>Sie fahren mit dem</b> Bus 4 / <b>mit der</b> U2. <b>Dann fahren Sie</b> mit … <b>zum</b> Stadtpark / Theater · <b>zur</b> Goethestraße.<br><b>Sie steigen am</b> Marktplatz <b>um</b> und <b>fahren mit</b> der U2 <b>weiter</b>.</div>
        <div id="chat" class="chat bl-chat"><div class="sys">${s.apiKey ? 'Müəllim turistdir — yolu soruşur. Sən cədvələ (Verbindung 1–4) baxıb izah edirsən: hansı marşrut, hansı nömrə, harada dəyişmək lazımdır. Başlamaq üçün düyməyə bas.' : '🔑 Əvvəlcə <a href="#/settings">Ayarlar</a>-da API açarını yaz.'}</div></div>
      </div>
      <div class="controls">
        <div class="status"><span id="status">Hazır</span><span><button id="logBtn" type="button" class="mini-btn" title="Jurnal">📋</button> <span id="timer"></span></span></div>
        <div class="meter"><span id="level"></span></div>
        <div class="buttons">
          <button class="btn primary big" id="startBtn" ${s.apiKey ? '' : 'disabled'}>${st.finished ? '🔄 Yenidən' : '▶️ Başla'}</button>
          <button class="mic" id="micBtn" hidden>🎙️</button>
          <button class="btn ghost" id="endBtn" hidden>⏹ Bitir</button>
        </div>
        <form id="textForm" class="textrow" hidden>
          <input id="textIn" placeholder="Və ya yaz… (almanca)" autocomplete="off">
          <button class="btn">➤</button>
        </form>
      </div>
    </main>`;

  const $ = (q) => $app.querySelector(q);
  const root = $('main');
  const alive = () => document.body.contains(root);
  const chat = $('#chat');
  const statusEl = $('#status');
  const timerEl = $('#timer');
  const levelEl = $('#level');
  const startBtn = $('#startBtn');
  const micBtn = $('#micBtn');
  const endBtn = $('#endBtn');
  const textForm = $('#textForm');
  $('#logBtn').addEventListener('click', () => showLogOverlay($app));
  const setStatus = (t) => (statusEl.textContent = t);
  const scroll = () => {
    const m = $('#blMid');
    m.scrollTop = m.scrollHeight;
  };
  let session = null;
  let last = null;
  let userUtter = '';

  function addLine(cls, text) {
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text;
    chat.appendChild(el);
    if (last) last.open = false;
    last = null;
    scroll();
  }
  const sys = (t) => addLine('sys', t);
  function addText(role, text) {
    if (!last || last.role !== role || !last.open) {
      const el = document.createElement('div');
      el.className = `msg ${role}`;
      if (role === 'ai') el.innerHTML = '<span class="tx"></span><button type="button" class="tm-say">🔊 Yenə dinlə</button>';
      chat.appendChild(el);
      last = { role, el, open: true, raw: '' };
    }
    last.raw += text;
    const shown = role === 'user' && !plausibleTranscript(last.raw) ? '🎙️ (səsin yazıya çevrilmədi — müəllim səsini eşidir)' : last.raw;
    const tx = last.el.querySelector('.tx');
    if (tx) tx.textContent = shown;
    else last.el.textContent = shown;
    scroll();
  }
  // Eşitməyəndə: müəllimin mesajına toxun — yenidən səslənsin
  chat.addEventListener('click', (e) => {
    const el = e.target.closest('.msg.ai');
    if (!el) return;
    const text = (el.querySelector('.tx') || el).textContent.trim();
    if (!text) return;
    if (session && session.ready) session.sendText(`[App] The learner tapped your message to hear it again. Repeat it slowly and clearly, exactly: "${text.replace(/"/g, "'")}" Say nothing else, do not call any function. Then end your turn and wait.`);
    else if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = 0.85;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }
  });

  // ---------- ekran ----------
  function paint() {
    const c = R();
    $('#frProg').innerHTML = st.finished ? '🏆 Bitdi' : `<b>Verbindung ${st.k + 1}/${N}</b> · ${st.phase === 'route' ? 'marşrutu izah et' : 'harada dəyişir?'}`;
    $('#blScore').textContent = `✅ ${st.ok} · ❌ ${st.bad}`;
    const q = $('#frQ');
    if (st.finished) q.innerHTML = `<div class="bl-done">🏆 <b>Əla! 4 əlaqənin hamısını izah etdin.</b><br>Düz: ${st.ok} · səhv: ${st.bad}</div>`;
    else q.innerHTML = `<span class="fr-ic">🧳</span><div><small>Turist (müəllim) soruşur</small><b>${esc(st.phase === 'route' ? tOpen(c) : tWhere())}</b><span class="fr-sj">${st.phase === 'route' ? `🎯 <b>${esc(destOf(c))}</b> · cədvələ bax: <b>Verbindung ${st.k + 1}</b>` : `🔁 <b>Verbindung ${st.k + 1}</b>: harada düşür, hansı nömrə ilə davam edir?`}</span></div>`;
    const box = $('#blTask');
    if (st.finished) box.innerHTML = '';
    else {
      const [az, ex] = st.phase === 'route' ? [`Cədvələ bax (Verbindung ${st.k + 1}) və yolu izah et: əvvəl nə ilə (nömrəsi ilə), sonra nə ilə və hara.`, exRoute(c)] : ['İndi de: harada düşüb dəyişir və hansı nömrə ilə davam edir.', exChange(c)];
      box.innerHTML = `<div class="tm-t">🎤 <b>Sənin növbən:</b> ${esc(az)}</div><div class="tm-ex ${st.tries ? 'show' : ''}"><button type="button" id="blExBtn">💡 Nümunə</button><span>${esc(ex)}</span></div>`;
      $('#blExBtn').addEventListener('click', () => $('#blTask .tm-ex').classList.toggle('show'));
    }
    // kitabdakı 4 cədvəl
    const legRows = (x) => `<div class="us-r"><i>${x.legs[0].dep}</i><b>${esc(x.legs[0].from)}</b></div><div class="us-r us-l"><i class="${x.legs[0].k === 'U' ? 'us-u' : 'us-b'}">${esc(lineName(x.legs[0]))}</i><span>→ ${esc(x.legs[0].dir)}</span></div><div class="us-m">${x.legs[0].min} Min.</div><div class="us-r"><i>${x.legs[0].arr}</i><b>${esc(x.legs[0].stop)}</b></div><div class="us-m">🚶 Fußweg ${x.walk} Min.</div><div class="us-r"><i>${x.legs[1].dep}</i><b>${esc(x.legs[1].from)}</b></div><div class="us-r us-l"><i class="${x.legs[1].k === 'U' ? 'us-u' : 'us-b'}">${esc(lineName(x.legs[1]))}</i><span>→ ${esc(x.legs[1].dir)}</span></div><div class="us-m">${x.legs[1].min} Min.</div><div class="us-r"><i>${x.legs[1].arr}</i><b>${esc(x.legs[1].stop)}</b></div>`;
    $('#vkTable').innerHTML = CONNS.map((x, i) => `<div class="us-card ${i === st.k && !st.finished ? 'cur' : ''}"><div class="us-h">Verbindung ${i + 1}: ${i < st.k || st.finished ? '✅' : ''}</div>${legRows(x)}</div>`).join('');
  }
  paint();
  const rb = $('#blRestart');
  if (rb)
    rb.addEventListener('click', () => {
      if (!confirm('Əvvəldən başlasın?')) return;
      store.set(KEY, null);
      ctx.teardown();
      renderUmsteigen(ctx);
    });

  // ---------- gediş ----------
  const sayIt = (line) => {
    st.lastLine = line;
    return `say exactly in German: "${line}" Then end your turn and wait for the learner.`;
  };
  function finish() {
    st.finished = true;
    save();
    const done = store.get('done', {});
    done[d.id] = done[d.id] || Date.now();
    store.set('done', done);
    paint();
    fx.win();
    confetti($('#frQ'));
  }
  function judge(heard) {
    if (st.finished) return 'The lesson is finished. Say goodbye briefly in Azerbaijani.';
    const c = R();
    const route = st.phase === 'route';
    const ex = route ? exRoute(c) : exChange(c);
    const sources = [String(heard || '').trim(), userUtter.trim()].filter(Boolean);
    let res = null;
    for (const t of sources) {
      const r = route ? checkRoute(t, c) : checkChange(t, c);
      if (r.ok) {
        res = r;
        break;
      }
      if (!res) res = r;
    }
    res = res || { ok: false, az: 'Cavab ver.' };
    const said = sources[0] || '—';
    if (!res.ok) {
      st.tries++;
      st.bad++;
      fx.oops();
      if ((said.match(/[a-zäöüß]{2,}/gi) || []).length >= 2) saveMistake(cat, d, { wrong: said, correct: ex, explanation: res.az });
      addLine('mnote', `❌ ${res.az}`);
      save();
      paint();
      return `WRONG. Explain in ${expl} using exactly this content (naturally, no label or prefix): ${res.az} Then say the correct German sentence slowly: "${ex}" and ask the learner in ${expl} to say it again. Then end your turn.`;
    }
    st.ok++;
    st.tries = 0;
    fx.ding();
    addLine('okline', `✅ ${said}`);
    if (route) {
      // marşrut düzdür → turist soruşur: harada dəyişim?
      st.phase = 'change';
      save();
      paint();
      return `CORRECT. ${sayIt(tWhere())}`;
    }
    // dəyişmə yeri düzdür → təşəkkür, növbəti əlaqə
    st.k++;
    st.phase = 'route';
    if (st.k >= N) {
      st.k = N - 1;
      save();
      setTimeout(() => alive() && finish(), 1200);
      return `CORRECT. Say in German: "${tThanks()}" Then say in ${expl}: "Əla! Dörd əlaqənin hamısını izah etdin — marşrut nömrəsi, mit dem / mit der, zum / zur və umsteigen artıq bilirsən. Afərin!" Then end your turn.`;
    }
    save();
    paint();
    return `CORRECT. Say in German: "${tThanks()}" Then say in ${expl}: "Növbəti əlaqə — Verbindung ${st.k + 1}." Then ${sayIt(tOpen(R()))}`;
  }
  const resumeTail = () => sayIt(st.phase === 'route' ? tOpen(R()) : tWhere());

  // ---------- səsli sessiya ----------
  let waitTimers = [];
  const stopWaiting = () => (waitTimers.forEach(clearTimeout), (waitTimers = []));
  let micOn = true;
  const idleStatus = () => (ptt ? 'Danışmaq üçün 🎙️ düyməsini basılı saxla' : micOn ? '🎧 Dinləyirəm… danış' : '🔇 Mikrofon bağlıdır');

  startBtn.addEventListener('click', async () => {
    if (st.finished) {
      store.set(KEY, null);
      ctx.teardown();
      renderUmsteigen(ctx);
      return;
    }
    dlog.start(`${d.title} · ${s.mode}`);
    fx.init();
    startBtn.disabled = true;
    setStatus('Qoşulur…');
    chat.innerHTML = '';
    let started = Date.now();
    session = new LiveSession({
      apiKey: s.apiKey,
      model: (!s.modelPicked && store.get('workingModel')) || s.model,
      fallbackModels: MODELS,
      transcriptionLanguages: ['de-DE', 'az-AZ'],
      voice: s.voice,
      pushToTalk: ptt,
      holdBuffer: true, // basılı ikən səsi saxla — buraxanda hamısı birlikdə getsin
      systemText: umsteigenPrompt(expl),
      log: (k, x) => dlog.add(k, x),
      tools: TOOLS,
      onTool(name, args) {
        stopWaiting();
        if (name !== 'learner_said') return 'unknown function';
        if (args.heard) addLine('heardline', `🧑‍🏫 Müəllim eşitdi: ${args.heard}`);
        return new Promise((r) => setTimeout(r, 500)).then(() => judge(args.heard));
      },
      onEvent(type, data) {
        switch (type) {
          case 'ready': {
            if (data && data.model && !data.reconnect) store.set('workingModel', data.model);
            if (data && data.reconnect) {
              setStatus(idleStatus());
              sys(data.resumed ? '✅ Bağlantı bərpa olundu.' : `✅ Yenidən qoşuldu (${data.model}).`);
              session.sendText(`[App] The connection was restarted. Same lesson. Do NOT greet. Then ${resumeTail()}`);
              break;
            }
            if (data && data.model) sys(`🤖 Model: ${data.model}`);
            const r = $('.bl-rb');
            if (r) r.remove();
            started = Date.now();
            startBtn.hidden = true;
            micBtn.hidden = endBtn.hidden = textForm.hidden = false;
            setStatus(idleStatus());
            if (st.started) session.sendText(`[App] The learner continues (progress saved). Do NOT explain again. Say in ${expl}: "Xoş gəldin! Davam edirik." Then ${resumeTail()}`);
            else {
              st.started = true;
              save();
              session.sendText(`[App] Start the lesson. Say in ${expl}, ONCE and briefly: "Mən turistəm, yolu soruşuram. Sən cədvələ baxıb izah edirsən: 'Sie fahren mit der U3. Dann fahren Sie mit dem Bus zum Stadtpark.' Sonra soruşuram, harada dəyişim — sən deyirsən: 'Sie steigen am Marktplatz um und fahren mit dem Bus 4 weiter.' Marşrutun nömrəsini və dəyişmə yerini hər dəfə cədvələ uyğun dəyiş. Başlayaq — Verbindung 1!" Then ${sayIt(tOpen(R()))}`);
            }
            ctx.setTimer(
              setInterval(() => {
                const sec = Math.floor((Date.now() - started) / 1000);
                timerEl.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
              }, 1000),
            );
            break;
          }
          case 'userText':
            data = String(data).replace(/<[^>]*>/g, '');
            if (!data.trim()) break;
            userUtter += data;
            addText('user', data);
            break;
          case 'aiText':
            stopWaiting();
            if (last && last.role === 'user') last.open = false;
            addText('ai', data);
            break;
          case 'turnComplete':
            stopWaiting();
            if (last) last.open = false;
            break;
          case 'speaking':
            if (data) stopWaiting();
            setStatus(data ? '🗣️ Müəllim danışır…' : idleStatus());
            break;
          case 'level':
            levelEl.style.width = `${Math.round(data * 100)}%`;
            break;
          case 'reconnecting':
            sys(`⚠️ Bağlantı qopdu (kod ${data.code}). Yenidən qoşulur… (${data.attempt})`);
            setStatus('🔄 Yenidən qoşulur…');
            break;
          case 'close':
            sys(closeMessage(data));
            setStatus('Bağlantı bitdi');
            micBtn.hidden = endBtn.hidden = textForm.hidden = true;
            startBtn.hidden = false;
            startBtn.disabled = false;
            startBtn.textContent = st.finished ? '🔄 Yenidən' : '🔄 Yenidən qoşul';
            if (session) session.cleanup();
            break;
        }
      },
    });
    ctx.setSession(session);
    try {
      await session.start();
    } catch (e) {
      sys(e && e.name === 'NotAllowedError' ? '🎙️ Mikrofon icazəsi verilmədi.' : `Xəta: ${e.message || e}`);
      ctx.teardown();
      startBtn.disabled = false;
      setStatus('Hazır');
    }
  });

  // Mikrofon
  let releaseTimer = null;
  function newPress() {
    userUtter = '';
    if (last && last.role === 'user') last.open = false;
  }
  if (ptt) {
    micBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      micBtn.classList.add('hold');
      if (releaseTimer) {
        clearTimeout(releaseTimer);
        releaseTimer = null;
        if (session) session.setSending(false);
      }
      stopWaiting();
      newPress();
      if (session) session.setSending(true);
      setStatus('🔴 Danış… (buraxanda göndərilir)');
    });
    const up = () => {
      if (!micBtn.classList.contains('hold')) return;
      micBtn.classList.remove('hold');
      setStatus('⏳ Cavab gözlənilir…');
      releaseTimer = setTimeout(() => {
        releaseTimer = null;
        if (!session) return;
        session.setSending(false);
        stopWaiting();
        waitTimers.push(setTimeout(() => session && session.sendSilenceAndEnd(1.2), 4000));
        waitTimers.push(setTimeout(() => session && session.ready && session.sendText('[App] The learner has finished speaking. Call learner_said with what they said now.'), 8000));
      }, 450);
    };
    micBtn.addEventListener('pointerup', up);
    micBtn.addEventListener('pointerleave', up);
    micBtn.addEventListener('pointercancel', up);
    micBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  } else {
    micBtn.addEventListener('click', () => {
      micOn = !micOn;
      if (session) session.setSending(micOn);
      micBtn.classList.toggle('off', !micOn);
      setStatus(idleStatus());
    });
  }

  endBtn.addEventListener('click', () => session && session.sendText('[App] The learner wants to stop. Say goodbye briefly in Azerbaijani; the progress is saved.'));

  textForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#textIn');
    const t = inp.value.trim();
    if (!t || !session) return;
    newPress();
    userUtter = t;
    addText('user', t);
    last.open = false;
    dlog.add('yazılı', t);
    session.sendText(`[App] The learner TYPED this: "${t}". The app already checked it: ${judge(t)}`);
    inp.value = '';
  });
}
