/* =========================================================
   Toán Học Sống — sách toán sống
   Một file index.html, hai "cửa":
     • trang độc giả:  .../            (đọc như sách thật, lật trang)
     • bàn viết tác giả: .../#tac-gia (soạn bài, xem trước, đăng)
   Dữ liệu sách nằm ở data/book.js  (window.BOOK_DATA = {...})
   ========================================================= */
(() => {
'use strict';

const LS = { draft:'toansong.draft.v1', prefs:'toansong.prefs.v1', gh:'toansong.github.v1', seen:'toansong.seen.v1' };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k){ try { localStorage.removeItem(k); } catch {} }
};
const fmtDate = d => { if (!d) return ''; const [y,m,dd] = String(d).slice(0,10).split('-'); return dd && m ? `${dd}/${m}/${y}` : d; };
const today = () => new Date(Date.now() - new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);

/* ---------------- trạng thái ---------------- */
let published = null;          // sách đã đăng (data/book.js)
let book = null;               // sách đang hiển thị (đã đăng hoặc bản nháp)
let viewingDraft = false;
let pages = [];                // các trang vật lý: {html, cls, lesson, folio, running}
let lessonStart = [];          // trang bắt đầu của mỗi bài
let pos = 0;                   // trang đang mở (chỉ số vật lý)
let spread = true;             // true = hai trang, false = một trang
let busy = false;
const prefs = Object.assign({ font: 0, theme: 'paper', sound: true }, store.get(LS.prefs, {}));

/* =========================================================
   1. TRÌNH DỊCH CÚ PHÁP BÀI VIẾT  →  các khối HTML
   ========================================================= */
function tex(src, display){
  if (window.katex) {
    try { return katex.renderToString(src, { displayMode: !!display, throwOnError: false, strict: false }); } catch {}
  }
  return `<span class="math-fallback">${esc(src)}</span>`;
}
function inline(s){
  // tách công thức ra trước, định dạng chữ (đậm, nghiêng, liên kết), rồi mới đặt công thức trở lại
  const maths = [];
  const t = String(s).replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g, m => { maths.push(m); return '\u0000' + (maths.length - 1) + '\u0000'; });
  return esc(t)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\*([^*]+)\*/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => { const m = maths[+i]; return m.startsWith('$$') ? tex(m.slice(2, -2), true) : tex(m.slice(1, -1), false); });
}
const splitPipe = (s, sep='|') => { const i = s.indexOf(sep); return i < 0 ? [s.trim(), ''] : [s.slice(0,i).trim(), s.slice(i+sep.length).trim()]; };
const norm = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/[\s_]+/g,'-');

function audioSrc(url){
  let m;
  if ((m = url.match(/(?:voca\.ro|vocaroo\.com)\/(?:embed\/)?([A-Za-z0-9]+)/))) return 'https://media.vocaroo.com/mp3/' + m[1];
  if ((m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*id=)([\w-]+)/))) return 'https://drive.google.com/uc?export=download&id=' + m[1];
  return url;
}
function youtubeId(url){
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  return m ? m[1] : (/^[\w-]{11}$/.test(url) ? url : null);
}

function parse(src){
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let para = [], list = [], note = [];
  const flush = () => {
    if (para.length) { blocks.push({ html: `<p>${inline(para.join(' '))}</p>` }); para = []; }
    if (list.length) { blocks.push({ html: `<ul>${list.map(x => `<li>${inline(x)}</li>`).join('')}</ul>` }); list = []; }
    if (note.length) { blocks.push({ html: `<div class="note">${note.map(inline).join('<br>')}</div>` }); note = []; }
  };
  for (const raw of lines) {
    const line = raw.trim();
    let m;
    if (!line) { flush(); continue; }
    if (line === '---') { flush(); blocks.push({ brk: true }); continue; }
    if ((m = line.match(/^(#{1,3})\s+(.+)$/))) { flush(); const h = m[1].length + 1; blocks.push({ keep: true, html: `<h${h}>${inline(m[2])}</h${h}>` }); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { if (para.length || list.length) { const n = note; note = []; flush(); note = n; } note.push(m[1]); continue; }
    if (note.length) { const n = note; note = []; flush(); note = []; blocks.push({ html: `<div class="note">${n.map(inline).join('<br>')}</div>` }); }
    if ((m = line.match(/^\$\$([\s\S]+)\$\$$/))) { flush(); blocks.push({ html: `<div class="formula">${tex(m[1], true)}</div>` }); continue; }
    if ((m = line.match(/^[-•]\s+(.+)$/))) { if (para.length) { const l = list; list = []; flush(); list = l; } list.push(m[1]); continue; }
    if ((m = line.match(/^\[([^\]]+)\](?!\()\s*(.*)$/))) {
      const b = tagBlock(norm(m[1]), m[2]);
      if (b) { flush(); blocks.push(b); continue; }
    }
    if (list.length) flush();
    para.push(line);
  }
  flush();
  return blocks;
}

function tagBlock(tag, rest){
  const [a, b] = splitPipe(rest);
  switch (tag) {
    case 'audio': case 'am-thanh': case 'nghe': case 'mp3': {
      if (!a) return null;
      const src = audioSrc(a);
      const ext = /voca/.test(a) ? '<a href="' + esc(a) + '" target="_blank" rel="noopener">Vocaroo ↗</a>' : '';
      return { html: `<div class="audio-wrap"><div class="audio" data-src="${esc(src)}"><button class="play" data-act="audio" aria-label="Phát">▶</button><div class="bar" data-act="seek"><span></span></div><span class="time">Nghe</span>${ext}</div>${b ? `<div class="cap">🎧 ${inline(b)}</div>` : ''}</div>` };
    }
    case 'video': case 'youtube': {
      const id = youtubeId(a);
      if (!id) return { html: `<p class="linkline"><a href="${esc(a)}" target="_blank" rel="noopener">▶ ${inline(b || a)}</a></p>` };
      return { html: `<div class="video-wrap"><div class="video" data-act="video" data-yt="${id}" style="background-image:url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)"></div>${b ? `<div class="cap">${inline(b)}</div>` : ''}</div>` };
    }
    case 'hoi': case 'cau-hoi': case 'question': {
      const [q, ans] = splitPipe(rest, '||');
      return { html: `<div class="qa"><div class="q">${inline(q)}</div>${ans ? `<button data-act="qa">Xem đáp án</button><div class="a">${inline(ans)}</div>` : ''}</div>` };
    }
    case 'ghi-nho': case 'nho':
      return { html: `<div class="remember">${inline(rest)}</div>` };
    case 'hinh': case 'anh': case 'image':
      return { html: `<figure class="figure"><img src="${esc(a)}" alt="${esc(b)}" loading="lazy">${b ? `<figcaption>${inline(b)}</figcaption>` : ''}</figure>` };
    case 'link': case 'lien-ket':
      return { html: `<p class="linkline">🔗 <a href="${esc(a)}" target="_blank" rel="noopener">${inline(b || a)}</a></p>` };
    case 'tuong-tac': case 'widget': {
      const w = norm(a);
      if (w === 'duong-tron' || w === 'circle') return { html: circleWidgetHTML() };
      if (w === 'tam-giac' || w === 'triangle') return { html: triangleSVG() };
      if (w.startsWith('mat-phang') || w === 'plane') return { html: planeWidgetHTML(b) };
      if (w.startsWith('sai-so') || w === 'lam-tron') return { html: errorWidgetHTML(b) };
      if (w.startsWith('ti-cu') || w === 'barycenter') return { html: baryWidgetHTML(b) };
      if (w.startsWith('hinh-hop') || w === 'box') return { html: boxWidgetHTML(b) };
      if (w.startsWith('cong-thuc-cong') || w === 'addition') return { html: addWidgetHTML(b) };
      if (w.startsWith('tong-tich') || w === 'sum-product') return { html: sumWidgetHTML(b) };
      if (w.startsWith('ha-bac') || w === 'power-reduction') return { html: powWidgetHTML(b) };
      return null;
    }
  }
  return null;
}

/* =========================================================
   2. HÌNH TƯƠNG TÁC
   ========================================================= */
function circleWidgetHTML(){
  return `<div class="widget circle" data-widget="circle"><canvas></canvas>
  <div class="w-ctrl"><button data-w="play" aria-label="Dừng/chạy">⏸</button><input type="range" min="-360" max="1080" step="1" value="30" aria-label="Góc quay"><span class="w-deg">30°</span></div>
  <div class="w-out">&nbsp;</div></div>`;
}
function triangleSVG(){
  return `<div class="widget tri"><svg viewBox="0 0 440 200" font-family="Literata,Georgia,serif" font-size="15">
  <polygon points="40,170 340,170 340,40" fill="none" stroke="currentColor" stroke-width="2"/>
  <path d="M325 170 v-15 h15" fill="none" stroke="currentColor"/>
  <path d="M85 170 A45 45 0 0 0 81 152" fill="none" stroke="var(--accent)" stroke-width="2"/>
  <text x="92" y="162" fill="var(--accent)" font-style="italic">α</text>
  <line x1="340" y1="170" x2="340" y2="40" stroke="var(--sin)" stroke-width="4"/>
  <line x1="40" y1="170" x2="340" y2="170" stroke="var(--cos)" stroke-width="4"/>
  <text x="350" y="110" fill="var(--sin)">cạnh đối</text>
  <text x="150" y="192" fill="var(--cos)">cạnh kề</text>
  <text x="140" y="92" transform="rotate(-23 170 100)">cạnh huyền</text>
  </svg><div class="w-out"><b class="s">sin α = đối / huyền</b> &nbsp;·&nbsp; <b class="c">cos α = kề / huyền</b></div></div>`;
}

function initCircle(el){
  if (el._on) return; el._on = true;
  const cv = $('canvas', el), ctx = cv.getContext('2d');
  const btn = $('[data-w=play]', el), rng = $('input', el), degOut = $('.w-deg', el), out = $('.w-out', el);
  let deg = 30, playing = true, last = performance.now();
  btn.onclick = e => { e.stopPropagation(); playing = !playing; btn.textContent = playing ? '⏸' : '▶'; };
  rng.oninput = () => { playing = false; btn.textContent = '▶'; deg = +rng.value; };
  ['pointerdown','touchstart'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  const css = n => getComputedStyle(el).getPropertyValue(n).trim();
  function frame(now){
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (playing) { deg += dt * 45; if (deg > 1080) deg = 0; rng.value = Math.round(deg); }
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) { requestAnimationFrame(frame); return; }
    if (cv.width !== Math.round(W*dpr)) { cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
    const ink = css('--ink'), mute = css('--muted'), sinC = css('--sin'), cosC = css('--cos'), rule = css('--rule');
    const R = H * 0.38, cx = H * 0.5, cy = H * 0.5, a = deg * Math.PI / 180;
    const px = cx + R*Math.cos(a), py = cy - R*Math.sin(a);
    ctx.lineWidth = 1; ctx.strokeStyle = mute; ctx.fillStyle = mute; ctx.font = `${Math.max(10,H*0.065)}px Be Vietnam Pro, sans-serif`;
    // trục
    ctx.beginPath(); ctx.moveTo(cx - R*1.25, cy); ctx.lineTo(cx + R*1.25, cy); ctx.moveTo(cx, cy + R*1.25); ctx.lineTo(cx, cy - R*1.25); ctx.stroke();
    ctx.fillText('x', cx + R*1.2, cy - 4); ctx.fillText('y', cx + 4, cy - R*1.15);
    ctx.fillText('1', cx + R + 3, cy + 13); ctx.fillText('−1', cx - R - 16, cy + 13);
    // đường tròn
    ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.stroke();
    // cung góc
    ctx.strokeStyle = css('--accent'); ctx.lineWidth = 1.5; ctx.beginPath();
    const turns = ((a % (2*Math.PI)) + 2*Math.PI) % (2*Math.PI);
    ctx.arc(cx, cy, R*0.22, 0, -turns, true); ctx.stroke();
    // đường chiếu
    ctx.setLineDash([4,4]); ctx.strokeStyle = mute; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, cy); ctx.moveTo(px, py); ctx.lineTo(cx, py); ctx.stroke();
    // nối sang đồ thị
    const gx0 = H * 1.05, gx1 = W - 6, span = gx1 - gx0;
    ctx.strokeStyle = rule; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(gx0, py); ctx.stroke(); ctx.setLineDash([]);
    // bán kính
    ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();
    // bóng cos (xanh) và sin (đỏ)
    ctx.lineCap = 'round'; ctx.lineWidth = 5;
    ctx.strokeStyle = cosC; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, cy); ctx.stroke();
    ctx.strokeStyle = sinC; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, py); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI*2); ctx.fill();
    ctx.fillText('M', px + 7, py - 7);
    // đồ thị sin: điểm mới nhất nằm bên trái, sóng trôi sang phải
    ctx.strokeStyle = rule; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gx0, cy); ctx.lineTo(gx1, cy); ctx.stroke();
    ctx.strokeStyle = sinC; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= span; i += 2) { const t = a - (i / span) * 2 * Math.PI; const y = cy - R*Math.sin(t); i ? ctx.lineTo(gx0 + i, y) : ctx.moveTo(gx0 + i, y); }
    ctx.stroke();
    ctx.fillStyle = sinC; ctx.beginPath(); ctx.arc(gx0, py, 4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = mute; ctx.fillText('đồ thị y = sin α', gx0 + 6, H - 6);
    const d = Math.round(deg), k = Math.floor(d / 360), r = ((d % 360) + 360) % 360;
    degOut.textContent = d + '°';
    const c = Math.cos(a), s = Math.sin(a), f = v => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3).replace('-', '−');
    const tn = Math.abs(c) < 1e-3 ? 'không xác định' : f(s/c);
    out.innerHTML = `${k > 0 ? `${k} vòng + ${r}° · ` : ''}<b class="c">cos = ${f(c)}</b> · <b class="s">sin = ${f(s)}</b> · tan = ${tn}`;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
/* ---- Mặt phẳng qua 3 điểm (ℝ³): nhập toạ độ, kéo để xoay ---- */
function planeWidgetHTML(spec){
  const def = (spec && spec.split(';').length === 3) ? spec.split(';').map(x => x.trim()) : ['1,0,0', '0,2,0', '0,0,3'];
  return `<div class="widget plane" data-widget="plane"><canvas></canvas>
  <div class="w-ctrl p-in">${['A','B','C'].map((k, i) => `<label>${k}(<input value="${esc(def[i])}" aria-label="Toạ độ ${k}" inputmode="decimal">)</label>`).join('')}</div>
  <div class="w-out">&nbsp;</div></div>`;
}
const V = { sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], mul:(a,k)=>a.map(x=>x*k),
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  len:a=>Math.hypot(a[0],a[1],a[2]) };
const numFmt = x => { const r = Math.round(x * 1000) / 1000; return (Object.is(r, -0) ? 0 : r).toString().replace('-', '−'); };
function planeEquation(n, A){
  let c = [...n, -V.dot(n, A)];
  const ints = c.every(x => Math.abs(x - Math.round(x)) < 1e-9);
  if (ints) { c = c.map(Math.round); const g = c.reduce((g, x) => { x = Math.abs(x); while (x) [g, x] = [x, g % x]; return g; }, 0) || 1; c = c.map(x => x / g); }
  const first = c.slice(0, 3).find(x => Math.abs(x) > 1e-12);
  if (first < 0) c = c.map(x => -x);
  const vars = ['x','y','z',''];
  let out = '';
  c.forEach((k, i) => {
    if (Math.abs(k) < 1e-12) return;
    const a = Math.abs(k), sgn = k < 0 ? '-' : '+';
    const coef = (a === 1 && vars[i]) ? '' : numFmt(a);
    out += (out ? ` ${sgn} ` : (k < 0 ? '-' : '')) + coef + vars[i];
  });
  return { tex: (out || '0') + ' = 0', coef: c };
}
function initPlane(el){
  if (el._on) return; el._on = true;
  const cv = $('canvas', el), ctx = cv.getContext('2d'), ins = $$('input', el), out = $('.w-out', el);
  let yaw = -0.9, pitch = 0.42, drag = null, auto = true, P = null, last = performance.now();
  const read = () => {
    const pts = ins.map(i => i.value.replace(/[−–]/g, '-').split(/[,;\s]+/).filter(Boolean).map(Number));
    ins.forEach((i, k) => i.classList.toggle('bad', pts[k].length !== 3 || pts[k].some(isNaN)));
    if (pts.some(p => p.length !== 3 || p.some(isNaN))) { P = null; out.textContent = 'Nhập mỗi điểm dạng: x, y, z'; return; }
    const [A, B, C] = pts, AB = V.sub(B, A), AC = V.sub(C, A), n = V.cross(AB, AC);
    P = { A, B, C, AB, AC, n, ok: V.len(n) > 1e-9 };
    const f = v => '(' + v.map(numFmt).join('; ') + ')';
    if (!P.ok) { out.innerHTML = `AB = ${f(AB)}, AC = ${f(AC)} cùng phương → <b class="s">A, B, C thẳng hàng</b>: không xác định duy nhất một mặt phẳng.`; return; }
    const eq = planeEquation(n, A);
    out.innerHTML = `AB = ${f(AB)} · AC = ${f(AC)} · <b class="s">n = [AB, AC] = ${f(n)}</b><br>Phương trình: <b class="c">${tex(eq.tex, false)}</b>`;
  };
  ins.forEach(i => i.addEventListener('input', read)); read();
  ['pointerdown','touchstart','keydown'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  cv.style.touchAction = 'none'; cv.style.cursor = 'grab';
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; auto = false; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * 0.01; pitch = Math.max(-1.2, Math.min(1.4, drag.pitch + (e.clientY - drag.y) * 0.01)); });
  cv.addEventListener('pointerup', () => drag = null);
  const css = n => getComputedStyle(el).getPropertyValue(n).trim();
  function frame(now){
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (auto) yaw += dt * 0.35;
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) { requestAnimationFrame(frame); return; }
    if (cv.width !== Math.round(W*dpr)) { cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
    const ink = css('--ink'), mute = css('--muted'), red = css('--sin'), blue = css('--cos'), acc = css('--accent');
    let ext = 3; if (P) ext = Math.max(2, ...P.A.map(Math.abs), ...P.B.map(Math.abs), ...P.C.map(Math.abs)) * 1.15;
    const s = Math.min(W, H * 1.6) / (ext * 3.2), cx = W / 2, cy = H * 0.58;
    const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const raw = p => { const x1 = p[0]*cy_ - p[1]*sy_, y1 = p[0]*sy_ + p[1]*cy_; return [s*x1, -s*(p[2]*cp + y1*sp)]; };
    const mid = P ? V.mul(V.add(V.add(P.A, P.B), P.C), 1/6) : [0,0,0], m0 = raw(mid);
    const pr = p => { const q = raw(p); return [cx + q[0] - m0[0], H/2 + q[1] - m0[1]]; };
    const line = (a, b, col, w = 1.5, dash) => { const A = pr(a), B = pr(b); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.stroke(); ctx.setLineDash([]); };
    const arrow = (a, b, col, w = 2.2) => { line(a, b, col, w); const A = pr(a), B = pr(b), ang = Math.atan2(B[1]-A[1], B[0]-A[0]), h = 8; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(...B); ctx.lineTo(B[0]-h*Math.cos(ang-0.4), B[1]-h*Math.sin(ang-0.4)); ctx.lineTo(B[0]-h*Math.cos(ang+0.4), B[1]-h*Math.sin(ang+0.4)); ctx.fill(); };
    const label = (p, t, col, dx = 6, dy = -6) => { const q = pr(p); ctx.fillStyle = col; ctx.fillText(t, q[0] + dx, q[1] + dy); };
    ctx.font = `${Math.max(10, H*0.06)}px Be Vietnam Pro, sans-serif`;
    // trục Oxyz
    [[[ext,0,0],'x'],[[0,ext,0],'y'],[[0,0,ext],'z']].forEach(([e, t]) => { line([0,0,0], V.mul(e, -0.35), mute, 1, [3,4]); arrow([0,0,0], e, mute, 1); label(e, t, mute); });
    label([0,0,0], 'O', mute, -12, 14);
    if (P) {
      const { A, B, C, AB, AC, n } = P;
      if (P.ok) {
        const G = V.mul(V.add(V.add(A, B), C), 1/3), u = V.mul(AB, 1 / V.len(AB)), vv = V.cross(n, u), v = V.mul(vv, 1 / V.len(vv)), k = ext * 0.95;
        const corners = [[1,1],[1,-1],[-1,-1],[-1,1]].map(([a, b]) => pr(V.add(G, V.add(V.mul(u, a*k), V.mul(v, b*k)))));
        ctx.fillStyle = acc; ctx.globalAlpha = 0.13; ctx.beginPath(); corners.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.45; ctx.strokeStyle = acc; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = acc; ctx.globalAlpha = 0.18; ctx.beginPath(); [A, B, C].map(pr).forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
        const nn = V.mul(n, ext * 0.55 / V.len(n));
        arrow(G, V.add(G, nn), red, 2.6); label(V.add(G, nn), 'n', red);
      }
      arrow(A, B, blue); arrow(A, C, blue);
      [[A,'A'],[B,'B'],[C,'C']].forEach(([p, t]) => { const q = pr(p); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(q[0], q[1], 4, 0, Math.PI*2); ctx.fill(); label(p, t, ink); });
    }
    ctx.fillStyle = mute; ctx.fillText('kéo để xoay', 6, H - 6);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
/* ---- Số gần đúng, độ chính xác, làm tròn ---- */
function errorWidgetHTML(spec){
  const [a, d] = (spec && spec.includes(';')) ? spec.split(';').map(x => x.trim()) : ['1234567', '300'];
  return `<div class="widget err" data-widget="err">
  <div class="w-ctrl p-in"><label>a =&nbsp;<input class="e-a" value="${esc(a)}" inputmode="decimal" aria-label="Số gần đúng a"></label>
  <label>d =&nbsp;<input class="e-d" value="${esc(d)}" inputmode="decimal" aria-label="Độ chính xác d"></label></div>
  <div class="nline"><div class="nl-axis"></div><div class="nl-seg"></div><div class="nl-dot"></div><div class="nl-round"></div>
  <span class="nl-lab l"></span><span class="nl-lab m"></span><span class="nl-lab r"></span><span class="nl-lab q"></span></div>
  <div class="w-out">&nbsp;</div></div>`;
}
const HANG = { '-6':'phần triệu','-5':'phần trăm nghìn','-4':'phần chục nghìn','-3':'phần nghìn','-2':'phần trăm','-1':'phần mười',
  '0':'đơn vị','1':'chục','2':'trăm','3':'nghìn','4':'chục nghìn','5':'trăm nghìn','6':'triệu','7':'chục triệu','8':'trăm triệu','9':'tỉ' };
const viNum = (x, frac = 10) => Number(x).toLocaleString('vi-VN', { maximumFractionDigits: frac }).replace(/\./g, '\u202f');
const parseVi = v => { v = String(v).trim().replace(/\s/g, '').replace(/[−–]/g, '-'); if (/,/.test(v)) v = v.replace(/\./g, '').replace(',', '.'); return v === '' ? NaN : Number(v); };
function roundByPrecision(a, d){
  let k = Math.floor(Math.log10(d)) + 1;
  while (Math.pow(10, k - 1) > d) k--;
  while (Math.pow(10, k) <= d) k++;
  const u = Math.pow(10, k), r = Math.round(Math.abs(a) / u) * u * Math.sign(a);
  return { k, u, r: k < 0 ? Number(r.toFixed(-k)) : r };
}
function initErr(el){
  if (el._on) return; el._on = true;
  const ia = $('.e-a', el), id = $('.e-d', el), out = $('.w-out', el);
  const seg = $('.nl-seg', el), dot = $('.nl-dot', el), rd = $('.nl-round', el), labs = $$('.nl-lab', el);
  ['pointerdown','touchstart','keydown'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  function upd(){
    const a = parseVi(ia.value), d = parseVi(id.value);
    ia.classList.toggle('bad', !isFinite(a)); id.classList.toggle('bad', !(d > 0));
    if (!isFinite(a) || !(d > 0)) { out.textContent = 'Nhập a là một số, d là số dương (dùng dấu phẩy cho phần thập phân).'; return; }
    const { k, u, r } = roundByPrecision(a, d);
    const lo = a - 2.6 * d, hi = a + 2.6 * d, X = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
    seg.style.left = X(a - d) + '%'; seg.style.width = (X(a + d) - X(a - d)) + '%'; dot.style.left = X(a) + '%';
    const inView = r >= lo && r <= hi; rd.style.display = inView ? '' : 'none'; rd.style.left = X(r) + '%';
    const fd = Math.max(0, -Math.floor(Math.log10(d)) + 2);
    [[labs[0], a - d], [labs[1], a], [labs[2], a + d]].forEach(([l, v]) => { l.textContent = viNum(v, fd); l.style.left = X(v) + '%'; });
    labs[3].textContent = inView ? 'làm tròn: ' + viNum(r, Math.max(0, -k)) : ''; labs[3].style.left = X(r) + '%';
    const rel = a !== 0 ? d / Math.abs(a) * 100 : Infinity;
    out.innerHTML = `Số đúng nằm trong đoạn <b class="c">[${viNum(a - d, fd)}; ${viNum(a + d, fd)}]</b> · sai số tương đối ${isFinite(rel) ? '≤ <b class="c">' + viNum(rel, rel < 0.01 ? 6 : 3) + '%</b>' : 'không xác định (a = 0)'}<br>`
      + `${HANG[k] ? `Hàng thấp nhất có 1 đơn vị (${viNum(u, Math.max(0, -k))}) lớn hơn d là <b>hàng ${HANG[k]}</b>` : `Làm tròn đến bội của ${viNum(u, Math.max(0, -k))}`} → số quy tròn: <b class="s">${viNum(r, Math.max(0, -k))}</b>`;
  }
  [ia, id].forEach(i => i.addEventListener('input', upd)); upd();
}
/* ---- Tâm tỉ cự của tứ diện ABCD với hệ số α, β, γ, δ ---- */
const BARY_PTS = [[4,0,0],[0,4,0],[0,0,4],[0,0,0]], BARY_N = ['A','B','C','D'], BARY_G = ['α','β','γ','δ'];
function baryWidgetHTML(spec){
  let w = (spec || '').replace(/[−–]/g, '-').split(/[;,\s]+/).filter(Boolean).map(Number);
  if (w.length !== 4 || w.some(isNaN)) w = [1, 1, 1, 0];
  return `<div class="widget bary" data-widget="bary"><canvas></canvas>
  <div class="b-in">${BARY_N.map((n, i) => `<label><span>${BARY_G[i]}</span><input type="range" min="-3" max="3" step="0.5" value="${w[i]}" aria-label="Hệ số tại ${n}"><b>${w[i]}</b></label>`).join('')}</div>
  <div class="w-out">&nbsp;</div></div>`;
}
function initBary(el){
  if (el._on) return; el._on = true;
  const cv = $('canvas', el), ctx = cv.getContext('2d'), rs = $$('input', el), bs = $$('.b-in b', el), out = $('.w-out', el);
  let yaw = -0.75, pitch = 0.38, drag = null, auto = true, last = performance.now(), W8 = rs.map(r => +r.value), I = null;
  const f = x => numFmt(x).replace('.', ',');
  const upd = () => {
    W8 = rs.map(r => +r.value); bs.forEach((b, i) => b.textContent = f(W8[i]));
    const S = W8.reduce((a, b) => a + b, 0);
    const terms = W8.map((w, i) => w ? `${w === 1 ? '' : w === -1 ? '-' : String(w).replace('.', '{,}')}\\overrightarrow{I${BARY_N[i]}}` : '').filter(Boolean);
    const eq = tex((terms.join(' + ').replace(/\+ -/g, '- ') || '0') + ' = \\vec 0', false);
    if (Math.abs(S) < 1e-9) { I = null; out.innerHTML = `Tổng hệ số = 0 → <b class="s">không tồn tại tâm tỉ cự</b> (không có điểm I nào thoả ${eq}).`; return; }
    I = [0, 1, 2].map(k => W8.reduce((a, w, i) => a + w * BARY_PTS[i][k], 0) / S);
    out.innerHTML = `Tổng hệ số = <b>${f(S)}</b> · vectơ: ${eq}<br>Tâm tỉ cự <b class="s">I = (${I.map(f).join('; ')})</b>`;
  };
  rs.forEach(r => r.addEventListener('input', upd)); upd();
  ['pointerdown','touchstart','keydown'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  cv.style.touchAction = 'none'; cv.style.cursor = 'grab';
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; auto = false; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * 0.01; pitch = Math.max(-1.2, Math.min(1.4, drag.pitch + (e.clientY - drag.y) * 0.01)); });
  cv.addEventListener('pointerup', () => drag = null);
  const css = n => getComputedStyle(el).getPropertyValue(n).trim();
  function frame(now){
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (auto) yaw += dt * 0.3;
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) { requestAnimationFrame(frame); return; }
    if (cv.width !== Math.round(W*dpr)) { cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
    const ink = css('--ink'), mute = css('--muted'), red = css('--sin'), blue = css('--cos'), acc = css('--accent');
    const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const raw = p => { const x1 = p[0]*cy_ - p[1]*sy_, y1 = p[0]*sy_ + p[1]*cy_; return [x1, -(p[2]*cp + y1*sp)]; };
    const AX = 5.5, pts = [...BARY_PTS, [AX,0,0], [0,AX,0], [0,0,AX], ...(I ? [I] : [])].map(raw);
    const x0 = Math.min(...pts.map(q => q[0])), x1 = Math.max(...pts.map(q => q[0])), y0 = Math.min(...pts.map(q => q[1])), y1 = Math.max(...pts.map(q => q[1]));
    const s = Math.min((W - 40) / (x1 - x0 || 1), (H - 34) / (y1 - y0 || 1));
    const pr = p => { const q = raw(p); return [W/2 + (q[0] - (x0 + x1)/2) * s, H/2 + (q[1] - (y0 + y1)/2) * s]; };
    const line = (a, b, col, w = 1.3, dash) => { const A = pr(a), B = pr(b); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.stroke(); ctx.setLineDash([]); };
    ctx.font = `${Math.max(10, H*0.062)}px Be Vietnam Pro, sans-serif`;
    // trục
    [[[5.5,0,0],'x'],[[0,5.5,0],'y'],[[0,0,5.5],'z']].forEach(([e, t]) => { line([0,0,0], e, mute, 0.8, [2,4]); const q = pr(e); ctx.fillStyle = mute; ctx.fillText(t, q[0] + 4, q[1]); });
    // tứ diện
    const P = BARY_PTS;
    ctx.fillStyle = acc; ctx.globalAlpha = 0.08; ctx.beginPath(); [P[0],P[1],P[2]].map(pr).forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.fill(); ctx.globalAlpha = 1;
    [[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]].forEach(([i, j]) => line(P[i], P[j], ink, 1.2));
    // đoạn nối I với các đỉnh có hệ số khác 0
    if (I) W8.forEach((w, i) => { if (w) line(I, P[i], w > 0 ? blue : red, 1.6, w > 0 ? [] : [5,4]); });
    // các đỉnh: to nhỏ theo |hệ số|, đỏ nếu âm
    P.forEach((p, i) => {
      const q = pr(p), w = W8[i], r = 3 + Math.abs(w) * 2.4;
      ctx.fillStyle = w < 0 ? red : (w > 0 ? blue : mute); ctx.globalAlpha = w ? 0.9 : 0.5;
      ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI*2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = ink; ctx.fillText(BARY_N[i], q[0] + r + 3, q[1] - r);
    });
    if (I) { const q = pr(I); ctx.strokeStyle = acc; ctx.fillStyle = css('--paper'); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q[0], q[1], 6.5, 0, Math.PI*2); ctx.fill(); ctx.stroke(); ctx.fillStyle = acc; ctx.fillText('I', q[0] + 9, q[1] + 14); }
    ctx.fillStyle = mute; ctx.fillText('kéo để xoay', 6, H - 6);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
/* ---- Hình hộp ABCD.A'B'C'D' đặt vào hệ trục Oxyz ---- */
function boxWidgetHTML(spec){
  let v = (spec || '').replace(/,/g, '.').split(/[;\s]+/).filter(Boolean).map(Number);
  if (v.length !== 3 || v.some(x => !(x > 0))) v = [1, 1, 1];
  return `<div class="widget boxw" data-widget="box"><canvas></canvas>
  <div class="b-in b3">${['a','b','c'].map((n, i) => `<label><span>${n}</span><input type="range" min="0.5" max="4" step="0.5" value="${v[i]}" aria-label="Kích thước ${n}"><b>${v[i]}</b></label>`).join('')}</div>
  <div class="w-out">&nbsp;</div></div>`;
}
function initBox(el){
  if (el._on) return; el._on = true;
  const cv = $('canvas', el), ctx = cv.getContext('2d'), rs = $$('input', el), bs = $$('.b-in b', el), out = $('.w-out', el);
  let yaw = -0.85, pitch = 0.4, drag = null, auto = true, last = performance.now(), D = [1,1,1];
  const f = x => numFmt(x).replace('.', ',');
  const upd = () => {
    D = rs.map(r => +r.value); bs.forEach((b, i) => b.textContent = f(D[i]));
    const [a, b, c] = D, inv = 1 / Math.sqrt(1/(a*a) + 1/(b*b) + 1/(c*c));
    const perp = Math.abs(a - b) < 1e-9 && Math.abs(b - c) < 1e-9;
    out.innerHTML = `A(0;0;0) · B(${f(a)};0;0) · D(0;${f(b)};0) · A'(0;0;${f(c)}) · <b>C'(${f(a)};${f(b)};${f(c)})</b><br>`
      + `(A'BD): ${tex(`\\frac{x}{${String(a).replace('.', '{,}')}} + \\frac{y}{${String(b).replace('.', '{,}')}} + \\frac{z}{${String(c).replace('.', '{,}')}} = 1`, false)} · <b class="c">d(A, (A'BD)) ≈ ${f(inv)}</b>`
      + ` · ${perp ? `<b class="s">AC' ⊥ (A'BD)</b> (hình lập phương: d = a√3/3)` : `AC' không vuông góc với (A'BD)`}`;
  };
  rs.forEach(r => r.addEventListener('input', upd)); upd();
  ['pointerdown','touchstart','keydown'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  cv.style.touchAction = 'none'; cv.style.cursor = 'grab';
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; auto = false; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * 0.01; pitch = Math.max(-1.2, Math.min(1.4, drag.pitch + (e.clientY - drag.y) * 0.01)); });
  cv.addEventListener('pointerup', () => drag = null);
  const css = n => getComputedStyle(el).getPropertyValue(n).trim();
  function frame(now){
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (auto) yaw += dt * 0.3;
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) { requestAnimationFrame(frame); return; }
    if (cv.width !== Math.round(W*dpr)) { cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
    const ink = css('--ink'), mute = css('--muted'), red = css('--sin'), blue = css('--cos'), acc = css('--accent');
    const [a, b, c] = D;
    const P = { A:[0,0,0], B:[a,0,0], C:[a,b,0], D:[0,b,0], "A'":[0,0,c], "B'":[a,0,c], "C'":[a,b,c], "D'":[0,b,c] };
    const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const raw = p => { const x1 = p[0]*cy_ - p[1]*sy_, y1 = p[0]*sy_ + p[1]*cy_; return [x1, -(p[2]*cp + y1*sp)]; };
    const AX = [a*1.45, b*1.45, c*1.45], pts = [...Object.values(P), [AX[0],0,0], [0,AX[1],0], [0,0,AX[2]]].map(raw);
    const x0 = Math.min(...pts.map(q => q[0])), x1 = Math.max(...pts.map(q => q[0])), y0 = Math.min(...pts.map(q => q[1])), y1 = Math.max(...pts.map(q => q[1]));
    const s = Math.min((W - 60) / (x1 - x0 || 1), (H - 34) / (y1 - y0 || 1));
    const pr = p => { const q = raw(p); return [W/2 + (q[0] - (x0 + x1)/2) * s, H/2 + (q[1] - (y0 + y1)/2) * s]; };
    const line = (p, q, col, w = 1.3, dash) => { const A = pr(p), B = pr(q); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.stroke(); ctx.setLineDash([]); };
    ctx.font = `${Math.max(10, H*0.058)}px Be Vietnam Pro, sans-serif`;
    [[[AX[0],0,0],'x'],[[0,AX[1],0],'y'],[[0,0,AX[2]],'z']].forEach(([e, t]) => { line([0,0,0], e, mute, 0.9); const q = pr(e); ctx.fillStyle = mute; ctx.fillText(t, q[0] + 4, q[1]); });
    // mặt phẳng (A'BD)
    ctx.fillStyle = acc; ctx.globalAlpha = 0.16; ctx.beginPath(); [P["A'"], P.B, P.D].map(pr).forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    [["A'",'B'],['B','D'],['D',"A'"]].forEach(([p, q]) => line(P[p], P[q], acc, 1.2));
    // cạnh hình hộp
    [['A','B'],['B','C'],['C','D'],['D','A'],["A'","B'"],["B'","C'"],["C'","D'"],["D'","A'"],['A',"A'"],['B',"B'"],['C',"C'"],['D',"D'"]].forEach(([p, q]) => line(P[p], P[q], ink, 1.3));
    // đường chéo AC' và đoạn vuông góc AH
    line(P.A, P["C'"], red, 2.2);
    const n = [1/a, 1/b, 1/c], k = 1 / V.dot(n, n), Hh = V.mul(n, k);
    line(P.A, Hh, blue, 2.2, [5,4]);
    const qh = pr(Hh); ctx.fillStyle = blue; ctx.beginPath(); ctx.arc(qh[0], qh[1], 3.5, 0, Math.PI*2); ctx.fill(); ctx.fillText('H', qh[0] + 6, qh[1] + 12);
    Object.entries(P).forEach(([t, p]) => { const q = pr(p); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(q[0], q[1], 2.6, 0, Math.PI*2); ctx.fill(); ctx.fillText(t, q[0] + 5, q[1] - 5); });
    ctx.fillStyle = mute; ctx.fillText('kéo để xoay', 6, H - 6);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
/* ---- Công thức cộng: hai góc a, b trên đường tròn đơn vị ---- */
function addWidgetHTML(spec){
  let v = (spec || '').split(/[;\s]+/).filter(Boolean).map(Number);
  if (v.length !== 2 || v.some(isNaN)) v = [45, 30];
  return `<div class="widget addw" data-widget="add"><canvas></canvas>
  <div class="b-in">${['a','b'].map((n, i) => `<label><span>${n}</span><input type="range" min="-180" max="360" step="5" value="${v[i]}" aria-label="Góc ${n}"><b>${v[i]}°</b></label>`).join('')}</div>
  <div class="w-out">&nbsp;</div></div>`;
}
function initAdd(el){
  if (el._on) return; el._on = true;
  const cv = $('canvas', el), ctx = cv.getContext('2d'), rs = $$('input', el), bs = $$('.b-in b', el), out = $('.w-out', el);
  let A = 45, B = 30, dirty = true;
  const r3 = x => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3).replace('.', ',').replace('-', '−');
  const rad = d => d * Math.PI / 180;
  const rp = x => { const t = r3(x); return t.startsWith('−') ? `(${t})` : t; };
  const upd = () => {
    [A, B] = rs.map(r => +r.value); bs[0].textContent = A + '°'; bs[1].textContent = B + '°'; dirty = true;
    const sa = Math.sin(rad(A)), ca = Math.cos(rad(A)), sb = Math.sin(rad(B)), cb = Math.cos(rad(B));
    const ok = '<b class="ok">✓</b>';
    out.innerHTML =
      `cos(${A + B}°) = <b class="c">${r3(Math.cos(rad(A + B)))}</b> = cos a·cos b − sin a·sin b = ${rp(ca)}·${rp(cb)} − ${rp(sa)}·${rp(sb)} ${ok}<br>` +
      `sin(${A + B}°) = <b class="s">${r3(Math.sin(rad(A + B)))}</b> = sin a·cos b + cos a·sin b = ${rp(sa)}·${rp(cb)} + ${rp(ca)}·${rp(sb)} ${ok}<br>` +
      `Còn sin a + sin b = <b>${r3(sa + sb)}</b> ${Math.abs(sa + sb - Math.sin(rad(A + B))) < 5e-4 ? '(trùng hợp bằng nhau!)' : '<b class="s">≠ sin(a + b)</b>'}`;
  };
  rs.forEach(r => r.addEventListener('input', upd)); upd();
  ['pointerdown','touchstart','keydown'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  const css = n => getComputedStyle(el).getPropertyValue(n).trim();
  function arc(cx, cy, r, d0, d1, col, w){ ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(cx, cy, r, -rad(d0), -rad(d1), d1 > d0); ctx.stroke(); }
  function frame(){
    if (!cv.isConnected) return;
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (W && (dirty || cv.width !== Math.round(W*dpr))) {
      dirty = false;
      if (cv.width !== Math.round(W*dpr)) { cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
      ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
      const ink = css('--ink'), mute = css('--muted'), red = css('--sin'), blue = css('--cos'), acc = css('--accent'), rule = css('--rule');
      const R = H * 0.4, cx = H * 0.5, cy = H * 0.5, S = A + B;
      ctx.font = `${Math.max(10, H*0.06)}px Be Vietnam Pro, sans-serif`;
      ctx.strokeStyle = mute; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - R*1.2, cy); ctx.lineTo(cx + R*1.2, cy); ctx.moveTo(cx, cy + R*1.2); ctx.lineTo(cx, cy - R*1.2); ctx.stroke();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.stroke();
      // cung a (xanh) rồi nối tiếp cung b (cam): góc a + b
      arc(cx, cy, R*0.28, 0, A, blue, 2.5); arc(cx, cy, R*0.4, A, S, acc, 2.5);
      const pt = d => [cx + R*Math.cos(rad(d)), cy - R*Math.sin(rad(d))];
      const ray = (d, col, w, dash) => { const q = pt(d); ctx.setLineDash(dash || []); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...q); ctx.stroke(); ctx.setLineDash([]); return q; };
      const qa = ray(A, blue, 1.6, [4,3]);
      const qs = ray(S, ink, 2);
      // bóng của điểm a + b: cos trên trục hoành, sin trên trục tung
      ctx.setLineDash([3,3]); ctx.strokeStyle = mute; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(...qs); ctx.lineTo(qs[0], cy); ctx.moveTo(...qs); ctx.lineTo(cx, qs[1]); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineCap = 'round'; ctx.lineWidth = 5;
      ctx.strokeStyle = blue; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(qs[0], cy); ctx.stroke();
      ctx.strokeStyle = red; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, qs[1]); ctx.stroke(); ctx.lineCap = 'butt';
      ctx.fillStyle = blue; ctx.beginPath(); ctx.arc(qa[0], qa[1], 3.5, 0, Math.PI*2); ctx.fill(); ctx.fillText('a', qa[0] + 6, qa[1] - 4);
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(qs[0], qs[1], 5, 0, Math.PI*2); ctx.fill(); ctx.fillText('a + b', qs[0] + 7, qs[1] - 7);
      // cột so sánh: sin(a+b) đúng và sin a + sin b (sai)
      const x0 = H * 1.15, x1 = W - 12, mid = (x0 + x1) / 2, half = (x1 - x0) / 2, sc = half / 2;
      const bar = (y, v, col, label) => {
        ctx.fillStyle = mute; ctx.fillText(label, x0, y - 6);
        ctx.fillStyle = rule; ctx.fillRect(x0, y, x1 - x0, 12);
        ctx.fillStyle = col; const w = v * sc; ctx.fillRect(w >= 0 ? mid : mid + w, y, Math.abs(w), 12);
        ctx.fillStyle = mute; ctx.fillRect(mid - 1, y - 3, 2, 18); ctx.fillText('0', mid - 3, y + 26);
        ctx.fillStyle = ink; ctx.fillText(r3(v), x1 - ctx.measureText(r3(v)).width, y + 26);
      };
      bar(H*0.3, Math.sin(rad(S)), red, 'sin(a + b): đúng');
      bar(H*0.68, Math.sin(rad(A)) + Math.sin(rad(B)), mute, 'sin a + sin b: KHÔNG phải');
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
/* ---- Tổng thành tích: cộng hai vectơ đơn vị ra hình thoi ---- */
function sumWidgetHTML(spec){
  let v = (spec || '').split(/[;\s]+/).filter(Boolean).map(Number);
  if (v.length !== 2 || v.some(isNaN)) v = [70, 20];
  return `<div class="widget sumw" data-widget="sum"><canvas></canvas>
  <div class="b-in">${['a','b'].map((n, i) => `<label><span>${n}</span><input type="range" min="-180" max="360" step="5" value="${v[i]}" aria-label="Góc ${n}"><b>${v[i]}°</b></label>`).join('')}</div>
  <div class="w-out">&nbsp;</div></div>`;
}
function initSum(el){
  if (el._on) return; el._on = true;
  const cv = $('canvas', el), ctx = cv.getContext('2d'), rs = $$('input', el), bs = $$('.b-in b', el), out = $('.w-out', el);
  let A = 70, B = 20, dirty = true;
  const r3 = x => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3).replace('.', ',').replace('-', '−');
  const rad = d => d * Math.PI / 180, deg = x => numFmt(x).replace('.', ',');
  const upd = () => {
    [A, B] = rs.map(r => +r.value); bs[0].textContent = A + '°'; bs[1].textContent = B + '°'; dirty = true;
    const m = (A + B) / 2, h = (A - B) / 2, ok = '<b class="ok">✓</b>';
    out.innerHTML =
      `sin a + sin b = <b class="s">${r3(Math.sin(rad(A)) + Math.sin(rad(B)))}</b> = 2·sin(${deg(m)}°)·cos(${deg(h)}°) ${ok}<br>` +
      `cos a + cos b = <b class="c">${r3(Math.cos(rad(A)) + Math.cos(rad(B)))}</b> = 2·cos(${deg(m)}°)·cos(${deg(h)}°) ${ok}<br>` +
      `sin a + cos a = ${r3(Math.sin(rad(A)) + Math.cos(rad(A)))} = √2·sin(${A + 45}°) ${ok} · luôn trong [−1,414; 1,414]`;
  };
  rs.forEach(r => r.addEventListener('input', upd)); upd();
  ['pointerdown','touchstart','keydown'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  const css = n => getComputedStyle(el).getPropertyValue(n).trim();
  function frame(){
    if (!cv.isConnected) return;
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (W && (dirty || cv.width !== Math.round(W*dpr))) {
      dirty = false;
      if (cv.width !== Math.round(W*dpr)) { cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
      ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
      const ink = css('--ink'), mute = css('--muted'), red = css('--sin'), blue = css('--cos'), acc = css('--accent');
      const R = H * 0.22, cx = W / 2, cy = H / 2;
      const P = d => [Math.cos(rad(d)), Math.sin(rad(d))], sc = p => [cx + R*p[0], cy - R*p[1]];
      const a = P(A), b = P(B), S = [a[0] + b[0], a[1] + b[1]];
      ctx.font = `${Math.max(10, H*0.06)}px Be Vietnam Pro, sans-serif`;
      ctx.strokeStyle = mute; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - R*2.3, cy); ctx.lineTo(cx + R*2.3, cy); ctx.moveTo(cx, cy + R*2.2); ctx.lineTo(cx, cy - R*2.2); ctx.stroke();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.stroke();
      // tia phân giác (a+b)/2
      const m = P((A + B) / 2); ctx.setLineDash([2,4]); ctx.strokeStyle = acc; ctx.beginPath(); ctx.moveTo(cx - R*2.1*m[0], cy + R*2.1*m[1]); ctx.lineTo(cx + R*2.1*m[0], cy - R*2.1*m[1]); ctx.stroke(); ctx.setLineDash([]);
      // hình thoi O, a, S, b
      const qa = sc(a), qb = sc(b), qs = sc(S);
      ctx.fillStyle = acc; ctx.globalAlpha = 0.12; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...qa); ctx.lineTo(...qs); ctx.lineTo(...qb); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = mute; ctx.setLineDash([4,3]); ctx.beginPath(); ctx.moveTo(...qa); ctx.lineTo(...qs); ctx.lineTo(...qb); ctx.stroke(); ctx.setLineDash([]);
      const arrow = (q, col, w) => { ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...q); ctx.stroke();
        const ang = Math.atan2(q[1] - cy, q[0] - cx), hh = 8; if (Math.hypot(q[0]-cx, q[1]-cy) > 10) { ctx.beginPath(); ctx.moveTo(...q); ctx.lineTo(q[0]-hh*Math.cos(ang-0.4), q[1]-hh*Math.sin(ang-0.4)); ctx.lineTo(q[0]-hh*Math.cos(ang+0.4), q[1]-hh*Math.sin(ang+0.4)); ctx.fill(); } };
      arrow(qa, ink, 1.6); arrow(qb, ink, 1.6); arrow(qs, acc, 2.6);
      // bóng của vectơ tổng: cos a + cos b (ngang), sin a + sin b (dọc)
      ctx.setLineDash([3,3]); ctx.strokeStyle = mute; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(...qs); ctx.lineTo(qs[0], cy); ctx.moveTo(...qs); ctx.lineTo(cx, qs[1]); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineCap = 'round'; ctx.lineWidth = 5;
      ctx.strokeStyle = blue; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(qs[0], cy); ctx.stroke();
      ctx.strokeStyle = red; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, qs[1]); ctx.stroke(); ctx.lineCap = 'butt';
      ctx.fillStyle = ink; ctx.fillText('a', qa[0] + 5, qa[1] - 5); ctx.fillText('b', qb[0] + 5, qb[1] - 5);
      ctx.fillStyle = acc; ctx.fillText('tổng', qs[0] + 6, qs[1] - 6);
      ctx.fillStyle = mute; ctx.fillText('độ dài = 2|cos((a−b)/2)|', 6, H - 6);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
/* ---- Hạ bậc: góc nội tiếp + đồ thị cos²x, sin²x ---- */
function powWidgetHTML(spec){
  const x0 = Number((spec || '').trim()) || 30;
  return `<div class="widget poww" data-widget="pow"><canvas></canvas>
  <div class="w-ctrl"><button data-w="play" aria-label="Dừng/chạy">▶</button><input type="range" min="0" max="360" step="1" value="${x0}" aria-label="Góc x"><span class="w-deg">${x0}°</span></div>
  <div class="w-out">&nbsp;</div></div>`;
}
function initPow(el){
  if (el._on) return; el._on = true;
  const cv = $('canvas', el), ctx = cv.getContext('2d'), btn = $('[data-w=play]', el), rng = $('input', el), dOut = $('.w-deg', el), out = $('.w-out', el);
  let X = +rng.value, playing = false, last = performance.now(), shown = null;
  btn.onclick = e => { e.stopPropagation(); playing = !playing; btn.textContent = playing ? '⏸' : '▶'; };
  rng.oninput = () => { playing = false; btn.textContent = '▶'; X = +rng.value; };
  ['pointerdown','touchstart','keydown'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  const css = n => getComputedStyle(el).getPropertyValue(n).trim();
  const rad = d => d * Math.PI / 180, r3 = v => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3).replace('.', ',').replace('-', '−');
  function frame(now){
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (playing) { X = (X + dt * 30) % 360; rng.value = Math.round(X); }
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    const key = Math.round(X * 10) + ':' + W + ':' + document.body.className;
    if (W && key !== shown) {
      shown = key;
      if (cv.width !== Math.round(W*dpr)) { cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
      ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
      const ink = css('--ink'), mute = css('--muted'), red = css('--sin'), blue = css('--cos'), acc = css('--accent'), rule = css('--rule');
      ctx.font = `${Math.max(10, H*0.058)}px Be Vietnam Pro, sans-serif`;
      // --- trái: đường tròn, A(-1;0), M ở góc 2x, góc nội tiếp tại A bằng x
      const R = H * 0.36, cx = H * 0.52, cy = H * 0.5, t = rad(2 * X);
      const P = (u, v) => [cx + R*u, cy - R*v], A = P(-1, 0), M = P(Math.cos(t), Math.sin(t)), F = P(Math.cos(t), 0), O = P(0, 0);
      ctx.strokeStyle = mute; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - R*1.15, cy); ctx.lineTo(cx + R*1.15, cy); ctx.stroke();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.stroke();
      // góc ở tâm 2x (cam), góc nội tiếp x tại A (xanh)
      ctx.strokeStyle = acc; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R*0.22, 0, -((t % (2*Math.PI)) + 2*Math.PI) % (2*Math.PI), true); ctx.stroke();
      const ang = Math.atan2(-(M[1] - A[1]), M[0] - A[0]);
      ctx.strokeStyle = blue; ctx.beginPath(); ctx.arc(A[0], A[1], R*0.3, 0, -ang, ang > 0); ctx.stroke();
      ctx.strokeStyle = mute; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(...O); ctx.lineTo(...M); ctx.stroke();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...M); ctx.stroke();
      ctx.setLineDash([3,3]); ctx.strokeStyle = mute; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(...M); ctx.lineTo(...F); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineCap = 'round'; ctx.strokeStyle = blue; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...F); ctx.stroke(); ctx.lineCap = 'butt';
      [[A,'A'],[M,'M'],[O,'O']].forEach(([q, n]) => { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(q[0], q[1], 3.2, 0, Math.PI*2); ctx.fill(); ctx.fillText(n, q[0] + (n === 'A' ? -14 : 5), q[1] - 6); });
      ctx.fillStyle = blue; ctx.fillText('x', A[0] + R*0.34, A[1] - 4); ctx.fillStyle = acc; ctx.fillText('2x', cx + R*0.25, cy - R*0.1);
      // --- phải: đồ thị trên [0°; 360°]
      const gx0 = H * 1.1, gx1 = W - 8, gy0 = H * 0.86, gy1 = H * 0.14, gX = d => gx0 + (gx1 - gx0) * d / 360, gY = v => gy0 + (gy1 - gy0) * v;
      ctx.strokeStyle = mute; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gx0, gy0); ctx.lineTo(gx1, gy0); ctx.moveTo(gx0, gy0); ctx.lineTo(gx0, gy1 - 6); ctx.stroke();
      ctx.setLineDash([5,4]); ctx.strokeStyle = acc; ctx.beginPath(); ctx.moveTo(gx0, gY(0.5)); ctx.lineTo(gx1, gY(0.5)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = mute; ctx.fillText('1', gx0 - 10, gY(1) + 4); ctx.fillText('½', gx0 - 10, gY(0.5) + 4); ctx.fillText('360°', gx1 - 28, gy0 + 13);
      const curve = (f, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (let d = 0; d <= 360; d += 3) { const q = [gX(d), gY(f(rad(d)))]; d ? ctx.lineTo(...q) : ctx.moveTo(...q); } ctx.stroke(); };
      curve(x => Math.cos(x) ** 2, blue, 2.2); curve(x => Math.sin(x) ** 2, red, 2.2);
      ctx.strokeStyle = mute; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gX(X), gy0); ctx.lineTo(gX(X), gy1); ctx.stroke();
      const c2 = Math.cos(rad(X)) ** 2, s2 = Math.sin(rad(X)) ** 2;
      [[c2, blue], [s2, red]].forEach(([v, col]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(gX(X), gY(v), 4, 0, Math.PI*2); ctx.fill(); });
      ctx.fillStyle = acc; ctx.fillText('trung bình ½', gx1 - 76, gY(0.5) - 5);
      dOut.textContent = Math.round(X) + '°';
      out.innerHTML = `AF = 1 + cos 2x = <b class="c">${r3(1 + Math.cos(rad(2*X)))}</b> = 2cos²x ✓ · `
        + `<b class="c">cos²x = ${r3(c2)}</b> = (1 + cos 2x)/2 · <b class="s">sin²x = ${r3(s2)}</b> = (1 − cos 2x)/2 · tổng = 1`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
function hydrate(root){ $$('[data-widget=pow]', root).forEach(initPow); $$('[data-widget=sum]', root).forEach(initSum); $$('[data-widget=add]', root).forEach(initAdd); $$('[data-widget=box]', root).forEach(initBox); $$('[data-widget=bary]', root).forEach(initBary);  $$('[data-widget=circle]', root).forEach(initCircle); $$('[data-widget=plane]', root).forEach(initPlane); $$('[data-widget=err]', root).forEach(initErr); syncAudioUI(); }

/* =========================================================
   3. ÂM THANH  /  VIDEO  /  CÂU HỎI (bắt sự kiện chung)
   ========================================================= */
const player = new Audio(); player.preload = 'none';
let playingSrc = null;
const tfmt = t => isFinite(t) ? `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}` : '0:00';
function syncAudioUI(){
  $$('.audio').forEach(el => {
    const on = el.dataset.src === playingSrc;
    $('.play', el).textContent = on && !player.paused ? '❚❚' : '▶';
    $('.bar span', el).style.width = on && player.duration ? (player.currentTime / player.duration * 100) + '%' : '0%';
    const t = $('.time', el);
    if (on) t.textContent = `${tfmt(player.currentTime)} / ${tfmt(player.duration)}`;
  });
}
['timeupdate','play','pause','ended','loadedmetadata'].forEach(e => player.addEventListener(e, syncAudioUI));
player.addEventListener('error', () => { if (playingSrc) toast('Không phát được âm thanh này. Hãy mở bằng liên kết gốc.'); });

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const act = t.dataset.act;
  if (act === 'audio') {
    const src = t.closest('.audio').dataset.src;
    if (playingSrc !== src) { player.src = src; playingSrc = src; player.play().catch(()=>{}); }
    else player.paused ? player.play().catch(()=>{}) : player.pause();
    syncAudioUI();
  } else if (act === 'seek') {
    const src = t.closest('.audio').dataset.src;
    if (playingSrc === src && player.duration) { const r = t.getBoundingClientRect(); player.currentTime = (e.clientX - r.left) / r.width * player.duration; }
  } else if (act === 'video') {
    if (t.classList.contains('playing')) return;
    t.classList.add('playing');
    t.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${t.dataset.yt}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="YouTube"></iframe>`;
  } else if (act === 'qa') {
    t.closest('.qa').classList.add('open');
  } else if (act === 'goto') {
    e.preventDefault(); closeDrawer(); goTo(+t.dataset.page);
  }
});

/* =========================================================
   4. DÀN TRANG  (chia nội dung thành các trang như sách in)
   ========================================================= */
const coverArt = `<svg viewBox="0 0 200 200" fill="none" stroke="#f6e9d2"><circle cx="100" cy="100" r="70" stroke-width="2"/>
<line x1="15" y1="100" x2="185" y2="100" stroke-opacity=".5"/><line x1="100" y1="185" x2="100" y2="15" stroke-opacity=".5"/>
<line x1="100" y1="100" x2="160.6" y2="65" stroke-width="2"/><line x1="100" y1="100" x2="160.6" y2="100" stroke="#8fc1ff" stroke-width="6" stroke-linecap="round"/>
<line x1="100" y1="100" x2="100" y2="65" stroke="#ff9b8a" stroke-width="6" stroke-linecap="round"/>
<line x1="160.6" y1="65" x2="160.6" y2="100" stroke-dasharray="4 4"/><line x1="160.6" y1="65" x2="100" y2="65" stroke-dasharray="4 4"/>
<circle cx="160.6" cy="65" r="5" fill="#f6e9d2"/></svg>`;

function lessonHead(L, i){
  return { html: `<div class="lesson-head"><div class="kicker">Bài ${i+1}${L.date ? ' · ' + fmtDate(L.date) : ''}${L.isNew ? '<span class="badge">Mới</span>' : ''}</div><h1>${inline(L.title || 'Bài chưa đặt tên')}</h1></div>` };
}

function flow(blocks){
  const inner = $('#measureInner'), out = [];
  let cur = [];
  const fits = () => inner.scrollHeight <= inner.clientHeight + 1;
  const push = () => { if (cur.length) out.push(cur.map(b => b.html).join('')); cur = []; inner.innerHTML = ''; };
  for (const b of blocks) {
    if (b.brk) { push(); continue; }
    inner.insertAdjacentHTML('beforeend', b.html);
    if (fits() || !cur.length) { cur.push(b); continue; }
    inner.lastElementChild.remove();
    const carry = (cur.length > 1 && cur[cur.length-1].keep) ? [cur.pop()] : [];
    push();
    cur = [...carry, b];
    inner.innerHTML = cur.map(x => x.html).join('');
  }
  push();
  return out.length ? out : [''];
}

function paginate(){
  const intro = book.intro ? [{ html: `<p class="intro">${inline(book.intro)}</p>` }] : [];
  // các bài
  const lessonPages = (book.lessons || []).map((L, i) => flow([lessonHead(L, i), ...parse(L.content)]));
  // mục lục (2 lần: đếm số trang, rồi điền số trang)
  const tocBlocks = nums => [{ html: `<h2 class="toc-title">Mục lục</h2>` }, ...intro,
    ...(book.lessons || []).map((L, i) => ({ html: `<a class="toc-row" href="#" data-act="goto" data-page="${nums ? nums[i] : 0}"><span class="n">Bài ${i+1}</span><span class="t">${inline(L.title || '')}${L.isNew ? '<span class="badge">Mới</span>' : ''}</span><span class="p">${nums ? nums[i] : '000'}</span></a>` }))];
  const tocCount = flow(tocBlocks(null)).length;
  lessonStart = []; let p = 1 + tocCount;
  lessonPages.forEach(arr => { lessonStart.push(p); p += arr.length; });
  const toc = flow(tocBlocks(lessonStart));

  pages = [{ cls: 'cover', html: `<div><div class="series">Sách toán sống · thời AI</div><h1>${esc(book.title)}</h1><div class="sub">${esc(book.subtitle || '')}</div></div>${coverArt}<div class="by"><span>${esc(book.author || '')}</span><span>${(book.lessons||[]).length} bài · cập nhật ${fmtDate(book.updated)}</span></div>` }];
  toc.forEach(h => pages.push({ html: h, running: book.title }));
  lessonPages.forEach((arr, i) => arr.forEach((h, k) => pages.push({ html: h, lesson: i, running: k ? (book.lessons[i].title || '') : '' })));
  if (spread && pages.length % 2 === 0) pages.push({ cls: 'blank', html: '' });
  pages.push({ cls: 'backcover', html: `<h2>Sách vẫn đang được viết tiếp…</h2><p style="text-align:center">Đây là một cuốn sách sống: thầy sẽ thêm bài mới, câu hỏi mới, bài giảng âm thanh và video.<br>Hãy quay lại thường xuyên nhé!</p><p style="text-align:center;opacity:.75">Cập nhật lần cuối: ${fmtDate(book.updated)}</p>` });
  pages.forEach((pg, i) => pg.folio = (pg.cls === 'cover' || pg.cls === 'backcover' || pg.cls === 'blank') ? '' : i);
}

function pageHTML(i){
  const pg = pages[i];
  if (!pg) return '';
  return `<div class="page ${pg.cls || ''}">${pg.running ? `<div class="running">${inline(pg.running)}</div>` : ''}<div class="page-inner">${pg.html}</div>${pg.folio !== '' ? `<div class="folio">${pg.folio}</div>` : ''}</div>`;
}

/* =========================================================
   5. KÍCH THƯỚC + LẬT TRANG
   ========================================================= */
function layoutSize(){
  const st = $('#stage'), W = st.clientWidth - (innerWidth > 600 ? 120 : 16), H = st.clientHeight - 24;
  spread = innerWidth >= 900 && W / H > 1.05;
  let pw, ph;
  if (spread) { ph = H; pw = ph * 0.72; if (pw * 2 > W) { pw = W / 2; ph = pw / 0.72; } }
  else { pw = Math.min(W, 600); ph = Math.min(H, pw / 0.62); if (ph < H && pw / ph > 0.78) pw = ph * 0.78; }
  const fs = Math.max(14, Math.min(19, pw / 29)) * (1 + prefs.font * 0.08);
  const r = document.documentElement.style;
  r.setProperty('--pw', Math.floor(pw) + 'px'); r.setProperty('--ph', Math.floor(ph) + 'px'); r.setProperty('--fs', fs.toFixed(2) + 'px');
  $('#book').classList.toggle('single', !spread);
}

// trang hiển thị cho vị trí p
function view(p){
  if (!spread) return { L: -1, R: p };
  const L = p % 2 ? p : p - 1;           // trang lẻ ở bên trái, bìa (0) ở bên phải
  return { L, R: L + 1 };
}
function fill(el, i){ el.innerHTML = (i >= 0 && i < pages.length) ? pageHTML(i) : ''; hydrate(el); }
function show(){
  const { L, R } = view(pos);
  fill($('#slotL'), spread ? L : -1); fill($('#slotR'), R);
  const bk = $('#book');
  bk.classList.toggle('closed-front', spread && L < 0);
  bk.classList.toggle('closed-back', spread && R >= pages.length);
  updateChrome();
}
function updateChrome(){
  const { L, R } = view(pos);
  const last = pages.length - 1;
  $('#btnPrev').disabled = pos <= 0;
  $('#btnNext').disabled = spread ? R >= last : pos >= last;
  const shown = [L, R].filter(i => i >= 0 && i <= last && pages[i].folio !== '').map(i => pages[i].folio);
  $('#pageNo').textContent = shown.length ? `Trang ${shown.join('–')} / ${last - 1}` : (pos === 0 ? 'Bìa sách' : 'Bìa sau');
  const sc = $('#scrub'); sc.max = last; sc.value = pos;
  const li = currentLesson();
  $$('#drawerList a').forEach(a => a.classList.toggle('cur', +a.dataset.lesson === li));
  if (!isAuthorHash()) history.replaceState(null, '', pos ? '#trang-' + pos : location.pathname + location.search);
}
function currentLesson(){ let k = -1; lessonStart.forEach((s, i) => { if (pos >= s) k = i; }); return k; }

function step(dir){
  if (busy) return;
  const { L, R } = view(pos), last = pages.length - 1;
  if (dir > 0 && (spread ? R >= last : pos >= last)) return;
  if (dir < 0 && pos <= 0) return;
  const target = spread ? (dir > 0 ? R + 1 : Math.max(0, L - 1)) : pos + dir;
  animate(dir, target);
}

function animate(dir, target){
  busy = true; flipSound();
  const leaf = $('#leaf'), front = $('#leafFront'), back = $('#leafBack');
  const cur = view(pos), nxt = view(target);
  leaf.className = 'leaf ' + (dir > 0 ? 'fwd' : 'back');
  let from, to;
  if (spread) {
    if (dir > 0) { fill(front, cur.R); fill(back, nxt.L); fill($('#slotR'), nxt.R); from = 0; to = -180; }
    else         { fill(front, cur.L); fill(back, nxt.R); fill($('#slotL'), nxt.L); from = 0; to = 180; }
    const bk = $('#book');
    bk.classList.toggle('closed-front', nxt.L < 0);
    bk.classList.toggle('closed-back', nxt.R >= pages.length);
  } else {
    if (dir > 0) { fill(front, pos); back.innerHTML = '<div class="page"></div>'; fill($('#slotR'), target); from = 0; to = -180; }
    else         { fill(front, target); back.innerHTML = '<div class="page"></div>'; from = -180; to = 0; }
  }
  leaf.hidden = false;
  const dur = 750, ease = 'cubic-bezier(.45,.05,.25,1)';
  const anim = leaf.animate([
    { transform: `rotateY(${from}deg)` },
    { transform: `rotateY(${(from + to) / 2}deg) translateZ(30px)`, offset: .5 },
    { transform: `rotateY(${to}deg)` }], { duration: dur, easing: ease });
  // bóng đổ (dùng opacity của pseudo-element qua biến)
  const sh = (t) => { front.style.setProperty('--shade', t); back.style.setProperty('--shade', t); };
  const t0 = performance.now();
  (function shade(now){ const k = Math.min(1, (now - t0) / dur); sh(Math.sin(k * Math.PI).toFixed(3)); if (k < 1 && !leaf.hidden) requestAnimationFrame(shade); })(t0);
  anim.onfinish = () => { pos = target; show(); leaf.hidden = true; front.innerHTML = back.innerHTML = ''; busy = false; };
}

function goTo(p, instant){
  p = Math.max(0, Math.min(pages.length - 1, p));
  const a = view(pos), b = view(p);
  if (a.L === b.L && a.R === b.R) { pos = p; updateChrome(); return; }
  if (!instant && Math.abs(p - pos) <= (spread ? 2 : 1)) return animate(p > pos ? 1 : -1, p);
  if (instant) { pos = p; show(); return; }
  // nhảy xa: lật nhanh một lần
  animate(p > pos ? 1 : -1, p);
}

/* tiếng lật trang (tạo bằng WebAudio, không cần file) */
let actx;
function flipSound(){
  if (!prefs.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const len = actx.sampleRate * 0.35, buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random()*2-1) * Math.pow(Math.sin(Math.PI * t), 2) * (0.5 + 0.5*Math.sin(t*40)) * 0.35; }
    const src = actx.createBufferSource(), f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.7;
    src.buffer = buf; src.connect(f).connect(actx.destination); src.start();
  } catch {}
}

/* =========================================================
   6. GIAO DIỆN ĐỘC GIẢ
   ========================================================= */
function buildDrawer(){
  $('#brandTitle').textContent = book.title || 'Sách sống';
  $('#brandSub').textContent = book.subtitle || '';
  document.title = (book.title || 'Sách sống') + ' — Sách toán sống';
  $('#drawerList').innerHTML = `<a href="#" data-act="goto" data-page="0" data-lesson="-1">Bìa sách<small>Mục lục ở trang 1</small></a>` +
    (book.lessons || []).map((L, i) => `<a href="#" data-act="goto" data-page="${lessonStart[i]}" data-lesson="${i}">Bài ${i+1}. ${inline(L.title || '')}${L.isNew ? '<span class="badge">Mới</span>' : ''}<small>${fmtDate(L.date)} · trang ${lessonStart[i]}</small></a>`).join('');
}
function openDrawer(){ $('#drawer').classList.add('open'); $('#scrim').classList.add('on'); }
function closeDrawer(){ $('#drawer').classList.remove('open'); $('#scrim').classList.remove('on'); }
function toast(msg, ms = 4500, onClick){
  const t = $('#toast'); t.innerHTML = msg; t.hidden = false; t.onclick = () => { t.hidden = true; onClick && onClick(); };
  clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, ms);
}
function applyPrefs(){
  const th = prefs.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'paper') : prefs.theme;
  document.body.className = 'theme-' + th;
  $$('[data-theme]').forEach(b => b.classList.toggle('on', b.dataset.theme === prefs.theme));
  $('#btnSound').textContent = prefs.sound ? 'Bật' : 'Tắt';
  $('#btnSound').classList.toggle('on', prefs.sound);
  store.set(LS.prefs, prefs);
}

function relayout(keep = true){
  const li = currentLesson(), off = li >= 0 ? pos - lessonStart[li] : pos;
  layoutSize(); paginate(); buildDrawer();
  if (keep && li >= 0) { const end = li + 1 < lessonStart.length ? lessonStart[li+1] - 1 : pages.length - 2; pos = Math.min(lessonStart[li] + off, end); }
  else pos = Math.min(pos, pages.length - 1);
  show();
}

function wireReader(){
  $('#btnPrev').onclick = () => step(-1);
  $('#btnNext').onclick = () => step(1);
  $('#btnToc').onclick = openDrawer; $('#btnTocClose').onclick = closeDrawer; $('#scrim').onclick = closeDrawer;
  $('#btnAa').onclick = e => { e.stopPropagation(); $('#menuAa').hidden = !$('#menuAa').hidden; };
  document.addEventListener('click', e => { if (!e.target.closest('.menu-wrap')) $('#menuAa').hidden = true; });
  $$('[data-font]').forEach(b => b.onclick = () => { prefs.font = Math.max(-2, Math.min(4, prefs.font + +b.dataset.font)); applyPrefs(); relayout(); });
  $$('[data-theme]').forEach(b => b.onclick = () => { prefs.theme = b.dataset.theme; applyPrefs(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyPrefs);
  $('#btnSound').onclick = () => { prefs.sound = !prefs.sound; applyPrefs(); };
  $('#scrub').oninput = e => { if (!busy) goTo(+e.target.value, true); };
  document.addEventListener('keydown', e => {
    if (!$('#desk').hidden || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (['ArrowRight','PageDown',' '].includes(e.key)) { e.preventDefault(); step(1); }
    if (['ArrowLeft','PageUp'].includes(e.key)) { e.preventDefault(); step(-1); }
    if (e.key === 'Home') goTo(0, true);
    if (e.key === 'End') goTo(pages.length - 1, true);
  });
  // vuốt / kéo để lật
  let sx = null, sy = 0, st = 0;
  const stage = $('#stage');
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button,a,input,iframe,.audio,.video,.widget,.qa')) return;
    sx = e.clientX; sy = e.clientY; st = Date.now();
  });
  stage.addEventListener('pointerup', e => {
    if (sx == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) && Date.now() - st < 900) step(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 6 && Math.abs(dy) < 6 && !window.getSelection().toString()) {
      // chạm vào mép trang để lật
      const r = $('#book').getBoundingClientRect(), x = e.clientX - r.left;
      if (x > r.width * 0.86) step(1); else if (x < r.width * 0.14) step(-1);
    }
  });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => relayout(), 200); });
}

/* =========================================================
   7. BÀN VIẾT CỦA TÁC GIẢ  (#tac-gia)
   ========================================================= */
let draft = null, sel = 0;
const isAuthorHash = () => location.hash === '#tac-gia';

function loadDraft(){ draft = store.get(LS.draft, null) || clone(published); draft.lessons = draft.lessons || []; }
let saveT;
function saveDraft(){
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    store.set(LS.draft, draft);
    $('#savedAt').textContent = 'Đã lưu nháp lúc ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }, 300);
}
function deskList(){
  $('#lessonList').innerHTML = draft.lessons.map((L, i) =>
    `<li data-i="${i}" class="${i === sel ? 'sel' : ''}">${i+1}. ${esc(L.title || '(chưa đặt tên)')}${L.isNew ? ' <span class="badge">Mới</span>' : ''}<small>${fmtDate(L.date)}</small></li>`).join('')
    || '<li style="color:#7b6f60">Chưa có bài nào.</li>';
}
function deskSelect(i){
  sel = Math.max(0, Math.min(draft.lessons.length - 1, i));
  const L = draft.lessons[sel];
  const dis = !L;
  ['#lsTitle','#lsDate','#lsNew','#lsBody','#lsUp','#lsDown','#lsDel'].forEach(s => $(s).disabled = dis);
  $('#lsTitle').value = L?.title || ''; $('#lsDate').value = L?.date || ''; $('#lsNew').checked = !!L?.isNew; $('#lsBody').value = L?.content || '';
  deskList(); deskPreview();
}
function deskPreview(){
  const L = draft.lessons[sel];
  if (!L) { $('#previewInner').innerHTML = '<p>Chưa có bài. Bấm “+ Bài mới”.</p>'; return; }
  const html = [lessonHead(L, sel), ...parse(L.content)].map(b => b.brk ? '<div class="pbreak">— sang trang mới —</div>' : b.html).join('');
  $('#previewInner').innerHTML = html; hydrate($('#previewInner'));
}
function openDesk(){
  loadDraft();
  $('#desk').hidden = false;
  $('#bkTitle').value = draft.title || ''; $('#bkSub').value = draft.subtitle || ''; $('#bkAuthor').value = draft.author || ''; $('#bkIntro').value = draft.intro || '';
  $('#dkReader').href = location.pathname + location.search;
  deskSelect(sel);
}
function closeDesk(){ $('#desk').hidden = true; }

function bookJS(data){
  return `/* Sách Toán Sống — dữ liệu sách. File này do "Bàn viết của tác giả" tạo ra.\n   Cập nhật: ${new Date().toLocaleString('vi-VN')} */\nwindow.BOOK_DATA = ${JSON.stringify(data, null, 2)};\n`;
}
function b64utf8(s){
  const bytes = new TextEncoder().encode(s); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function ghPublish(cfg, text){
  const api = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${cfg.path.split('/').map(encodeURIComponent).join('/')}`;
  const headers = { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json' };
  let sha;
  const r = await fetch(api + '?ref=' + encodeURIComponent(cfg.branch), { headers, cache: 'no-store' });
  if (r.ok) sha = (await r.json()).sha;
  else if (r.status !== 404) throw new Error(r.status === 401 ? 'Mã truy cập không hợp lệ.' : 'GitHub trả lỗi ' + r.status);
  const body = { message: 'Cập nhật sách ' + new Date().toLocaleString('vi-VN'), content: b64utf8(text), branch: cfg.branch };
  if (sha) body.sha = sha;
  const p = await fetch(api, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!p.ok) { const j = await p.json().catch(() => ({})); throw new Error(j.message || ('GitHub trả lỗi ' + p.status)); }
}

function wireDesk(){
  const bind = (id, key) => $(id).addEventListener('input', e => { draft[key] = e.target.value; saveDraft(); });
  bind('#bkTitle', 'title'); bind('#bkSub', 'subtitle'); bind('#bkAuthor', 'author'); bind('#bkIntro', 'intro');
  const cur = () => draft.lessons[sel];
  $('#lsTitle').addEventListener('input', e => { cur().title = e.target.value; saveDraft(); deskList(); deskPreview(); });
  $('#lsDate').addEventListener('input', e => { cur().date = e.target.value; saveDraft(); deskList(); deskPreview(); });
  $('#lsNew').addEventListener('change', e => { cur().isNew = e.target.checked; saveDraft(); deskList(); deskPreview(); });
  let pt; $('#lsBody').addEventListener('input', e => { cur().content = e.target.value; saveDraft(); clearTimeout(pt); pt = setTimeout(deskPreview, 250); });
  $('#lessonList').addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) deskSelect(+li.dataset.i); });
  $('#lsAdd').onclick = () => {
    draft.lessons.push({ id: 'bai-' + Date.now().toString(36), title: 'Bài mới', date: today(), isNew: true,
      content: '## Mục 1\n\nViết nội dung ở đây. Công thức: $\\sin^2\\alpha + \\cos^2\\alpha = 1$.\n\n[hỏi] Câu hỏi cho học sinh? || Đáp án\n' });
    saveDraft(); deskSelect(draft.lessons.length - 1); $('#lsTitle').select();
  };
  $('#lsDel').onclick = () => { if (cur() && confirm(`Xoá bài “${cur().title}”?`)) { draft.lessons.splice(sel, 1); saveDraft(); deskSelect(sel); } };
  const move = d => { const j = sel + d; if (j < 0 || j >= draft.lessons.length) return; const a = draft.lessons; [a[sel], a[j]] = [a[j], a[sel]]; saveDraft(); deskSelect(j); };
  $('#lsUp').onclick = () => move(-1); $('#lsDown').onclick = () => move(1);
  $('#toolbar').addEventListener('click', e => {
    const b = e.target.closest('[data-ins]'); if (!b || !cur()) return;
    const ta = $('#lsBody'), txt = b.dataset.ins.replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
    const s = ta.selectionStart, pre = ta.value.slice(0, s), needNL = /\n$/.test(txt) && pre && !pre.endsWith('\n') ? '\n' : '';
    ta.setRangeText(needNL + txt, s, ta.selectionEnd, 'end'); ta.focus(); ta.dispatchEvent(new Event('input'));
  });
  $('#btnHelp').onclick = () => $('#helpBox').hidden = !$('#helpBox').hidden;
  $('#dkView').onclick = () => { viewingDraft = true; book = clone(draft); book.updated = today(); $('#draftFlag').hidden = false; closeDesk(); history.replaceState(null, '', location.pathname + location.search); relayout(false); };
  $('#dkExport').onclick = () => {
    draft.updated = today(); saveDraft();
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bookJS(draft)], { type: 'text/javascript' })); a.download = 'book.js'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Đã xuất <b>book.js</b>. Tải file này lên thư mục <b>data/</b> của kho GitHub (ghi đè file cũ).', 7000);
  };
  $('#dkImport').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const txt = await f.text(), json = txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1), d = JSON.parse(json);
      if (!Array.isArray(d.lessons)) throw 0;
      draft = d; saveDraft(); openDesk(); toast('Đã nhập dữ liệu sách.');
    } catch { alert('File không đúng định dạng (cần book.js hoặc book.json do bàn viết tạo ra).'); }
    e.target.value = '';
  };
  $('#dkReset').onclick = () => { if (confirm('Bỏ bản nháp và quay về bản đã đăng?')) { store.del(LS.draft); sel = 0; openDesk(); } };
  // đăng lên GitHub
  const dlg = $('#ghDialog'), form = $('#ghForm');
  $('#dkPublish').onclick = () => {
    const cfg = store.get(LS.gh, {});
    const guess = location.hostname.endsWith('.github.io') ? { owner: location.hostname.split('.')[0], repo: location.pathname.split('/').filter(Boolean)[0] || location.hostname } : {};
    for (const k of ['owner','repo','branch','path','token']) if (cfg[k] || guess[k]) form.elements[k].value = cfg[k] || guess[k];
    form.elements.remember.checked = !!cfg.token;
    $('#ghStatus').textContent = ''; dlg.showModal();
  };
  form.addEventListener('submit', async e => {
    if (e.submitter?.value !== 'go') return;
    e.preventDefault();
    const f = form.elements, cfg = { owner: f.owner.value.trim(), repo: f.repo.value.trim(), branch: f.branch.value.trim() || 'main', path: f.path.value.trim() || 'data/book.js', token: f.token.value.trim() };
    store.set(LS.gh, f.remember.checked ? cfg : { ...cfg, token: '' });
    $('#ghStatus').textContent = 'Đang đăng…'; $('#ghGo').disabled = true;
    try {
      draft.updated = today();
      await ghPublish(cfg, bookJS(draft));
      published = clone(draft); store.set(LS.draft, draft);
      $('#ghStatus').innerHTML = '✅ Đã đăng! Độc giả sẽ thấy bài mới sau 1–2 phút.';
      setTimeout(() => dlg.close(), 1800);
    } catch (err) { $('#ghStatus').textContent = '❌ ' + err.message; }
    $('#ghGo').disabled = false;
  });
}

/* =========================================================
   8. KHỞI ĐỘNG
   ========================================================= */
function route(){
  if (isAuthorHash()) { openDesk(); return; }
  if (!$('#desk').hidden) closeDesk();
  const m = location.hash.match(/^#trang-(\d+)$/), b = location.hash.match(/^#bai-(.+)$/);
  if (m) goTo(+m[1], true);
  else if (b) { const i = (book.lessons || []).findIndex(L => L.id === decodeURIComponent(b[1])); if (i >= 0) goTo(lessonStart[i], true); }
}

function loadData(){
  return new Promise(res => {
    if (window.BOOK_DATA) return res(window.BOOK_DATA);
    const s = document.createElement('script');
    s.src = 'data/book.js?v=' + Date.now();            // luôn lấy bản mới nhất, tránh bộ nhớ đệm
    s.onload = () => res(window.BOOK_DATA || null);
    s.onerror = () => res(null);
    document.head.appendChild(s);
  });
}

async function start(){
  applyPrefs();
  published = (await loadData()) || { title: 'Toán Học Sống', subtitle: 'Sách toán sống', author: '', lessons: [] };
  published.lessons = published.lessons || [];
  book = published;
  try {
    // tải trước font công thức và font chữ để đo trang cho đúng
    await Promise.all(['KaTeX_Main','KaTeX_Math','KaTeX_Size1','KaTeX_Size2','KaTeX_AMS','Literata'].flatMap(f => [document.fonts.load(`16px ${f}`), document.fonts.load(`italic 16px ${f}`), document.fonts.load(`bold 16px ${f}`)]).map(p => p.catch(() => {})));
    await document.fonts?.ready;
  } catch {}
  wireReader(); wireDesk();
  layoutSize(); paginate(); buildDrawer();
  $('#loading').remove();
  const firstHash = location.hash;
  pos = 0; show();
  if (firstHash && location.hash !== firstHash) history.replaceState(null, '', firstHash);
  route();
  addEventListener('hashchange', route);
  // thông báo bài mới cho độc giả quay lại
  const seen = store.get(LS.seen, null);
  const fresh = book.lessons.filter(L => L.isNew);
  if (!isAuthorHash() && book.updated && seen !== book.updated && fresh.length) {
    const L = fresh[fresh.length - 1], i = book.lessons.indexOf(L);
    setTimeout(() => toast(`✨ Có bài mới: <b>${esc(L.title)}</b> — chạm để đọc`, 7000, () => goTo(lessonStart[i], true)), 900);
  }
  store.set(LS.seen, book.updated || '');
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
