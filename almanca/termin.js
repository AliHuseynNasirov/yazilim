// "Termine machen" (5-ci bölmə) — günün hissələri + telefonla termin danışığı, səsli (Gemini). app.js yalnız renderTermin(ctx) çağırır.
//
// 1) 6 sual: saat → günün hissəsi + salam ("Das ist am Vormittag. Guten Morgen!").
// 2) 4 zəng, rollar növbə ilə: şagird müştəri (kartındakı boş vaxtlara baxır) / şagird ofisdə (termin dəftərindən vaxt təklif edir).
// Kitabdakı bütün ifadələr: Ich hätte gern / Ich möchte / Haben Sie noch einen Termin / Können Sie …; Ja, das passt / geht;
// Nein, das geht / passt leider nicht; Nein, aber geht es am … um …?; Dann bis … Auf Wiederhören! Düz/səhv qərarını TƏTBİQ verir.

import { LiveSession } from './live.js';
import { plausibleTranscript } from './checker.js';
import { correctionRules } from './prompt.js';
import { PARTS, DAYS, REQS, RESPS, hhmm, newLesson, opening, task, answer } from './termin-core.js';
import { dlog, showLogOverlay } from './log.js';

const LANG = { az: 'Azerbaijani', tr: 'Turkish', de: 'very simple German' };

function terminPrompt(expl) {
  return `You are a friendly German teacher. The learner is an A1.1 beginner whose native language is Azerbaijani.
Lesson "Termine machen": times of day (am Morgen, am Vormittag …, Guten Morgen / Guten Tag / Guten Abend / Gute Nacht) and making appointments by phone at the hairdresser "Friseur Haareszeiten". You and the learner take turns: sometimes the learner is the customer, sometimes the learner works at the hairdresser's.

THE APP CONTROLS THE LESSON. It decides the role, what you say and whether the learner's sentence is correct. Messages starting with "[App]" come from the app — follow them silently and exactly.

YOUR JOB — strictly:
1. Say ONLY what the app tells you, in German, exactly as given, slowly and clearly, like a real phone call. Do not invent times or days.
2. After EVERY sentence of the learner, call the function learner_said with heard = EXACTLY what the learner said, word by word, uncorrected. Then follow the function response exactly.
3. If the response says WRONG: step out of your role for a moment, explain in ${expl} using the content the app gives you (naturally, no label or prefix), say the correct German sentence slowly and ask the learner in ${expl} to say it again. Then end your turn and wait.
4. If the response says CORRECT: stay in your role, do not praise, and say exactly what the response tells you.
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

export function renderTermin(ctx) {
  const { $app, d, cat, store, esc, header, fx, confetti, saveMistake, closeMessage, MODELS } = ctx;
  const s = ctx.settings();
  const ptt = s.mode === 'ptt';
  const expl = LANG[s.explainLang] || LANG.az;
  const KEY = `termin.${d.id}`;
  const fresh = () => ({ v: 1, items: newLesson(), i: 0, used: { req: {}, resp: {} }, ok: 0, bad: 0, tries: 0, started: false, finished: false });
  const save = () => store.set(KEY, st);
  let st = store.get(KEY, null);
  if (!st || st.v !== 1 || !Array.isArray(st.items)) {
    st = fresh();
    save();
  }
  const it = () => st.items[st.i];
  const nTz = () => st.items.filter((x) => x.kind === 'tz').length;
  const callNo = () => st.items.slice(0, st.i + 1).filter((x) => x.kind !== 'tz').length;

  $app.innerHTML = `
    ${header(esc(d.title), `#/d/${d.id}`)}
    <main class="practice tm">
      <div class="tm-top"><span id="tmProg"></span><span id="tmScore"></span></div>
      ${st.started && !st.finished ? '<div class="resume-bar tm-rb">↩️ Qaldığın yerdən davam <button type="button" id="tmRestart">🔄 Yenidən başla</button></div>' : ''}
      <div class="tm-mid" id="tmMid">
        <div class="tm-card" id="tmCard"></div>
        <div class="tm-task" id="tmTask"></div>
        <div class="tm-lists" id="tmLists"></div>
        <details class="tm-parts"><summary>🕐 Günün hissələri (Tageszeiten)</summary>
          <table>${PARTS.map((p) => `<tr><td><b>${esc(p.de)}</b></td><td>${hhmm(p.from)}–${hhmm(p.to)}</td><td>${esc(p.greet)}!</td></tr>`).join('')}</table>
        </details>
        <div id="chat" class="chat tm-chat"><div class="sys">${s.apiKey ? 'Əvvəl günün hissələri, sonra telefonla termin danışığı. Başlamaq üçün düyməyə bas.' : '🔑 Əvvəlcə <a href="#/settings">Ayarlar</a>-da API açarını yaz.'}</div></div>
      </div>
      <div class="controls">
        <div class="status"><span id="status">Hazır</span><span><button id="logBtn" type="button" class="mini-btn" title="Jurnal">📋</button> <span id="timer"></span></span></div>
        <div class="meter"><span id="level"></span></div>
        <div class="buttons">
          <button class="btn primary big" id="startBtn" ${s.apiKey ? '' : 'disabled'}>${st.finished ? '🔄 Yeni dərs' : '▶️ Başla'}</button>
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
    const m = $('#tmMid');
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
  // Eşitməyəndə: müəllimin mesajına toxun — yenidən səslənsin (neçə dəfə bassan, o qədər)
  chat.addEventListener('click', (e) => {
    const el = e.target.closest('.msg.ai');
    if (!el) return;
    const text = (el.querySelector('.tx') || el).textContent.trim();
    if (!text) return;
    el.classList.remove('tap');
    void el.offsetWidth;
    el.classList.add('tap');
    dlog.add('təkrar', text);
    if (session && session.ready) {
      session.sendText(`[App] The learner tapped your message to hear it again. Repeat it slowly and clearly, exactly: "${text.replace(/"/g, "'")}" Say nothing else, do not call any function. Then end your turn and wait.`);
    } else if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = 0.85;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }
  });
  function addText(role, text) {
    if (!last || last.role !== role || !last.open) {
      const el = document.createElement('div');
      el.className = `msg ${role}`;
      // müəllimin mesajı: mətn + aydın görünən "Yenə dinlə" düyməsi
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

  // ---------- ekran ----------
  const dayLabel = (day, x) => `${DAYS[day]}${day === x.today ? ' (heute)' : day === x.today + 1 ? ' (morgen)' : ''}`;
  function paint() {
    const x = it();
    $('#tmProg').innerHTML = st.finished ? '🏆 Dərs bitdi' : x.kind === 'tz' ? `<b>1. Günün hissələri</b> · ${st.i + 1}/${nTz()}` : `<b>2. Zəng ${callNo()}/4</b> · ${x.kind === 'cust' ? 'sən müştərisən 📱' : 'sən ofisdəsən 💇'}`;
    $('#tmScore').textContent = `✅ ${st.ok} · ❌ ${st.bad}`;
    const card = $('#tmCard');
    if (st.finished) {
      card.innerHTML = `<div class="tm-done">🏆 <b>Əla! Termin dərsini bitirdin.</b><br>Düz: ${st.ok} · səhv: ${st.bad}</div>`;
    } else if (x.kind === 'tz') {
      card.innerHTML = `<div class="tm-tz"><b class="tm-clock">${hhmm(x.t)}</b><div><small>Welche Tageszeit ist das?</small><b>Wie grüßt man?</b></div></div>`;
    } else {
      const head = `<div class="tm-head"><span>📞 Friseur „Haareszeiten“</span><span>🕐 indi ${hhmm(x.now)} · bu gün: <b>${DAYS[x.today]}</b></span></div>`;
      if (x.kind === 'cust') {
        const rows = DAYS.map((name, day) => {
          if (day < x.today) return '';
          const w = x.free.find((f) => f.day === day);
          return `<div class="tm-cal ${w ? 'free' : 'busy'}"><b>${esc(dayLabel(day, x))}</b><span>${w ? `✅ boşsan: ${hhmm(w.from)}–${hhmm(w.to)}` : '❌ məşğulsan (işləyirsən)'}</span></div>`;
        }).join('');
        card.innerHTML = `${head}<div class="tm-sub">📅 Sənin təqvimin — yalnız yaşıl vaxtlarda gələ bilərsən</div>${rows}`;
      } else {
        const rows = x.book.map((b) => `<div class="tm-cal free"><b>${esc(dayLabel(b.day, x))}</b><span>✅ ${hhmm(b.t)} — boş termin</span></div>`).join('');
        card.innerHTML = `${head}<div class="tm-sub">📒 Termin dəftəri — yalnız bu vaxtlar boşdur · zəng edən: <b>${esc(x.caller)}</b></div>${rows}`;
      }
    }
    // tapşırıq
    const box = $('#tmTask');
    if (st.finished) box.innerHTML = '';
    else {
      const [az, ex] = task(x);
      box.innerHTML = `<div class="tm-t">🎤 <b>Sənin növbən:</b> ${esc(az)}</div>
        <div class="tm-ex ${st.tries ? 'show' : ''}"><button type="button" id="tmExBtn">💡 Nümunə</button><span>${esc(ex)}</span></div>`;
      $('#tmExBtn').addEventListener('click', () => $('#tmTask .tm-ex').classList.toggle('show'));
    }
    // yadda qalsın: xahiş və cavab formaları
    $('#tmLists').innerHTML = `<div class="tm-list"><b>📝 Termin istəmək</b>${REQS.map((r) => `<span class="${st.used.req[r.k] ? 'on' : ''}">${st.used.req[r.k] ? '✅' : '⬜'} ${esc(r.de)}</span>`).join('')}</div>
      <div class="tm-list"><b>💬 Cavab vermək</b>${RESPS.map((r) => `<span class="${st.used.resp[r.k] ? 'on' : ''}">${st.used.resp[r.k] ? '✅' : '⬜'} ${esc(r.de)}</span>`).join('')}</div>`;
  }
  paint();
  const rb = $('#tmRestart');
  if (rb)
    rb.addEventListener('click', () => {
      if (!confirm('Dərs əvvəldən başlasın?')) return;
      store.set(KEY, null);
      ctx.teardown();
      renderTermin(ctx);
    });

  // ---------- gediş ----------
  const sayIt = (line) => {
    st.lastLine = line; // yenidən qoşulanda müəllim son sözünü təkrar etsin
    return `say exactly in German: "${line}" Then end your turn and wait for the learner.`;
  };
  function startItem(prefix = '') {
    const x = it();
    st.tries = 0;
    save();
    paint();
    if (x.kind === 'tz') return `${prefix}${sayIt(opening(x))}`;
    const intro = x.kind === 'cust'
      ? `Say in ${expl}: "Zəng ${callNo()}: sən müştərisən. Friseur Haareszeiten-ə zəng edirsən — təqviminə bax." Then you are the receptionist: `
      : `Say in ${expl}: "Zəng ${callNo()}: indi sən Friseur Haareszeiten-də işləyirsən. Telefon zəng çalır — telefonu aç və termin dəftərinə bax." Then `;
    return `${prefix}${intro}${sayIt(opening(x))}`;
  }
  function finish() {
    st.finished = true;
    save();
    const done = store.get('done', {});
    done[d.id] = done[d.id] || Date.now();
    store.set('done', done);
    paint();
    fx.win();
    confetti($('#tmCard'));
  }
  function judge(heard) {
    if (st.finished) return 'The lesson is finished. Say goodbye briefly in Azerbaijani.';
    const x = it();
    const ex = task(x)[1];
    const sources = [String(heard || '').trim(), userUtter.trim()].filter(Boolean);
    let res = null;
    for (const t of sources) {
      const copy = JSON.parse(JSON.stringify(x));
      const r = answer(copy, t);
      if (r.ok) {
        res = r;
        st.items[st.i] = copy; // addım irəlilədi
        break;
      }
      if (!res) res = r;
    }
    res = res || { ok: false, az: task(x)[0], used: { req: [], resp: [] } };
    const said = sources[0] || '—';
    if (res.ok) {
      (res.used.req || []).forEach((k) => (st.used.req[k] = true));
      (res.used.resp || []).forEach((k) => (st.used.resp[k] = true));
    }
    if (!res.ok) {
      st.tries++;
      st.bad++;
      fx.oops();
      if ((said.match(/[a-zäöüß]{2,}/gi) || []).length >= 2) saveMistake(cat, d, { wrong: said, correct: ex, explanation: res.az });
      addLine('mnote', `❌ ${res.az}`);
      save();
      paint();
      return `WRONG. Step out of your role for a moment: explain in ${expl} using exactly this content (naturally, no label or prefix): ${res.az} Then say the correct German sentence slowly: "${ex}" and ask the learner in ${expl} to say it again. Then end your turn. Stay at this step.`;
    }
    st.ok++;
    st.tries = 0;
    fx.ding();
    addLine('okline', `✅ ${said}`);
    const C = 'CORRECT — stay in your role, do not praise. Then ';
    if (!res.done) {
      save();
      paint();
      return C + sayIt(res.say);
    }
    // bu element bitdi
    const before = res.say ? `say exactly in German: "${res.say}" Then ` : '';
    st.i++;
    if (st.i >= st.items.length) {
      st.i = st.items.length - 1;
      save();
      setTimeout(() => alive() && finish(), 1200);
      return `CORRECT. ${before}say in ${expl}: "Əla! Dərs bitdi — günün hissələrini və termin danışığını öyrəndin. Afərin!" Then end your turn.`;
    }
    const wasTz = st.items[st.i - 1].kind === 'tz';
    const prefix = `CORRECT. ${before}${wasTz && it().kind !== 'tz' ? `say in ${expl}: "Əla! İndi telefonla termin danışığı." Then ` : wasTz ? 'say in German: "Richtig!" Then ' : ''}`;
    return startItem(prefix);
  }
  function resumeTail() {
    const x = it();
    if ((x.kind === 'tz') || (x.kind === 'cust' && x.step === 'intro') || (x.kind === 'rec' && x.step === 'phone')) return startItem('');
    return st.lastLine ? `say again exactly in German: "${st.lastLine}" Then end your turn and wait for the learner.` : `say in ${expl}: "Davam edirik — sənin növbəndir." Then end your turn and wait.`;
  }

  // ---------- səsli sessiya ----------
  let waitTimers = [];
  const stopWaiting = () => (waitTimers.forEach(clearTimeout), (waitTimers = []));
  let micOn = true;
  const idleStatus = () => (ptt ? 'Danışmaq üçün 🎙️ düyməsini basılı saxla' : micOn ? '🎧 Dinləyirəm… danış' : '🔇 Mikrofon bağlıdır');

  startBtn.addEventListener('click', async () => {
    if (st.finished) {
      store.set(KEY, null);
      ctx.teardown();
      renderTermin(ctx);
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
      systemText: terminPrompt(expl),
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
            const r = $('.tm-rb');
            if (r) r.remove();
            started = Date.now();
            startBtn.hidden = true;
            micBtn.hidden = endBtn.hidden = textForm.hidden = false;
            setStatus(idleStatus());
            if (st.started) session.sendText(`[App] The learner continues (progress saved). Do NOT explain again. Say in ${expl}: "Xoş gəldin! Davam edirik." Then ${resumeTail()}`);
            else {
              st.started = true;
              save();
              session.sendText(startItem(`[App] Start the lesson. Say in ${expl}, ONCE and briefly: "Termin dərsi! Əvvəl günün hissələri: mən saatı deyəcəyəm, sən günün hissəsini və salamı de. Sonra telefonla termin danışacağıq." Then `));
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
            startBtn.textContent = st.finished ? '🔄 Yeni dərs' : '🔄 Yenidən qoşul';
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
