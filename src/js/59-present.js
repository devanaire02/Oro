/* ================= Money date: the month, one page at a time, for the two of you =================
   It has an evening look of its own (deep forest, with the àdìrẹ field drawn in 59-money-date-art.js), a strip of kente
   across the top that is woven as you go, the few things that matter up front, and every chart and figure opens into
   what's behind it without leaving the date. A month ends with its seal; the year shows its twelve. */
const MD = { i: 0, mk: null, slides: [], dir: 1, lens: '', pick: null, pressed: null };   // pick: the month being read in Our year; pressed: the month whose seal was pressed just now
/* A Yoruba proverb for the first page: it is with the hands gathered together that we beat the chest. */
const MD_PROVERB = ['Àgbájọ ọwọ́ la fi ń sọ̀yà.', 'We are strongest with our hands together.'];
function startMoneyDate(mk) {
  const lm = addMonths(thisMonth(), -1);
  MD.mk = mk || (state.transactions.some(t => t.date.startsWith(lm)) ? lm : thisMonth());
  MD.year = null;
  mdOpen(() => buildSlides(MD.mk));
}
/* Our year: the same walk through a whole year (so far, when it is this year). */
function startYearDate(year) {
  const now = new Date();
  MD.year = +year || (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());   // in January, the year just ended
  MD.mk = null;
  mdOpen(() => buildYearSlides(MD.year));
}
function mdOpen(build) {
  MD.i = 0; MD.dir = 1; MD.pick = null; MD.pressed = null;
  if (!$('#present')) { MD.lens = UI.lens; UI.lens = ''; }   // a Money date is about the whole household
  MD.slides = build();
  let el = $('#present');
  if (!el) { el = document.createElement('div'); el.id = 'present'; el.className = 'present'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Money date'); el.innerHTML = `${mdField()}<div class="md-strip"><i class="md-woven"></i><div class="present-prog" role="group" aria-label="Pages"></div></div>`; document.body.appendChild(el); }
  document.body.classList.add('presenting');
  paintSlide();
}
/* Swipe left or right between pages on a phone or iPad (a finger on a chart reads the chart instead) */
document.addEventListener('touchstart', e => {
  const el = e.target.closest?.('#present .slide'); if (!el || e.touches.length !== 1 || e.target.closest('textarea, input, select, button, .chart-host')) { MD.swipe = null; return; }
  MD.swipe = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
}, { passive: true });
document.addEventListener('touchend', e => {
  const s = MD.swipe; MD.swipe = null; if (!s || !$('#present') || $('#modal')) return;
  const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - s.t < 700) { if (dx > 0) mdAction('prev'); else if (MD.i < MD.slides.length - 1) mdAction('next'); }
}, { passive: true });
function endMoneyDate() {
  if (!$('#present')) return;
  $('#present').remove(); document.body.classList.remove('presenting');
  if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {});
  UI.lens = MD.lens || '';
  render();
}
function paintSlide() {
  const el = $('#present'); if (!el) return;
  for (const k in ChartSpecs) delete ChartSpecs[k];
  const n = MD.slides.length, s = MD.slides[MD.i], last = MD.i === n - 1;
  el.dataset.kind = s.kind || '';
  // the cloth and the strip stay put from page to page, so they carry on moving; only the page itself is new
  el.querySelectorAll('.present-top, .slide, .present-nav').forEach(x => x.remove());
  $('.md-woven', el).style.width = `${(MD.i + 1) / n * 100}%`;
  $('.present-prog', el).innerHTML = MD.slides.map((x, k) => `<button type="button" class="${k === MD.i ? 'on' : k < MD.i ? 'done' : ''}" data-md="go:${k}" title="${esc(x.title)}" aria-label="Page ${k + 1}: ${esc(x.title)}"${k === MD.i ? ' aria-current="step"' : ''}></button>`).join('');
  el.insertAdjacentHTML('beforeend', `
    <header class="present-top"><span class="brand" title="Ọrọ̀ is Yoruba for wealth">${BRAND_MARK}</span><span class="present-title"><i>${MD.year ? 'Our year' : 'Money date'} · </i>${MD.year || monthLabel(MD.mk)}</span>
      ${document.fullscreenEnabled && !isTouch() ? '<button class="icon-btn present-full" data-md="full" aria-label="Full screen" title="Full screen"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>' : ''}
      <button class="linklike present-leave" data-md="close">Leave<span> ${MD.year ? 'Our year' : 'Money date'}</span></button></header>
    <section class="slide ${MD.dir < 0 ? 'back' : MD.dir > 0 ? 'fwd' : 'still'}" aria-live="polite"><div class="slide-in">${s.html()}</div></section>
    <footer class="present-nav"><button class="btn ghost" data-md="prev" ${MD.i ? '' : 'disabled'}>Back</button><span class="muted">${MD.i + 1} of ${n}<i> · ${esc(s.title)}</i></span><button class="btn primary" data-md="next">${last ? 'Finish' : 'Next'}</button></footer>`);
  if (MD.dir) CHART.page = null;   // a new page's charts draw themselves in
  drawCharts(el);
}
/* Something changed underneath (a transaction filed from a page of the date): work the pages out again, in place. */
function mdRefresh() {
  const el = $('#present'); if (!el || el.querySelector('textarea:focus')) return;
  MD.slides = MD.year ? buildYearSlides(MD.year) : buildSlides(MD.mk); MD.i = Math.min(MD.i, MD.slides.length - 1); MD.dir = 0;
  const y = el.querySelector('.slide')?.scrollTop || 0;
  paintSlide();
  if (y) el.querySelector('.slide').scrollTop = y;
}
/* ---------- pieces the month and the year share ---------- */
const mdSm = n => money(n, { cents: false });
const mdAdults = () => people().filter(m => roleOf(m.id) === 'adult').map(m => m.name);
/* The first page: the day, the name of the month or year, the proverb, and one button to begin */
function mdCover({ title, about, start, foot }) {
  const day = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), names = mdAdults(), who = names.length === 2 ? `${names[0]} and ${names[1]}` : names.length === 1 ? names[0] : '';
  return `<div class="md-cover">
      <p class="md-when">${day}.${people().length > 1 ? ' Everyone at the table.' : ''}</p>
      <h1 class="md-month">${title}</h1>
      <p class="md-proverb"><span lang="yo">${MD_PROVERB[0]}</span> ${MD_PROVERB[1]}</p>
      <p class="slide-lede">${who ? `${esc(who)}: ` : ''}${about}</p>
      <div class="actions"><button class="btn primary md-start" data-md="next">${start}</button></div>${foot}</div>`;
}
/* One bar in parts, each named underneath: [{ w, color, label }] */
const mdSplit = parts => `<div class="md-split"><div class="md-split-bar" aria-hidden="true">${parts.map(p => `<i style="flex:${Math.max(p.w, 0.5)} 1 0;background:${p.color}"></i>`).join('')}</div><ul>${parts.map(p => `<li><i style="background:${p.color}"></i>${p.label}</li>`).join('')}</ul></div>`;
/* Of every dollar that came in: how many cents went out and how many were kept */
function mdDollar(K) {
  if (!isFinite(K.rate)) return '';
  const kept = Math.round(K.rate * 100), all = K.savedThroughPay > 0 ? 'Of every dollar, counting what was saved through pay' : 'Of every dollar that came in';
  const parts = kept >= 0 ? [{ w: 100 - kept, color: 'var(--md-out)', label: `<b class="num">${100 - kept}¢</b> went out` }, { w: kept, color: 'var(--md-kept)', label: `<b class="num">${kept}¢</b> kept` }]
    : [{ w: 100, color: 'var(--md-out)', label: 'The whole dollar went out' }, { w: -kept, color: 'var(--neg)', label: `and <b class="num">${money(-kept / 100)}</b> more` }];
  return `<div class="md-dollar"><p>${all}</p>${mdSplit(parts)}</div>`;
}
const mdFig = (label, value, tone, drill = '', cls = '') => (drill ? `<button class="md-fig ${tone}" data-drill="${drill}">` : `<div class="md-fig still ${tone}">`) + `<span>${label}</span><strong class="num ${cls}">${value}</strong>` + (drill ? '</button>' : '</div>');
function buildSlides(mk) {
  const prev = addMonths(mk, -1), cur = mk === thisMonth(), sm = mdSm;
  const txs = txInMonth(mk), f = flowSummary(txs);
  const K = keptWithPayroll(mk, { lens: false }), pay = K.savedThroughPay > 0;   // what was saved through pay counts as kept
  const avg = [1, 2, 3].map(i => flowSummary(txInMonth(addMonths(mk, -i))));
  const avgSpend = sum(avg.map(x => x.spending)) / 3;
  const endNW = cur ? totals().netWorth : snapshotNW(mk), startNW = snapshotNW(prev);
  const nwChange = endNW != null && startNW != null ? endNW - startNW : null;
  const M = MONTHS[+mk.slice(5) - 1], P = MONTHS[+prev.slice(5) - 1];
  const groups = spendByGroup(txs), items = donutItems(groups, 6), spendTotal = sum(groups.map(g => g.value));
  const exp = state.categories.filter(c => c.kind === 'expense' && c.period !== 'year' && c.budget > 0).map(c => ({ c, v: budgetView(c, mk) }));
  // under or over counts what a rollover category carried, as Budget, Overview and Check-in do
  const wins = exp.filter(x => x.v.available > 0.005).sort((a, b) => b.v.available - a.v.available).slice(0, 4);
  const misses = exp.filter(x => x.v.available < -0.005).sort((a, b) => a.v.available - b.v.available).slice(0, 4);
  const notes = insights(mk, { limit: 4 });
  const slides = [], year = mk.slice(0, 4);
  slides.push({ title: 'Welcome', kind: 'cover', html: () => mdCover({ title: mdAdults().length > 1 ? `${M}, together` : M, start: 'Start our Money date',
    about: `${monthLabel(mk)} in ${slides.length} short pages. Tap any chart or figure to see what’s behind it.`,
    foot: yearMonths(+year).length >= 3 ? `<button class="linklike md-year-link" data-md="year:${year}">Or look back over the whole year: Our ${year}</button>` : '' }) });
  const lastMk = Object.keys(state.reviews).filter(k => k < mk && (state.reviews[k]?.notes || '').trim()).sort().pop();
  slides.push({ title: 'The big picture', kind: 'big', html: () => `<div class="${lastMk ? 'slide-split top md-big' : 'md-big'}"><div>
      <h1 class="slide-h">${K.kept >= 0 ? `We kept <span class="num pos">${sm(K.kept)}</span> ${cur ? 'so far this month' : 'this month'}.` : `We spent <span class="num neg">${sm(-K.kept)}</span> more than came in.`}</h1>
      ${nwChange != null ? `<p class="slide-lede">Our net worth ${nwChange >= 0 ? 'grew' : 'fell'} by ${sm(Math.abs(nwChange))}.</p>` : ''}
      <div class="md-trio${pay ? ' four' : ''}">${mdFig('Came in', sm(f.income), 'in', `in|${mk}`)}${mdFig('Went out', sm(f.spending), 'out', `out|${mk}`)}${pay ? mdFig('Saved through pay', sm(K.savedThroughPay), 'pay') : ''}${mdFig('Kept', sm(K.kept), 'kept', `kept|${mk}`, signClass(K.kept))}</div>
      ${mdDollar(K)}</div>${lastMk ? mdDecided(lastMk) : ''}</div>` });
  slides.push({ title: 'What matters', kind: 'matters', html: () => `<h2 class="slide-h2">What matters ${cur ? 'now' : `from ${M}`}</h2>${briefPanel(mk, { head: false, big: true, inert: true, max: 3 })}` });
  if (endNW != null) {
    const series = netWorthSeries().filter(p => p.x <= mk).slice(-13);
    const bk = BUCKETS.map(b => { const s = cur ? null : state.snapshots[mk] || {}; const v = s ? sum(Object.entries(s).filter(([id]) => ACCOUNT_TYPES[acctById(id)?.type]?.bucket === b.id && acctInEstate(acctById(id))).map(([, x]) => x)) : (b.id === 'debt' ? -totals().debt : totals()[b.id]); return { b, v }; });
    const moves = startNW != null ? netWorthMoves(mk).slice(0, 3) : [];
    slides.push({ title: 'Net worth', kind: 'nw', html: () => `<div class="slide-split">
      <div><p class="eyebrow-plain">What we own, minus what we owe</p><p class="slide-num num">${sm(endNW)}</p>${startNW != null ? `<p class="slide-lede">${deltaChip(endNW, startNW, { pct: true })} since the end of ${P}</p>` : ''}
        <ul class="slide-bars">${bk.map(({ b, v }) => `<li><span>${esc(b.label)}</span><span class="num ${v < 0 ? 'neg' : ''}">${sm(v)}</span></li>`).join('')}</ul></div>
      <div>${chartHost({ h: 280, label: 'Net worth by month', series: [{ points: series, color: 'var(--ink-accent)', area: true }], xFmt: x => MON[+x.slice(5) - 1], pick: i => drillNetWorth(series[i].x), pickLabel: 'See what changed', tip: i => `<strong>${monthLabel(series[i].x)}</strong><br>${sm(series[i].y)}` })}
        ${moves.length ? `<div class="md-moves"><h3>What moved it most</h3><ul class="simple-list">${moves.map(r => `<li><span>${esc(r.name)}</span><span></span><span class="num ${signClass(r.d)}">${money(r.d, { cents: false, sign: true })}</span></li>`).join('')}</ul><button class="linklike md-more" data-drill="nw|${mk}">See every account</button></div>` : ''}</div></div>` });
  }
  slides.push({ title: 'Money in and out', kind: 'io', html: () => {
    const mx = Math.max(f.income, f.spending, 1), ms = Array.from({ length: 6 }, (_, i) => addMonths(mk, i - 5)), kept = ms.map(m => keptWithPayroll(m, { lens: false }).kept);
    return `<h2 class="slide-h2">In and out</h2><div class="slide-split">
      <div><div class="io-bars"><button class="io-row" data-drill="in|${mk}"><span>Came in</span><div class="io-track"><span style="width:${f.income / mx * 100}%;background:var(--md-in)"></span></div><strong class="num">${sm(f.income)}</strong></button>
        <button class="io-row" data-drill="out|${mk}"><span>Went out</span><div class="io-track"><span style="width:${f.spending / mx * 100}%;background:var(--md-out)"></span></div><strong class="num">${sm(f.spending)}</strong></button></div>
        ${avgSpend ? `<p class="slide-lede">Spending was ${sm(Math.abs(f.spending - avgSpend))} ${f.spending > avgSpend ? 'more' : 'less'} than our usual month.</p>` : ''}</div>
      <div><h3>Kept, the last six months</h3>${chartHost({ type: 'bars', h: 270, label: 'Kept by month', labels: ms.map(m => MON[+m.slice(5) - 1]), series: [{ name: 'Kept', values: kept, color: 'var(--c1)' }], pick: i => drillMonth(ms[i]), pickLabel: 'Open the month', tip: i => `<strong>${monthLabel(ms[i])}</strong><br>Kept ${money(kept[i], { cents: false })}` })}</div></div>`;
  } });
  if (items.length) slides.push({ title: 'Where it went', kind: 'where', html: () => `<h2 class="slide-h2">Where it went</h2><div class="slide-split">
      <div>${chartHost({ type: 'donut', h: 330, label: 'Where the money went', items, center: { value: sm(spendTotal), label: 'spent' }, pick: it => drillGroup(it.label, mk) })}</div>
      <div>${legendList(items, spendTotal)}</div></div>` });
  if (wins.length || misses.length) slides.push({ title: 'Budget', kind: 'budget', html: () => `<h2 class="slide-h2">How the budget did</h2><div class="slide-split top">
      <div class="wins"><h3>Under budget</h3>${wins.length ? wins.map(x => `<button class="wm good" data-drill="cat|${x.c.id}|${mk}"><span>${esc(x.c.name)}</span><strong class="num">${sm(x.v.available)} under</strong>${bar(x.v.actual, x.v.budget + (x.v.carry || 0))}</button>`).join('') : '<p class="muted">Nothing came in under.</p>'}</div>
      <div class="misses"><h3>Over budget</h3>${misses.length ? misses.map(x => `<button class="wm bad" data-drill="cat|${x.c.id}|${mk}"><span>${esc(x.c.name)}</span><strong class="num">${sm(-x.v.available)} over</strong>${bar(x.v.actual, x.v.budget + (x.v.carry || 0))}</button>`).join('') : '<p class="slide-lede pos">Every category stayed within budget.</p>'}</div></div>` });
  if (people().length > 1) {
    const per = people().map(m => ({ m, f: flowSummary(txs.filter(t => personOf(t) === m.id)), a: categoryActuals(txs.filter(t => personOf(t) === m.id)) })).filter(x => x.f.spending > 0);
    const tot = sum(per.map(x => x.f.spending)) || 1;
    if (per.length > 1) slides.push({ title: 'Who spent what', kind: 'who', html: () => `<h2 class="slide-h2">Who spent what</h2>
      <div class="stack huge">${shareStrip(per.map(x => ({ share: x.f.spending / tot, color: memberColor(x.m.id) })))}</div>
      <div class="people-cards">${per.map(x => `<div class="person-card" style="--pc:${memberColor(x.m.id)}"><span class="person-name">${esc(x.m.name)}</span><span class="s-value num">${sm(x.f.spending)}</span><span class="muted">${pct(x.f.spending / tot, 0)}</span><ul>${Object.entries(x.a).filter(([id, v]) => v > 0 && catById(id)?.kind === 'expense').sort((p, q) => q[1] - p[1]).slice(0, 3).map(([id, v]) => `<li><span>${esc(catName(id))}</span><span class="num">${sm(v)}</span></li>`).join('')}</ul></div>`).join('')}</div>` });
  }
  if (state.goals.length) slides.push({ title: 'Goals', kind: 'goals', html: () => `<h2 class="slide-h2">Our goals</h2><div class="goal-strip big">${state.goals.map(goalTile).join('')}</div>` });
  const nextFrom = cur ? today() : `${addMonths(mk, 1)}-01`;
  const ahead = []; for (const r of state.recurring) for (const d of occurrences(r, nextFrom, addDays(nextFrom, 40))) ahead.push({ d, r });
  ahead.sort((a, b) => a.d.localeCompare(b.d));
  slides.push({ title: 'Looking ahead', kind: 'ahead', html: () => `<div class="slide-split top">
      <div><h2 class="slide-h2">Looking ahead</h2>
        ${notes.length ? `<ul class="insights big">${notes.map(n => `<li class="${n.tone}">${esc(n.text)}</li>`).join('')}</ul>` : '<p class="slide-lede">Nothing unusual to flag.</p>'}</div>
      <div><h3>Bills in the next few weeks</h3><ul class="simple-list">${ahead.filter(x => Math.abs(x.r.amount) >= 50).slice(0, 8).map(x => `<li><span class="date-chip">${dateLabel(x.d)}</span><span>${esc(x.r.name)}</span><span class="num ${signClass(x.r.amount)}">${sm(x.r.amount)}</span></li>`).join('') || '<li class="muted">None scheduled.</li>'}</ul></div></div>` });
  slides.push({ title: 'Decisions', kind: 'decide', html: () => { const open = whatMatters(mk).decide.slice(0, 4); return `<div class="slide-narrow"><h2 class="slide-h2">What we decided</h2>
      ${open.length ? `<div class="md-settle"><h3>Still to settle</h3><ul>${open.map(o => `<li>${esc(o.text)}</li>`).join('')}</ul></div>` : ''}
      <p class="slide-lede">Write down anything you agreed to change. It’s saved with ${M}’s review.</p>
      <textarea data-review-notes="${mk}" rows="6" placeholder="e.g. Move $300 a month from dining out to the roof fund">${esc(state.reviews[mk]?.notes || '')}</textarea></div>`; } });
  slides.push({ title: 'The seal', kind: 'seal', html: () => mdSealPage(mk) });
  return slides;
}
/* What was written down at an earlier Money date, to tick off */
function mdDecided(mk) {
  const R = state.reviews[mk], done = R.done || {}, lines = R.notes.split(/\n+/).map(x => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  return `<aside class="md-decided"><h2>Last time we decided</h2><p>From ${monthLabel(mk)}’s Money date. Tick what got done.</p>
      <ul class="md-last">${lines.map((t, i) => `<li><label><input type="checkbox" data-md-done="${mk}:${i}" ${done[i] ? 'checked' : ''}><span>${esc(t)}</span></label></li>`).join('')}</ul></aside>`;
}
/* The last page: mark the month as reviewed, and its seal is pressed */
function mdSealPage(mk) {
  const M = MONTHS[+mk.slice(5) - 1], year = mk.slice(0, 4), done = state.reviews[mk]?.completedAt, fresh = MD.pressed === mk; MD.pressed = null;
  return `<div class="md-sealed${fresh ? ' fresh' : ''}"><div class="md-seal-at">${done ? `<div class="md-press">${sealArt(mk)}<i class="md-sheen" aria-hidden="true"></i></div>` : `<p class="md-unsealed">${M}’s seal appears here</p>`}</div>
    <div><h2 class="slide-h2">${done ? 'Reviewed together' : `Mark ${M} as reviewed`}</h2>
      ${done ? `<p class="slide-lede">${M}’s seal is drawn from its own figures: a small ring for each month of the year so far, petals that open wider the more we kept, and a border cut finer with each payday. No two months match.</p>
        ${sealRow(yearMonths(+year))}<div class="actions"><button class="btn primary md-start" data-md="year:${year}">See Our ${year}</button></div>`
    : `<p class="slide-lede">When ${mdAdults().length > 1 ? 'you’re both' : 'you’re'} happy with the month, press its seal. It joins the others in Our ${year}.</p>
        <div class="actions"><button class="btn primary md-start" data-md="done">Mark ${M} as reviewed</button></div>`}
      <p class="slide-sign"><span class="wordmark">Ọrọ̀</span> · ${ORO_TAGLINE}</p></div></div>`;
}
/* A tick beside something decided last time is kept with that month's review. */
document.addEventListener('change', e => {
  const el = e.target.closest?.('[data-md-done]'); if (!el) return;
  const [k, i] = el.dataset.mdDone.split(':'), r = state.reviews[k]; if (!r) return;
  r.done = { ...(r.done || {}) }; if (el.checked) r.done[i] = true; else delete r.done[i];
  commit({ silent: true });
});
/* ---------- Our year ----------
   The months of a year that have anything in them, through this month when it is this year. Notes for a year are kept
   with the reviews under 'y2026' (a month's are under '2026-10'). */
function yearMonths(year) {
  const end = year === new Date().getFullYear() ? thisMonth() : `${year}-12`, out = [];
  for (let m = `${year}-01`; m <= end; m = addMonths(m, 1)) out.push(m);
  return out.filter(m => txInMonth(m).length);
}
function buildYearSlides(year) {
  const ms = yearMonths(year), sm = mdSm, curYear = year === new Date().getFullYear();
  const from = `${year}-01-01`, to = curYear ? today() : `${year}-12-31`, lastMk = ms[ms.length - 1] || `${year}-12`;
  const per = ms.map(m => ({ m, K: keptWithPayroll(m, { lens: false }) }));
  const T = { in: round2(sum(per.map(x => x.K.moneyIn))), out: round2(sum(per.map(x => x.K.spent))), pay: round2(sum(per.map(x => x.K.savedThroughPay))), kept: round2(sum(per.map(x => x.K.kept))) };
  const rate = T.in + T.pay > 0 ? T.kept / (T.in + T.pay) : NaN, pay = T.pay > 0, so = curYear ? ' so far' : '';
  // net worth: from the end of the year before (or the year's first month on record) to now, or to December
  const snaps = Object.keys(state.snapshots).sort(), startMk = snaps.includes(`${year - 1}-12`) ? `${year - 1}-12` : snaps.find(k => k.startsWith(String(year))) || null;
  const endMk = curYear ? thisMonth() : snaps.filter(k => k.startsWith(String(year))).pop() || null;
  const startNW = startMk ? snapshotNW(startMk) : null, endNW = curYear ? totals().netWorth : endMk ? snapshotNW(endMk) : null;
  const nwChange = startNW != null && endNW != null && startMk !== endMk ? endNW - startNW : null;
  const startWord = startMk ? (startMk.startsWith(String(year - 1)) ? `the end of ${year - 1}` : monthLabel(startMk)) : '';
  const txs = txInRange(from, to), groups = spendByGroup(txs), items = donutItems(groups, 6), spendTotal = sum(groups.map(g => g.value));
  // the same months of the year before, when that year is on record, for "more than" and "less than"
  const before = ms.map(m => addMonths(m, -12)).filter(m => txInMonth(m).length), cmp = before.length >= Math.max(3, ms.length - 1);
  const gPrev = cmp ? Object.fromEntries(spendByGroup(before.flatMap(m => txInMonth(m))).map(g => [g.label, g.value])) : {};
  const shifts = cmp ? groups.map(g => ({ label: g.label, d: round2(g.value - (gPrev[g.label] || 0)) })).filter(x => Math.abs(x.d) >= 100).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 4) : [];
  const best = per.slice().sort((a, b) => b.K.kept - a.K.kept)[0], tight = per.slice().sort((a, b) => a.K.kept - b.K.kept)[0], big = per.slice().sort((a, b) => b.K.spent - a.K.spent)[0];
  const mName = m => MONTHS[+m.slice(5) - 1], open = curYear ? thisMonth() : null;   // this month isn't over
  const slides = [];
  slides.push({ title: 'Welcome', kind: 'cover', html: () => mdCover({ title: `Our ${year}${curYear ? ' <span>so far</span>' : ''}`, start: 'Look back together',
    about: `${ms.length === 12 ? 'twelve months' : ms.length === 1 ? 'one month' : `${ms.length} months`} in ${slides.length} short pages. Tap a month or a chart to see what’s behind it.`,
    foot: ms.length ? sealRow(ms) : '' }) });
  const usual = per.length ? T.kept / per.length : 0;
  // what the panel beside the bars reads out: the whole year, or the month that was tapped
  const say = pick => {
    const x = pick && per.find(p => p.m === pick);
    const rows = r => `<dl>${r.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join('')}</dl>`;
    if (!x) return `${rows([['Came in', sm(T.in)], ['Went out', sm(T.out)], ...(pay ? [['Saved through pay', sm(T.pay)]] : []), ['Kept', sm(T.kept)]])}${mdDollar({ rate, savedThroughPay: T.pay })}`;
    const d = x.K.kept - usual;
    return `<h3>${mName(x.m)} ${x.K.kept >= 0 ? 'kept' : 'spent more than came in'}</h3><p class="ym-fig num ${signClass(x.K.kept)}">${sm(Math.abs(x.K.kept))}</p>
      ${rows([['Came in', sm(x.K.moneyIn)], ['Went out', sm(x.K.spent)], ...(x.K.savedThroughPay > 0 ? [['Saved through pay', sm(x.K.savedThroughPay)]] : [])])}
      <p class="ym-note">${x.m === open ? 'The month isn’t over yet.' : Math.abs(d) < 1 ? 'A usual month.' : `${sm(Math.abs(d))} ${d > 0 ? 'better' : 'less'} than a usual month.`}</p>
      <div class="actions"><button class="btn" data-md="ym:${x.m}">The whole year</button><button class="btn" data-md="month:${x.m}">Open its Money date</button></div>`;
  };
  if (per.length) slides.push({ title: 'The big picture', kind: 'big', say, html: () => `<h1 class="slide-h">${T.kept >= 0 ? `We kept <span class="num pos">${sm(T.kept)}</span> ${curYear ? 'so far this year' : `in ${year}`}.` : `We spent <span class="num neg">${sm(-T.kept)}</span> more than came in.`}</h1>
      <p class="slide-lede">Each bar is what that month kept. Tap one to read it.${open && ms.includes(open) ? ` ${mName(open)} isn’t over yet, so it’s striped.` : ''}</p>
      <div class="ym${MD.pick ? ' picking' : ''}">${mdYearBars(per, { best: best.m, open })}<div class="ym-say" aria-live="polite">${say(MD.pick)}</div></div>
      <div class="md-callouts">
        <button class="md-fig" data-drill="month|${best.m}"><span>Kept the most</span><strong>${mName(best.m)}</strong><em class="num">${sm(best.K.kept)} kept</em></button>
        ${per.length > 1 ? `<button class="md-fig" data-drill="month|${tight.m}"><span>${tight.K.kept < 0 ? 'Spent more than came in' : 'Kept the least'}</span><strong>${mName(tight.m)}</strong><em class="num">${tight.K.kept < 0 ? `${sm(-tight.K.kept)} over` : `${sm(tight.K.kept)} kept`}</em></button>
        <button class="md-fig" data-drill="month|${big.m}"><span>Spent the most</span><strong>${mName(big.m)}</strong><em class="num">${sm(big.K.spent)} went out</em></button>` : ''}</div>` });
  if (endNW != null) {
    const series = netWorthSeries().filter(p => (!startMk || p.x >= startMk) && p.x <= (endMk || lastMk));
    const moves = nwChange != null ? netWorthMoves(endMk, startMk).slice(0, 4) : [];
    slides.push({ title: 'Net worth', kind: 'nw', html: () => `<div class="slide-split">
      <div><p class="eyebrow-plain">What we own, minus what we owe</p><p class="slide-num num">${sm(endNW)}</p>
        ${nwChange != null ? `<p class="slide-lede">${deltaChip(endNW, startNW, { pct: true })} since ${startWord}, when it was ${sm(startNW)}</p>` : '<p class="slide-lede">History builds month by month.</p>'}
        ${moves.length ? `<div class="md-moves"><h3>What moved it most over the year</h3><ul class="simple-list">${moves.map(r => `<li><span>${esc(r.name)}</span><span></span><span class="num ${signClass(r.d)}">${money(r.d, { cents: false, sign: true })}</span></li>`).join('')}</ul></div>` : ''}</div>
      <div>${chartHost({ h: 300, label: `Net worth through ${year}`, series: [{ points: series, color: 'var(--ink-accent)', area: true }], xFmt: x => MON[+x.slice(5) - 1], pick: i => drillNetWorth(series[i].x), pickLabel: 'See what changed', tip: i => `<strong>${monthLabel(series[i].x)}</strong><br>${sm(series[i].y)}` })}</div></div>` });
  }
  if (items.length) slides.push({ title: 'Where it went', kind: 'where', html: () => `<h2 class="slide-h2">Where the year went</h2>
      <p class="slide-lede"><span class="num">${sm(spendTotal)}</span> in all${so}, widest first.</p>
      <div class="stack huge md-cloth">${shareStrip(items.map(i => ({ share: i.value / spendTotal, color: i.color, title: i.label })))}</div>
      ${shifts.length ? `<div class="slide-split top"><div>${legendList(items, spendTotal)}</div>
        <div class="md-moves"><h3>Against the same months of ${year - 1}</h3><ul class="simple-list">${shifts.map(x => `<li><span>${esc(x.label)}</span><span></span><span class="num">${sm(Math.abs(x.d))} ${x.d > 0 ? 'more' : 'less'}</span></li>`).join('')}</ul></div></div>` : `<div class="md-cloth-key two">${legendList(items, spendTotal)}</div>`}` });
  if (people().length > 1) {
    const pp = people().map(m => ({ m, v: flowSummary(txs.filter(t => personOf(t) === m.id)).spending })).filter(x => x.v > 0), tot = sum(pp.map(x => x.v)) || 1;
    if (pp.length > 1) slides.push({ title: 'Who spent what', kind: 'who', html: () => `<h2 class="slide-h2">Who spent what</h2>
      <div class="stack huge">${shareStrip(pp.map(x => ({ share: x.v / tot, color: memberColor(x.m.id) })))}</div>
      <div class="people-cards">${pp.map(x => `<div class="person-card" style="--pc:${memberColor(x.m.id)}"><span class="person-name">${esc(x.m.name)}</span><span class="s-value num">${sm(x.v)}</span><span class="muted">${pct(x.v / tot, 0)}</span></div>`).join('')}</div>` });
  }
  if (state.goals.length) slides.push({ title: 'Goals', kind: 'goals', html: () => `<h2 class="slide-h2">Our goals</h2><div class="goal-strip big">${state.goals.map(goalTile).join('')}</div>` });
  const rep = curYear ? detectRepeating() : [];
  if (rep.length) {
    const fresh = rep.filter(d => d.firstSeen.startsWith(String(year))), changed = priceChanges();
    slides.push({ title: 'What repeats', kind: 'repeat', html: () => `<div class="slide-split top">
      <div><h2 class="slide-h2">What repeats</h2><p class="slide-num num">${sm(sum(rep.map(d => d.monthly)) * 12)}</p><p class="slide-lede">a year, across ${rep.length} charges that come every month (${sm(sum(rep.map(d => d.monthly)))} a month).</p>
        ${fresh.length || changed.length ? `<ul class="insights big">${fresh.slice(0, 3).map(d => `<li class="info">New this year: ${esc(d.payee)}, ${money(d.monthly)} a month.</li>`).join('')}${changed.slice(0, 2).map(c => `<li class="warn">${esc(prettyPayee(c.payee) || c.payee)} went from ${money(c.was)} to ${money(c.now)} a month.</li>`).join('')}</ul>` : ''}</div>
      <div><h3>The largest</h3><ul class="simple-list">${rep.slice(0, 8).map(d => `<li><span class="date-chip">${sm(d.monthly * 12)}/yr</span><span>${esc(d.payee)}</span><span class="num">${money(d.monthly)}</span></li>`).join('')}</ul></div></div>` });
  }
  const X = taxEstimate(year);
  if (X.H.entered) {
    const D = taxDue(year), due = D.all;
    slides.push({ title: 'Taxes', kind: 'tax', html: () => `<h1 class="slide-h">We keep <span class="num pos">${sm(X.kept)}</span> after tax.</h1>
      <p class="slide-lede">Of ${sm(X.income)} of pay${X.other ? ' and other income' : ''}${curYear ? ', projected to the end of the year' : ''}. Tax here is federal and Illinois income tax, Social Security and Medicare.</p>
      ${mdSplit([{ w: X.average * 100, color: 'var(--md-out)', label: `<b class="num">${pct(X.average, 1)}</b> goes to tax` }, ...(X.pretax ? [{ w: X.pretax / X.income * 100, color: 'var(--md-in)', label: `<b class="num">${pct(X.pretax / X.income, 0)}</b> is saved before tax, ${sm(X.pretax)}` }] : []), { w: X.kept / X.income * 100, color: 'var(--md-kept)', label: `<b class="num">${pct(X.kept / X.income, 0)}</b> comes home` }])}
      ${D.withheldAny ? `<p class="slide-lede">At this pace the returns come out ${Math.abs(due) < 0.5 ? 'even' : due > 0 ? `${sm(due)} owed` : `${sm(-due)} back`}.</p>` : ''}` });
  }
  slides.push({ title: 'Where we start next', kind: 'decide', html: () => { const n = Math.max(1, per.length); return `<div class="slide-narrow"><h2 class="slide-h2">Where we start ${curYear ? 'from here' : `${year + 1}`}</h2>
      <ul class="slide-bars">${endNW != null ? `<li><span>Net worth</span><span class="num">${sm(endNW)}</span></li>` : ''}
        <li><span>A usual month: came in</span><span class="num">${sm(T.in / n)}</span></li><li><span>A usual month: went out</span><span class="num">${sm(T.out / n)}</span></li><li><span>A usual month: kept</span><span class="num ${signClass(T.kept)}">${sm(T.kept / n)}</span></li></ul>
      <p class="slide-lede">Write down what you want from the year ahead. It’s kept with ${year}.</p>
      <textarea data-review-notes="y${year}" rows="5" placeholder="e.g. Finish the emergency fund by June; one big trip, paid for ahead">${esc(state.reviews['y' + year]?.notes || '')}</textarea>
      <div class="actions"><button class="btn primary" data-md="done">We’ve looked over ${year}</button></div>
      <p class="slide-sign"><span class="wordmark">Ọrọ̀</span> · ${ORO_TAGLINE}</p></div>`; } });
  return slides;
}
/* A bar for each month's kept money, up from the gold line, or down from it when more went out than came in. The best
   month is the solid one, and a month that isn't over is striped. */
function mdYearBars(per, { best, open }) {
  const up = Math.max(0, ...per.map(x => x.K.kept)), down = Math.max(0, ...per.map(x => -x.K.kept)), span = up + down || 1, zero = down / span * 100;
  return `<div class="ym-bars" role="group" aria-label="Kept, month by month" style="--zero:${zero}">${per.map((x, i) => {
    const k = x.K.kept, M = MONTHS[+x.m.slice(5) - 1], h = Math.max(Math.abs(k) / span * 100, 0.6), cls = `${x.m === best ? ' best' : ''}${x.m === open ? ' open' : ''}${k < 0 ? ' under' : ''}`;
    return `<button type="button" class="ym-col${cls}" data-md="ym:${x.m}" aria-pressed="${MD.pick === x.m}" aria-label="${M}: ${k >= 0 ? `${mdSm(k)} kept` : `${mdSm(-k)} more went out than came in`}"><span class="ym-track"><i style="${k >= 0 ? `bottom:${zero}%` : `top:${100 - zero}%`};height:${h}%;animation-delay:${120 + i * 55}ms"></i></span><span class="ym-mon"><b>${M[0]}</b><i>${M.slice(1, 3)}</i></span></button>`;
  }).join('')}</div>`;
}
/* Tap a month's bar to read it beside the bars; tap it again, or "The whole year", to go back. Nothing is redrawn. */
function mdPickMonth(m) {
  MD.pick = MD.pick === m ? null : m;
  const el = $('#present .ym'); if (!el) return;
  el.classList.toggle('picking', !!MD.pick);
  el.querySelectorAll('.ym-col').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.md === `ym:${MD.pick}`)));
  $('.ym-say', el).innerHTML = MD.slides[MD.i].say(MD.pick);
}
function mdAction(a) {
  if (a === 'close') return endMoneyDate();
  if (a === 'full') { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); return; }
  if (a.startsWith('go:')) { const k = clamp(+a.slice(3), 0, MD.slides.length - 1); if (k !== MD.i) { MD.dir = k > MD.i ? 1 : -1; MD.i = k; paintSlide(); } return; }
  if (a === 'prev' && MD.i > 0) { MD.i--; MD.dir = -1; return paintSlide(); }
  if (a === 'next') { if (MD.i < MD.slides.length - 1) { MD.i++; MD.dir = 1; return paintSlide(); } return endMoneyDate(); }
  if (a.startsWith('year:')) return startYearDate(+a.slice(5));
  if (a.startsWith('month:')) return startMoneyDate(a.slice(6));
  if (a.startsWith('ym:')) return mdPickMonth(a.slice(3));
  if (a === 'done' && MD.year) { (state.reviews['y' + MD.year] = state.reviews['y' + MD.year] || {}).completedAt = today(); commit({ silent: true }); toast(`${MD.year} looked over together.`); return endMoneyDate(); }
  if (a === 'done') { (state.reviews[MD.mk] = state.reviews[MD.mk] || {}).completedAt = today(); commit({ silent: true }); MD.pressed = MD.mk; MD.dir = 0; return paintSlide(); }
}

/* ================= command palette ================= */
const PAL = { items: [], sel: 0 };
function paletteItems(q) {
  q = q.trim().toLowerCase();
  const out = [];
  for (const [id, label] of shownPages()) out.push({ group: 'Go to', label, run: () => go(`#/${id}`) });
  const acts = [['Add a transaction', () => txnModal()], ['Import a file', () => startImport()], ['Add an account', () => acctModal()], ['Add a goal', () => goalModal()], ['Start a Money date', () => startMoneyDate()], ['Look back over the year (Our year)', () => startYearDate()],
    [state.settings.privacy ? 'Show amounts' : 'Hide amounts', () => ACTIONS.privacy()], [UI.mode === 'simple' ? 'Switch to Detailed view' : 'Switch to Simple view', () => { setMode(UI.mode === 'simple' ? 'detailed' : 'simple'); }],
    ['Undo', undo], ['Redo', redo], ['Download a backup', () => ACTIONS.backup()], ['Update balances', () => go('#/accounts?update=1')], ['Monthly review', () => go('#/review')]];
  if (Store.key) acts.push(['Lock Ọrọ̀ now', () => lockNow()]);
  for (const [label, run] of acts) out.push({ group: 'Actions', label, run });
  for (const a of activeAccounts()) out.push({ group: 'Accounts', label: a.name, hint: money(accountValue(a), { cents: false }), run: () => acctModal(a.id) });
  for (const c of state.categories) out.push({ group: 'Categories', label: c.name, hint: c.group, run: () => go(`#/transactions?m=all&cat=${c.id}`) });
  let list = q ? out.filter(i => (i.label + ' ' + (i.hint || '') + ' ' + i.group).toLowerCase().includes(q)) : out.filter(i => i.group !== 'Categories').slice(0, 14);
  if (q.length >= 2) {
    const tx = state.transactions.filter(t => (t.payee + ' ' + (t.memo || '')).toLowerCase().includes(q)).slice(0, 8);
    list = list.slice(0, 10).concat(tx.map(t => ({ group: 'Transactions', label: t.payee, hint: `${dateLabel(t.date, true)} · ${money(t.amount)}`, run: () => txnModal(t.id) })));
    if (state.transactions.some(t => (t.payee || '').toLowerCase().includes(q))) list.push({ group: 'Transactions', label: `Show all transactions matching “${q}”`, run: () => go(`#/transactions?m=all&q=${encodeURIComponent(q)}`) });
  }
  return list;
}
function openPalette() {
  closeModal(true);
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap palette-wrap'; wrap.id = 'modal';
  wrap.innerHTML = `<div class="palette" role="dialog" aria-label="Search or jump to"><input id="pal-q" placeholder="Search pages, actions, accounts, transactions…" autocomplete="off" aria-label="Search"><ul id="pal-list" role="listbox"></ul><p class="pal-foot muted small">↑↓ to move · Enter to open · Esc to close</p></div>`;
  document.body.appendChild(wrap);
  holdPage(true); fitModal();
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) closeModal(); });
  const inp = $('#pal-q');
  const paint = () => {
    PAL.items = paletteItems(inp.value); PAL.sel = clamp(PAL.sel, 0, Math.max(0, PAL.items.length - 1));
    let lastG = '';
    $('#pal-list').innerHTML = PAL.items.map((it, i) => { const g = it.group !== lastG ? `<li class="pal-group">${esc(it.group)}</li>` : ''; lastG = it.group; return g + `<li role="option" aria-selected="${i === PAL.sel}" class="${i === PAL.sel ? 'sel' : ''}" data-pal="${i}"><span>${esc(it.label)}</span>${it.hint ? `<span class="muted small">${esc(it.hint)}</span>` : ''}</li>`; }).join('') || '<li class="muted pal-empty">No matches</li>';
    $('#pal-list .sel')?.scrollIntoView({ block: 'nearest' });
  };
  inp.oninput = () => { PAL.sel = 0; paint(); };
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown') { PAL.sel++; paint(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { PAL.sel--; paint(); e.preventDefault(); }
    else if (e.key === 'Enter') { const it = PAL.items[PAL.sel]; if (it) { closeModal(true); it.run(); } e.preventDefault(); }
  };
  $('#pal-list').onclick = e => { const li = e.target.closest('[data-pal]'); if (li) { const it = PAL.items[+li.dataset.pal]; closeModal(true); it.run(); } };
  PAL.sel = 0; paint(); inp.focus();
}
function showShortcuts() {
  openModal({ title: 'Keyboard shortcuts', body: `<dl class="shortcuts">${[['⌘K', 'Search or jump anywhere'], ['T', 'Talk: change things by saying them'], ['N', 'New transaction'], ['I', 'Import'], ['/', 'Search transactions'], ['G, O', 'Overview'], ['G, T', 'Transactions'], ['G, B', 'Budget'], ['G, C', 'Cash flow'], ['G, A', 'Accounts'], ['G, I', 'Investments'], ['G, P', 'Property'], ['G, R', 'Reports'], ['G, L', 'Planning'], ['G, H', 'Shares'], ['G, X', 'Taxes'], ['G, M', 'Monthly review'], ['G, S', 'Settings'], ['⇧P', 'Hide or show amounts'], ['⌘Z / ⇧⌘Z', 'Undo / redo'], ['← →', 'Move through a Money date']].map(([k, l]) => `<div><dt><kbd>${k}</kbd></dt><dd>${l}</dd></div>`).join('')}</dl>` });
}
function setMode(m) { UI.mode = m; try { localStorage.setItem('keel.mode', m); } catch (e) { /* ignore */ } render(); }

/* ================= auto-lock ================= */
let _idleTimer = null;
function armAutoLock() {
  clearTimeout(_idleTimer);
  const mins = +state.settings.autoLock || 0;
  if (!Store.key || !mins || $('.lock-screen')) return;
  _idleTimer = setTimeout(lockNow, mins * 60000);
}
['mousemove', 'keydown', 'mousedown', 'touchstart', 'wheel'].forEach(ev => document.addEventListener(ev, debounce(armAutoLock, 1000), { passive: true }));
function lockNow() {
  if (!Store.key || $('.lock-screen')) return;
  UI.sticky = {}; UI.sorts = {}; UI.txSel = null;   // filters, column sorts and ticked rows start fresh after a lock
  ciReset();        // and so does a check-in
  closeTalk(); Object.assign(TALK, { draft: null, heard: '', last: null, ai: null, queue: [], aiThread: null }); UI.talkCtx = null; aiCancel(); aiThreadForget(); BANKS.key = null;
  if ($('#present')) { $('#present').remove(); document.body.classList.remove('presenting'); }
  closeModal(true);
  const wrap = document.createElement('div');
  wrap.className = 'lock-screen';
  wrap.innerHTML = `<form class="lock-card" id="relock"><div class="brand big">${BRAND_MARK}</div><p class="brand-tag">${ORO_MEANING}<br>${ORO_TAGLINE}</p><p>Ọrọ̀ locked after a period of inactivity.</p>
    <label class="field"><span>Passphrase</span><input type="password" id="relock-pass" autocomplete="current-password" autofocus></label>
    <p class="notice bad small" id="relock-err" hidden>That passphrase didn’t work.</p><button class="btn primary" type="submit">Unlock</button></form>`;
  document.body.appendChild(wrap);
  document.body.classList.add('locked');
  setTimeout(() => $('#relock-pass')?.focus(), 30);
  $('#relock').onsubmit = e => {
    e.preventDefault();
    if ($('#relock-pass').value === Store.pass) { wrap.remove(); document.body.classList.remove('locked'); armAutoLock(); }
    else $('#relock-err').hidden = false;
  };
}
