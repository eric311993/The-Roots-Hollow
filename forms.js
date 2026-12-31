// 樹根樹洞｜問卷共用程式（booking.html、feedback.html）
// 題目寫在各自的網頁裡，答案由 code.gs 存進試算表。
const API = 'https://script.google.com/macros/s/AKfycby7YI5w8AtgKVItw2UH76130mOvkxk8X0c1YN-EtnwPrr9K6RkOKNbRrpQKaT0P8QQ-/exec';  // Apps Script 的網址

const $ = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter(k => k != null));
  return el;
};
const main = document.querySelector('main');
const KEY = 'trh-' + FORM.id;
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

// 填到一半的內容只留在這個分頁（sessionStorage），關掉分頁或送出後就清掉
let S = { id: newId(), page: 0, a: {} };
try { S = JSON.parse(sessionStorage.getItem(KEY)) || S; } catch (e) {}
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

// ── 語言：一次只顯示一種；送出的答案是中英並列的完整文字 ──
let lang = /[?&]lang=en/.test(location.search) ? 'en' : 'zh', view;
const cjk = /[\u3400-\u9fff]/;
const en = s => cjk.test(s) ? '' : 'e'; // 整句英文：Caveat 字小，字級要大一點
function pair(s) { // 一行文字 → [中文, 英文]
  if (FORM.both && FORM.both[s]) return FORM.both[s];
  if (s[0] === '=') return [s.slice(1), s.slice(1)]; // = 開頭：兩種語言都顯示
  if (!cjk.test(s)) return ['', s];
  const m = s.match(/^(.+?)｜([A-Za-z].*)$/) || s.match(/^(.+?) \/ ([A-Za-z].*)$/) || s.match(/^(.+[。？])\s?([A-Z].*)$/) || s.match(/^([\u3400-\u9fff]+)（([A-Za-z ]+)）$/);
  if (!m) return [s, ''];
  const head = (m[1].match(/^(\d\ufe0f\u20e3 |\d\. |• )/) || [''])[0], tail = (m[2].match(/\s?[（(][^（()）]*[)）]$/) || [''])[0];
  return [m[1] + (/[)）]$/.test(m[1]) ? '' : tail), head + m[2]];
}
const L = s => cjk.test(s) || s.includes('\n')
  ? s.split(/\n\s*\n/).map(p => p.split('\n').map(l => l && pair(l)[lang === 'en' ? 1 : 0]).filter(Boolean).join('\n')).filter(Boolean).join('\n\n').trim() : s;

function setLang(to) {
  lang = to;
  document.documentElement.lang = to === 'en' ? 'en' : 'zh-Hant';
  document.documentElement.classList.toggle('en-mode', to === 'en');
  document.getElementById('btnZh').classList.toggle('active', to === 'zh');
  document.getElementById('btnEn').classList.toggle('active', to === 'en');
  try { history.replaceState(null, '', to === 'en' ? '?lang=en' : location.pathname); } catch (e) {}
  if (view) view();
}
document.getElementById('btnZh').onclick = () => setLang('zh');
document.getElementById('btnEn').onclick = () => setLang('en');

// 說明文字；[文字](網址) 變成連結
function text(str, cls = '') {
  const box = $('div', { className: 'txt ' + cls });
  L(str).split(/\n\s*\n/).forEach(par => {
    const p = $('p');
    par.split('\n').forEach((line, i) => {
      const span = $('span', { className: en(line) });
      line.split(/(\[[^\]]+\]\(https:[^)]+\))/).forEach(s => {
        const m = s.match(/^\[(.+)\]\((.+)\)$/);
        span.append(m ? $('a', { href: m[2], target: '_blank', rel: 'noopener', textContent: m[1] }) : s);
      });
      if (i && !span.className) p.append('\n');
      p.append(span);
    });
    box.append(p);
  });
  return box;
}

const heading = (tag, title) => $(tag, { tabIndex: -1, textContent: L(title) });

function options(q, name, get, set) {
  const type = q.type === 'check' ? 'checkbox' : 'radio';
  const cur = () => [].concat(get() ?? []);
  const change = (val, on) => {
    if (type === 'radio') return set(val);
    const rest = cur().filter(v => val.other != null ? v.other == null : v !== val);
    set(on ? [...rest, val] : rest);
  };
  const box = q.options.map(o => {
    const input = $('input', { type, name, checked: cur().includes(o) });
    input.onchange = () => change(o, input.checked);
    return $('label', { className: 'o' }, input, $('span', { className: en(L(o)), textContent: L(o) }));
  });
  if (q.other) {
    const had = cur().find(v => v.other != null);
    const input = $('input', { type, name, checked: !!had });
    const field = $('input', { type: 'text', maxLength: 500, value: had ? had.other : '' });
    field.setAttribute('aria-label', L('其他｜Other'));
    input.onchange = () => { change({ other: field.value }, input.checked); if (input.checked) field.focus(); };
    field.oninput = () => { input.checked = true; change({ other: field.value }, true); };
    box.push($('div', { className: 'o other' }, $('label', { className: 'o', style: 'padding:0' }, input, $('span', { textContent: L('其他｜Other') })), field));
  }
  return box;
}

const asked = q => !q.when || q.when(S.a); // 有些題目要看前面怎麼答才出現；沒出現的不檢查、也不送
function question(q, n) {
  if (q.type === 'info') return $('div', { className: 'info', hidden: !asked(q) }, $('h3', { textContent: L(q.title) }), q.help ? text(q.help) : null);
  const get = () => S.a[q.title], set = v => { S.a[q.title] = v; save(); el.classList.remove('bad'); };
  const single = q.type === 'text' || q.type === 'long' || q.type === 'date';
  const title = $(single ? 'label' : 'legend', { className: 't ' + en(L(q.title)) }, L(q.title), q.required ? $('span', { className: 'req', textContent: ' *' }) : null);
  const el = $(single ? 'div' : 'fieldset', { className: 'q', hidden: !asked(q) }, title, q.help ? text(q.help) : null);
  const name = 'q' + n;

  if (single) {
    const f = $(q.type === 'long' ? 'textarea' : 'input', { id: name, value: get() || '', maxLength: 5000 });
    if (q.type !== 'long') f.type = q.type === 'date' ? 'date' : q.input || 'text';
    if (q.auto) f.autocomplete = q.auto;
    if (q.type === 'date') f.max = new Date().toLocaleDateString('sv');
    f.oninput = () => set(f.value);
    title.htmlFor = name;
    el.append(f);
  } else if (q.type === 'datetime') {
    el.append(slots(q, get, set, el));
  } else if (q.type === 'scale') {
    const box = $('div', { className: 'scale' });
    for (let i = 1; i <= 7; i++) {
      const input = $('input', { type: 'radio', name, checked: get() === i });
      input.onchange = () => set(i);
      box.append($('label', {}, String(i), input));
    }
    el.append(box, $('div', { className: 'ends' }, $('span', { textContent: L(q.ends[0]) }), $('span', { textContent: L(q.ends[1]) })));
  } else if (q.type === 'grid') {
    q.rows.forEach((r, i) => el.append($('fieldset', { className: 'row' }, $('legend', { className: 't', textContent: L(r) }),
      ...options({ type: 'radio', options: q.options }, name + '-' + i, () => (get() || {})[r], v => set({ ...get(), [r]: [v] })))));
  } else {
    el.append(...options(q, name, get, set));
  }
  el.append($('p', { className: 'err', role: 'alert' }));
  el.check = () => {
    if (!asked(q)) return true;
    const msg = L(problem(q, get()));
    el.classList.toggle('bad', !!msg);
    el.querySelector(':scope > .err').textContent = msg;
    return !msg;
  };
  return el;
}

// ── 可預約時段：跟 code.gs 拿日曆上的空檔；拿不到、沒有空檔，或客人想自己填，就改成日期和時間兩格 ──
const F = { at: 0, list: null }; // list：[[開始, 結束], …]，一段就是一場，只從開頭開始；空陣列就是沒有空檔
const TZ = 'America/New_York';
const HERE = Intl.DateTimeFormat().resolvedOptions().timeZone; // 客人那邊的時區：畫面顯示他的時間，存進試算表的一律是紐約時間
const stamp = (ms, timeZone = TZ) => new Date(ms).toLocaleString('sv', { timeZone, dateStyle: 'short', timeStyle: 'short' }); // 2027-01-05 14:30
const dayOf = (ms, timeZone = TZ) => new Date(ms).toLocaleDateString(lang === 'en' ? 'en-US' : 'zh-TW', { timeZone, month: 'numeric', day: 'numeric', weekday: 'short' });
const timeOf = (ms, timeZone = TZ) => {
  if (lang === 'en') return new Date(ms).toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
  const [h, m] = stamp(ms, timeZone).slice(11).split(':'); // 半夜寫「凌晨12:00」，不寫「上午12:00」
  return (h < 5 ? '凌晨' : h < 12 ? '上午' : h < 13 ? '中午' : h < 18 ? '下午' : '晚上') + (h % 12 || 12) + ':' + m;
};

function slots(q, get, set, el) {
  const box = $('div', { className: 'slots' });
  const length = () => { const v = S.a[q.service]; return v == null ? 0 : +((v.other ?? v).match(/(\d+) mins/) || [])[1] || 60; };
  const say = s => $('p', { className: 'note ' + en(L(s)), textContent: L(s) });
  let mins = length(), day;
  const link = (s, manual) => $('button', { type: 'button', className: 'link', textContent: L(s), onclick: () => { S.manual = manual; S.slot = false; S.hand = ''; set(''); draw(); } });

  const chosen = ms => {
    const at = z => dayOf(ms, z) + ' ' + timeOf(ms, z), ny = at(TZ), local = at(HERE) === ny ? '' : at(HERE);
    return $('p', { className: 'chosen' + (lang === 'en' ? ' e' : ''), textContent: lang === 'en'
      ? 'You chose ' + (local ? local + ' your time (' + ny + ' in New York).' : ny + '.') : '你選了 ' + (local ? local + '，紐約是 ' : '') + ny + '。' });
  };
  const byHand = () => {
    const [d, t] = (S.hand || ' ').split(' '), out = $('div');
    const show = () => { const ms = /-\d\d \d\d:/.test(S.hand) && Date.parse(S.hand.replace(' ', 'T')); out.replaceChildren(...(ms ? [chosen(ms)] : [])); return ms; };
    const date = $('input', { type: 'date', value: d }), time = $('input', { type: 'time', value: t });
    date.oninput = time.oninput = () => { S.slot = false; S.hand = (date.value + ' ' + time.value).trim(); const ms = show(); set(ms ? stamp(ms) : S.hand); };
    box.append(say('請留下你方便的日期和時間（你所在地的時間），我們再跟你確認。｜Leave a date and time that works for you (your local time), and we will confirm with you.'),
      $('div', { className: 'two' }, $('label', {}, L('日期｜Date'), date), $('label', {}, L('時間｜Time'), time)), out);
    show();
    if (F.list && F.list.length) box.append(link('看可預約時段｜See open times', false));
  };
  const draw = () => {
    box.replaceChildren();
    if (!F.list) return box.append(say('正在讀取空檔…｜Loading open times…'));
    if (S.manual || !F.list.length) return byHand();
    if (!mins) return box.append(say('先選上面的服務方案，就會看到空檔。｜Choose a service above to see open times.'));
    const starts = F.list.filter(([s, t]) => s + mins * 6e4 <= t).map(([s]) => s);
    const picked = S.slot ? starts.find(x => stamp(x) === get()) : null;
    if (picked == null && get()) { S.slot = false; set(''); } // 換了服務，或這個時間已經沒有了
    const abroad = starts.some(x => stamp(x, HERE) !== stamp(x)), date = x => stamp(x, HERE).slice(0, 10);
    const days = [...new Set(starts.map(date))];
    if (picked != null && !day) day = date(picked);
    if (!days.includes(day)) day = days[0];
    const b = (label, on, onclick) => { const x = $('button', { type: 'button', textContent: label, onclick }); x.setAttribute('aria-pressed', on); return x; };
    if (!days.length) box.append(say('這個服務最近沒有夠長的空檔。｜There is no open time long enough for this service right now.'));
    else box.append(
      say('點一個你方便的時間，送出後我們會先替你留著，再跟你確認。｜Choose a time that works for you. We will hold it once you submit, then confirm with you.'),
      $('div', { className: 'pick' }, ...days.map(d => b(dayOf(starts.find(x => date(x) === d), HERE), d === day, () => { day = d; draw(); }))),
      $('div', { className: 'pick times' }, ...starts.filter(x => date(x) === day).map(x => b(timeOf(x, HERE), x === picked, () => { S.slot = true; set(stamp(x)); draw(); }))),
      say(abroad ? '以上是你所在地的時間。｜Times are shown in your local time.' : '以上都是紐約時間。｜All times are New York time.'));
    if (picked != null) box.append(chosen(picked));
    box.append(link('都不方便？自己填時間｜None of these work? Enter a time', true));
  };
  el.refresh = () => { if (length() !== mins) { mins = length(); if (!S.manual) draw(); } };
  if (Date.now() - F.at > 3e5) {
    F.at = Date.now(); F.list = null;
    fetch(API + '?slots=1', { signal: AbortSignal.timeout(20000) }).then(r => r.json()).then(r => r.free || [], () => []).then(list => { F.list = list; draw(); });
  }
  draw();
  return box;
}

function problem(q, v) {
  const list = [].concat(v ?? []);
  const empty = q.type === 'grid' ? !q.rows.every(r => v && v[r] && v[r].length) : !list.length || String(list[0]).trim() === '';
  if (empty && q.required) return q.type === 'grid' ? '每一列都請選一個。Please answer every row.' : '這一題需要填寫。This question is required.';
  if (list.some(x => x.other != null && !x.other.trim())) return '請寫下「其他」的內容。Please fill in “Other”.';
  if (!empty && q.input === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) return 'Email 看起來不完整，請再看一次。Please check the email address.';
  if (!empty && q.type === 'datetime' && !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v)) return '日期和時間都要選。Please choose both date and time.';
  if (!empty && q.type === 'date' && !/^(19|20)\d\d-\d\d-\d\d$/.test(v)) return '請確認日期。Please check the date.';
  return '';
}

// ── 送出前的檢查頁：FORM.review 有開才會出現（預約問卷）。答案只在客人自己的畫面上，還沒有送出 ──
const DONE = FORM.pages.length - (FORM.review ? 0 : 1); // 最後一頁是第幾頁
const answer = (q, v) => [].concat(v ?? []).map(x => x.other != null ? L('其他｜Other') + (lang === 'en' ? ': ' : '：') + x.other
  : (q.options || []).includes(x) ? L(x) : String(x).trim()).filter(Boolean).join('\n'); // 客人自己打的字照原樣，不拆中英
function whenText(v) { // 回傳 [時間, 小字說明]。存的是紐約時間；客人在別的時區，就寫他當地的時間，紐約時間放小字
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v || '')) return [v || ''];
  const utc = x => Date.parse(x.replace(' ', 'T') + ':00Z'), goal = utc(v);
  let ms = goal;
  for (let i = 0; i < 2; i++) ms += goal - utc(stamp(ms));
  const at = z => dayOf(ms, z) + ' ' + timeOf(ms, z), ny = at(TZ), here = at(HERE);
  return here === ny ? [ny, L('紐約時間｜New York time')]
    : [here, lang === 'en' ? 'Your local time. This is ' + ny + ' in New York.' : '你所在地的時間，也就是紐約的 ' + ny];
}
function review(move) {
  const qa = (t, v, note) => $('div', { className: 'qa' }, $('p', { className: 'ask ' + en(t), textContent: t }),
    $('p', { className: 'ans ' + (v ? en(v) : 'none ' + en(L('沒有填｜Not answered'))), textContent: v || L('沒有填｜Not answered') }),
    note ? $('p', { className: 'note ' + en(note), textContent: note }) : null);
  const edit = (i, what) => {
    const b = $('button', { type: 'button', className: 'link', textContent: L('修改｜Edit'), onclick: () => { S.edit = true; show(i); } });
    b.setAttribute('aria-label', L('修改｜Edit') + (lang === 'en' ? ': ' : '：') + what);
    return b;
  };
  const mail = q => q.input === 'email', at = FORM.pages.findIndex(p => (p.items || []).some(mail));
  const parts = FORM.pages.map((p, i) => {
    const list = (p.items || []).filter(q => q.type !== 'info' && !mail(q) && asked(q)).flatMap(q => {
      const v = S.a[q.title];
      return q.type === 'grid' ? q.rows.map(r => qa(L(r), answer(q, (v || {})[r]))) : [qa(L(q.title).split('\n')[0], ...(q.type === 'datetime' ? whenText(v) : [answer(q, v)]))];
    });
    return list.length ? $('section', { className: 'part' }, $('div', { className: 'top' }, $('h3', { textContent: L(p.title) }), edit(i, L(p.title))), ...list) : null;
  });
  const head = heading('h2', '確認你填寫的內容｜Review Your Answers');
  const go = $('button', { type: 'button', className: 'go', textContent: L('確認送出｜Submit') });
  const back = $('button', { type: 'button', textContent: L('上一頁｜Back'), onclick: () => show(FORM.pages.length - 1) });
  go.onclick = () => { // 改過答案後，可能有題目變成要填
    const bad = FORM.pages.findIndex(p => (p.items || []).some(q => q.type !== 'info' && asked(q) && problem(q, S.a[q.title])));
    if (bad < 0) return send(go, back);
    S.edit = true; show(bad);
    main.querySelector('.go').click();
  };
  main.onchange = null;
  main.replaceChildren(...[
    $('p', { className: 'step', textContent: DONE + ' / ' + DONE }), $('div', { className: 'bar' }, $('i', { style: 'width:100%' })),
    head, text('送出前，請再看一次你填寫的內容。\nPlease review your answers before submitting.', 'lead'),
    at < 0 ? null : $('div', { className: 'info mailto' }, $('div', { className: 'top' }, $('h3', { textContent: 'Email' }), edit(at, 'Email')),
      $('p', { className: 'addr', textContent: String(S.a[FORM.pages[at].items.find(mail).title] || '').trim() }), text('送出後，會寄一份你填寫的內容到這裡，請確認沒有打錯。\nAfter you submit, a copy of your answers will be sent here. Please make sure it’s correct.')),
    ...parts, $('div', { className: 'btns' }, back, go)
  ].filter(Boolean));
  if (move) { scrollTo(0, 0); head.focus({ preventScroll: true }); }
}

function show(page, move = true) {
  view = () => show(S.page, false);
  S.page = page; if (page === FORM.pages.length) S.edit = false;
  save();
  if (page === FORM.pages.length) return review(move);
  const p = FORM.pages[page], last = page === FORM.pages.length - 1;
  const head = heading(page ? 'h2' : 'h1', p.title);
  const items = (p.items || []).map(question);
  main.onchange = () => items.forEach((el, i) => { el.hidden = !asked(p.items[i]); if (el.refresh) el.refresh(); }); // 換了服務，空檔要跟著變
  const go = $('button', { type: 'button', className: 'go', textContent: L(S.edit ? '回到檢查頁｜Back to Review' : last ? (FORM.review ? '檢查內容｜Review' : '送出｜Submit') : page ? '下一頁｜Next' : '開始｜Start') });
  const back = page && !S.edit ? $('button', { type: 'button', textContent: L('上一頁｜Back'), onclick: () => show(page - 1) }) : null;
  go.onclick = () => {
    const bad = items.filter(i => i.check && !i.check());
    if (bad.length) {
      bad[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      const f = bad[0].querySelector('input, textarea');
      if (f) f.focus({ preventScroll: true });
    } else if (S.edit) show(FORM.pages.length);
    else if (last && !FORM.review) send(go, back);
    else show(page + 1);
  };
  main.replaceChildren(...[
    page ? $('p', { className: 'step', textContent: page + ' / ' + DONE }) : null,
    page ? $('div', { className: 'bar' }, $('i', { style: `width:${page / DONE * 100}%` })) : null,
    head, p.text ? text(p.text, 'lead') : null, ...items,
    $('div', { className: 'btns' }, back, go)
  ].filter(Boolean));
  if (move) { scrollTo(0, 0); head.focus({ preventScroll: true }); }
}

async function send(go, back) {
  const lock = on => main.querySelectorAll('button').forEach(b => { b.disabled = on; });
  main.querySelector('.fail')?.remove();
  lock(true);
  go.textContent = L('送出中…｜Sending…');
  const a = FORM.pages.flatMap(p => p.items || []).filter(q => q.type !== 'info')
    .map(q => [q.title, asked(q) ? S.a[q.title] ?? '' : '']); // 沒填的也送，試算表的欄位才會照題目順序
  try {
    const r = await fetch(API, {
      method: 'POST',  // 不要加 Content-Type，不然瀏覽器會擋
      body: JSON.stringify({ form: FORM.id, id: S.id, slot: !!S.slot, site: document.getElementById('site').value, a }),
      signal: AbortSignal.timeout(60000)
    });
    const got = await r.json();
    if (got.taken) return again();
    if (!got.ok) throw 0;
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    view = () => main.replaceChildren($('div', { className: 'end' }, heading('h2', FORM.end.title), text(FORM.end.text, 'lead'),
      $('a', { href: lang === 'en' ? './?lang=en' : './', textContent: L('回到樹洞｜Back to the hollow') })));
    view(); scrollTo(0, 0); main.querySelector('h2').focus({ preventScroll: true });
  } catch (e) {
    lock(false);
    go.textContent = L('再送一次｜Try again');
    const fail = $('div', { className: 'fail', role: 'alert' }, text('還沒有送出成功，你填的內容都還在。請確認網路後再送一次；重送不會變成兩份。\n還是不行的話，請寫信到 eric.hypnotist@gmail.com。\n\nNot sent yet. Your answers are still here. Please check your connection and try again; it will not be sent twice.\nIf it still fails, email eric.hypnotist@gmail.com.'));
    main.append(fail); fail.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

// 送出前，這個時間剛好被別人訂走
function again() {
  const at = FORM.pages.findIndex(p => (p.items || []).some(q => q.type === 'datetime'));
  S.a[FORM.pages[at].items.find(q => q.type === 'datetime').title] = ''; S.slot = false; F.at = 0; S.edit = !!FORM.review;
  show(at);
  const box = main.querySelector('.slots');
  box.before($('p', { className: 'gone', role: 'alert', textContent: L('這個時間剛剛被訂走了，請再選一個。你填的其他內容都還在。｜That time was just taken. Please choose another. Your other answers are still here.') }));
  box.parentNode.scrollIntoView({ block: 'start' });
}

view = () => show(Math.min(S.page, DONE), false);
setLang(lang);
