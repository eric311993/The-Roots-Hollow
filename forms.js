// 樹根樹洞｜問卷共用程式（booking.html、feedback.html）
// 題目寫在各自的網頁裡，文字要和 Google 表單一樣，答案才交得回去。
const API = '';  // ← 貼上 Apps Script 的網址（https://script.google.com/macros/s/…/exec）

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

// ── 語言：一次只顯示一種；送出的答案還是表單原本的完整文字 ──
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

function question(q, n) {
  if (q.type === 'info') return $('div', { className: 'info' }, $('h3', { textContent: L(q.title) }), q.help ? text(q.help) : null);
  const get = () => S.a[q.title], set = v => { S.a[q.title] = v; save(); el.classList.remove('bad'); };
  const single = q.type === 'text' || q.type === 'long' || q.type === 'date';
  const title = $(single ? 'label' : 'legend', { className: 't ' + en(L(q.title)) }, L(q.title), q.required ? $('span', { className: 'req', textContent: ' *' }) : null);
  const el = $(single ? 'div' : 'fieldset', { className: 'q' }, title, q.help ? text(q.help) : null);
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
    const [d, t] = (get() || ' ').split(' ');
    const date = $('input', { type: 'date', value: d }), time = $('input', { type: 'time', value: t });
    date.oninput = time.oninput = () => set((date.value + ' ' + time.value).trim());
    el.append($('div', { className: 'two' }, $('label', {}, L('日期｜Date'), date), $('label', {}, L('時間｜Time'), time)));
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
    const msg = L(problem(q, get()));
    el.classList.toggle('bad', !!msg);
    el.querySelector(':scope > .err').textContent = msg;
    return !msg;
  };
  return el;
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

function show(page, move = true) {
  view = () => show(S.page, false);
  S.page = page; save();
  const p = FORM.pages[page], last = page === FORM.pages.length - 1;
  const head = heading(page ? 'h2' : 'h1', p.title);
  const items = (p.items || []).map(question);
  const go = $('button', { type: 'button', className: 'go', textContent: L(last ? '送出｜Submit' : page ? '下一頁｜Next' : '開始｜Start') });
  const back = page ? $('button', { type: 'button', textContent: L('上一頁｜Back'), onclick: () => show(page - 1) }) : null;
  go.onclick = () => {
    const bad = items.filter(i => i.check && !i.check());
    if (bad.length) {
      bad[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      const f = bad[0].querySelector('input, textarea');
      if (f) f.focus({ preventScroll: true });
    } else if (last) send(go, back);
    else show(page + 1);
  };
  main.replaceChildren(...[
    page ? $('p', { className: 'step', textContent: page + ' / ' + (FORM.pages.length - 1) }) : null,
    page ? $('div', { className: 'bar' }, $('i', { style: `width:${page / (FORM.pages.length - 1) * 100}%` })) : null,
    head, p.text ? text(p.text, 'lead') : null, ...items,
    $('div', { className: 'btns' }, back, go)
  ].filter(Boolean));
  if (move) { scrollTo(0, 0); head.focus({ preventScroll: true }); }
}

async function send(go, back) {
  main.querySelector('.fail')?.remove();
  go.disabled = back.disabled = true;
  go.textContent = L('送出中…｜Sending…');
  const a = FORM.pages.flatMap(p => p.items || []).filter(q => q.type !== 'info')
    .map(q => [q.title, S.a[q.title]]).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length));
  try {
    const r = await fetch(API, {
      method: 'POST',  // 不要加 Content-Type，不然瀏覽器會擋
      body: JSON.stringify({ form: FORM.id, id: S.id, site: document.getElementById('site').value, a }),
      signal: AbortSignal.timeout(60000)
    });
    if (!(await r.json()).ok) throw 0;
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    view = () => main.replaceChildren($('div', { className: 'end' }, heading('h2', FORM.end.title), text(FORM.end.text, 'lead'),
      $('a', { href: lang === 'en' ? './?lang=en' : './', textContent: L('回到樹洞｜Back to the hollow') })));
    view(); scrollTo(0, 0); main.querySelector('h2').focus({ preventScroll: true });
  } catch (e) {
    go.disabled = back.disabled = false;
    go.textContent = L('再送一次｜Try again');
    const fail = $('div', { className: 'fail', role: 'alert' }, text('還沒有送出成功，你填的內容都還在。請確認網路後再送一次；重送不會變成兩份。\n還是不行的話，請寫信到 eric.hypnotist@gmail.com。\n\nNot sent yet. Your answers are still here. Please check your connection and try again; it will not be sent twice.\nIf it still fails, email eric.hypnotist@gmail.com.'));
    main.append(fail); fail.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

// 網址後面加 ?check：和 Google 表單比對題目、選項，不會送出回覆
async function check() {
  const items = FORM.pages.flatMap(p => p.items || []).filter(q => q.type !== 'info')
    .map(({ title, options, rows, required, other }) => ({ title, options, rows, required, other }));
  let msg;
  try {
    const { diff } = await (await fetch(API, { method: 'POST', body: JSON.stringify({ form: FORM.id, check: items }) })).json();
    msg = diff.length ? '和表單不一樣的地方：\n\n' + diff.join('\n\n') : '網頁和表單的 ' + items.length + ' 題完全一樣。';
  } catch (e) { msg = '連不到 code.gs，請檢查 forms.js 最上面的網址和部署設定。'; }
  main.replaceChildren($('div', { className: 'txt', textContent: msg }));
}

if (location.search === '?check') check();
else { view = () => show(Math.min(S.page, FORM.pages.length - 1), false); setLang(lang); }
