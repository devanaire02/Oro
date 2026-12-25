/* ================= Shares: what work share awards could pay, the next three years =================
   The numbers come from 24-shares.js. Nothing here is counted in net worth, retirement or goals: these are payments
   that may come, and the page says so. */
const SHARE_NOT_GUARANTEED = 'Not guaranteed. Payments depend on the company’s results and on staying employed; future awards may not come.';
const SHARE_TWICE_NOTE = 'If share payments are already set up as repeating money in, turn those off or delete them, or they’ll count twice.';
const SHARE_COLORS = { yearly: 'var(--c1)', thirds: 'var(--c2)', atEnd: 'var(--c3)' };
const SHARE_LIST_BTN = '<button class="btn" data-act="add-share-list">Add from a list</button>';
const SHARE_ADD_BTNS = `<button class="btn primary" data-act="add-share-award">Add an award</button> ${SHARE_LIST_BTN}`;
const shareYearsList = ys => (ys.length < 2 ? String(ys[0] ?? '') : `${ys.slice(0, -1).join(', ')} or ${ys[ys.length - 1]}`);

/* A typed box on the Shares page: `path` is a dotted path under state.shares. Returns true, or false for junk, or a message
   saying why (nothing changes). */
function setSharePath(path, el) {
  const keys = path.split('.'), last = keys.pop();
  let o = state.shares;
  for (const k of keys) { if (!plainObj(o[k])) o[k] = {}; o = o[k]; }
  if (el.type === 'checkbox') { o[last] = el.checked; return true; }
  const raw = String(el.value ?? '').trim();
  if (path === 'owner') { o[last] = el.value; return true; }
  if (keys[0] === 'labels') { o[last] = raw.slice(0, 40); return true; }
  const byYear = keys.includes('byYear');
  if (raw === '') {
    if (byYear) { delete o[last]; if (keys[keys.length - 1] !== 'byYear' && !Object.keys(o).length) delete walkPath(state.shares, keys.slice(0, -1))[keys[keys.length - 1]]; }
    else o[last] = walkPath(defaultShares(), [...keys, last]) ?? null;
    return true;
  }
  const v = parseAmount(raw);
  if (!Number.isFinite(v)) return false;
  if (keys[1] === 'payDays') {
    const day = Math.round(v), most = last === 'march' ? 31 : 30;
    if (day < 1 || day > most) return false;
    o[last] = `${last === 'march' ? '03' : '06'}-${pad2(day)}`; return true;
  }
  if (keys[1] === 'future') { o[last] = Math.max(0, Math.round(v)); return true; }
  if (last === 'hopedFrom') {
    const first = hopedFirst(state.shares, today());
    if (v < 2000 || v > 2100) return false;
    if (Math.round(v) < first) return `Hoped-for awards can start in ${first} at the earliest: the years before are the awards you hold.`;
    o[last] = Math.round(v); return true;
  }
  if (last === 'taxRate') { if (v < 0 || v > 100) return false; o[last] = v; return true; }
  if (last === 'juneInterest') { if (v < 0 || v > 20) return false; o[last] = v; return true; }
  o[last] = v;
  return true;
}

/* "No Beta award for 2026 or 2027." for the gaps behind a drop. */
function shareGapWords(causes, gaps) {
  const out = [];
  for (const kind of SHARE_KINDS) {
    const known = causes.filter(c => c.kind === kind && gaps.some(g => g.known && g.year === c.year && g.kind === kind)).map(c => c.year);
    const chosen = causes.filter(c => c.kind === kind && !known.includes(c.year)).map(c => c.year);
    if (known.length) out.push(`No ${shareLabel(kind)} award for ${shareYearsList(known)}.`);
    if (chosen.length) out.push(`You’ve set no ${shareLabel(kind)} award for ${shareYearsList(chosen)}.`);
  }
  return out;
}

VIEWS.shares = p => {
  const S = state.shares, now = today(), tab = ['ahead', 'awards', 'past', 'earnings'].includes(p.t) ? p.t : 'ahead';
  const head = pageHead('Shares', 'What your work share awards could pay, year by year.', '<button class="btn primary" data-act="add-share-award">Add an award</button>')
    + `<p class="share-warn">${SHARE_NOT_GUARANTEED}</p>`
    + tabs('t', tab, [['ahead', 'Next three years'], ['awards', 'Awards'], ['past', 'Past payments'], ['earnings', 'What each share earns']]);
  if (tab !== 'ahead') return head + shareTabBody(tab, S, now);
  if (!S.awards.length) return head + emptyState('No awards yet', 'Add each award you hold: its kind, the year it starts and how many shares. Then type what you think each share will earn, and Ọrọ̀ works out what could come in each year.', SHARE_ADD_BTNS) + shareGuessesPanel(S, now);
  return head + shareAheadBody(S, now, p.y === '6' ? 6 : 3) + shareGuessesPanel(S, now) + shareHowItWorks(S);
};

function shareAheadBody(S, now, span) {
  const win = shareWindow(S, now), rate = shareTaxRate(S, yearOf(now)), hoped = S.guess.hoped !== false;
  const years = Array.from({ length: span }, (_, i) => win[0] + i);
  const Y = Object.fromEntries([win[0] - 1, ...years].map(y => [y, shareYear(y, S, now, rate)]));
  const drops = shareDrops(S, now, rate), gaps = shareGaps(S, now);
  const card = y => {
    const c = Y[y], change = round2(c.net - Y[y - 1].net), drop = drops.find(d => d.year === y);
    return `<article class="kpi share-year${drop ? ' dip' : ''}">
      <span class="kpi-label">${y}</span>
      <span class="kpi-value num">${money0(c.net)}</span>
      <span class="share-sub muted">after tax, ${money0(c.total)} before</span>
      <dl class="share-split"><div><dt>From awards you hold</dt><dd class="num">${money0(c.heldNet)}</dd></div>${hoped ? `<div><dt>If awards continue</dt><dd class="num">${money0(c.hopedNet)}</dd></div>` : ''}</dl>
      <p class="share-change">${Math.abs(change) < 0.5 ? `Same as ${y - 1}` : `${money0(Math.abs(change))} ${change < 0 ? 'less' : 'more'} than ${y - 1}`}</p>
      ${drop ? shareGapWords(drop.causes, gaps).map(w => `<p class="share-gap">${esc(w)}</p>`).join('') : ''}
    </article>`;
  };
  const pays = y => sharePayments(S, now, { toYear: y - 1 }).filter(x => x.year === y);
  const series = SHARE_KINDS.map(k => ({ name: shareLabel(k), values: years.map(y => round2(pays(y).filter(x => !x.hoped && x.kind === k).reduce((a, x) => a + x.amount, 0))), color: SHARE_COLORS[k] }))
    .filter(s => s.values.some(v => v > 0));
  if (hoped) series.push({ name: 'If awards continue', values: years.map(y => Y[y].hoped), color: 'var(--c1)', soft: true });
  const row = (label, f, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th>${years.map(y => `<td class="num">${money(f(Y[y]))}</td>`).join('')}</tr>`;
  return `<div class="share-years">${win.map(card).join('')}</div>
  <section class="panel">
    <header class="panel-head"><h2>Year by year, before tax</h2>${tabs('y', span === 6 ? '6' : '3', [['3', 'Three years'], ['6', 'Six years']])}</header>
    ${series.length ? chartHost({ type: 'bars', stacked: true, h: 210, label: 'Share payments by year, before tax', labels: years.map(String), series,
      tip: i => { const c = Y[years[i]]; return `<strong>${years[i]}</strong><br>Before tax ${money0(c.total)}<br>After tax ${money0(c.net)}${hoped && c.hoped ? `<br><span class="muted">If awards continue ${money0(c.hoped)}</span>` : ''}`; } }) : ''}
    ${seriesLegend(series)}
    <div class="scroll-table"><table class="ledger compact share-table"><thead><tr><th></th>${years.map(y => `<th class="num">${y}</th>`).join('')}</tr></thead><tbody>
      ${row('March', c => c.march)}${row('June', c => c.june)}${row('Before tax', c => c.total, 'total')}${row(`Tax (${pct(rate, 1)})`, c => -c.tax)}${row('After tax', c => c.net, 'total')}
    </tbody></table></div>
  </section>`;
}

function shareGuessesPanel(S, now) {
  const g = S.guess, win = shareWindow(S, now), from = hopedFrom(S, now), rateTaxes = (() => { const t = g.taxRate; g.taxRate = null; const r = shareTaxRate(S, yearOf(now)); g.taxRate = t; return r; })();
  const val = v => (v === null || v === undefined ? '' : esc(String(v)));
  const box = (path, label, v, ph, help = '', mode = 'decimal') => `<label class="field"><span>${label}</span><input data-share="${path}" inputmode="${mode}" value="${val(v)}" placeholder="${esc(String(ph ?? ''))}">${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  const eps = y => { const e = shareEPS(y, S); return e.quarters && !e.whole ? `${money(e.earned)} earned so far, the rest your guess` : ''; };
  const hopeYears = [from, from + 1, from + 2];
  return `<section class="panel share-guesses">
    <header class="panel-head"><h2>Your guesses</h2><span class="muted small">Change any of these to see what it does</span></header>
    <div class="form-grid four">
      ${box('guess.perShare', 'What each share earns in a year', g.perShare, 'e.g. 7', 'Your guess for any year with nothing published')}
      ${[win[0] - 1, win[0], win[0] + 1].filter(y => !shareEPS(y, S).whole).map(y => box(`guess.byYear.${y}`, `In ${y}, paid in ${y + 1}`, g.byYear?.[y], shareGuess(y, S) || '', eps(y))).join('')}
    </div>
    <div class="form-grid four">
      ${box('guess.taxRate', 'Tax taken off (%)', g.taxRate, (rateTaxes * 100).toFixed(1), 'Blank uses your top rate from Taxes')}
      ${box('guess.juneInterest', `June add-on to ${esc(shareLabel('thirds'))} (%)`, g.juneInterest, '1')}
      ${box('guess.payDays.march', 'March payments, around the', +String(g.payDays.march).slice(3), '10', '', 'numeric')}
      ${box('guess.payDays.june', 'June payments, around the', +String(g.payDays.june).slice(3), '12', '', 'numeric')}
    </div>
    <h3>Awards you hope for</h3>
    <label class="check"><input type="checkbox" data-share="guess.hoped" ${g.hoped !== false ? 'checked' : ''}> Count awards you hope for</label>
    <p class="muted small">Awards come each December. Set a year to 0 to see what skipping it would do.</p>
    <div class="scroll-table"><table class="ledger compact share-hope"><thead><tr><th></th>${SHARE_KINDS.map(k => `<th class="num">${esc(shareLabel(k))}</th>`).join('')}</tr></thead><tbody>
      <tr><th scope="row">Each year</th>${SHARE_KINDS.map(k => `<td class="num"><input data-share="guess.future.default.${k}" inputmode="numeric" value="${val(g.future.default[k])}" placeholder="0" aria-label="${esc(shareLabel(k))} each year"></td>`).join('')}</tr>
      ${hopeYears.map(y => `<tr><th scope="row">${y}</th>${SHARE_KINDS.map(k => `<td class="num"><input data-share="guess.future.byYear.${y}.${k}" inputmode="numeric" value="${val(g.future.byYear?.[y]?.[k])}" placeholder="${hopedShares(S, null, k)}" aria-label="${esc(shareLabel(k))} in ${y}"></td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div class="form-grid four">
      ${box('guess.hopedFrom', 'Hoped-for awards start in', g.hopedFrom, from, '', 'numeric')}
      <label class="field"><span>Whose shares</span><select data-share="owner">${members().filter(m => m.id !== 'joint').map(m => `<option value="${esc(m.id)}" ${m.id === S.owner ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    </div>
    <h3>Cash flow</h3>
    <label class="check"><input type="checkbox" data-share="cash.inForecast" ${S.cash?.inForecast ? 'checked' : ''}> Count expected share payments in the 90-day forecast</label>
    <p class="muted small">Payments from awards you hold, after tax, then show in Cash flow’s forecast, its bill calendar and Check-in. Off to start.</p>
    ${S.cash?.inForecast ? `<p class="notice small">${SHARE_TWICE_NOTE}</p>` : ''}
  </section>`;
}

function shareHowItWorks(S) {
  return `<details class="panel share-how"><summary><h2>How it works</h2></summary>
    <p>Awards are given in December and start on January 1. What each share earns in a year is the four quarters’ figures added up; for a year still under way, Ọrọ̀ adds your guess for the quarters not out yet.</p>
    <ul>
      <li><strong>${esc(shareLabel('yearly', S))}</strong>: each March for three years, every share is paid what it earned the year before.</li>
      <li><strong>${esc(shareLabel('thirds', S))}</strong>: a third vests each December 31. Each June, the thirds already vested are paid what a share earned that year, and the third that just vested is paid everything it earned since the award began, plus the June add-on.</li>
      <li><strong>${esc(shareLabel('atEnd', S))}</strong>: one payment in March after its two years.</li>
    </ul>
    <p class="muted small">A year that comes out below zero takes away from the other years in the same payment, but no payment goes below $0. Not worked out here: what happens if you leave or retire, and a weak January to March lowering a June payment.</p>
  </details>`;
}

/* ---------- the Awards, Past payments and What each share earns tabs ---------- */
const shareCount = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const shareSharesText = a => (a.kind === 'thirds' && Array.isArray(a.thirds) && a.thirds.length === 3 ? a.thirds.map(shareCount).join(' · ') : shareCount(a.shares));
/* The years an award is paid on (what each share earns in them), and which of those have ended with nothing typed. */
const shareAwardYears = a => { const Y = Math.round(Number(a.start)); return a.kind === 'atEnd' ? [Y, Y + 1] : [Y, Y + 1, Y + 2]; };
const shareMissingYears = (a, S, now) => shareAwardYears(a).filter(y => y < yearOf(now) && S.earnings?.[y] === undefined);

function shareTabBody(tab, S, now) {
  if (tab === 'awards') return shareAwardsTab(S, now);
  if (tab === 'past') return sharePastTab(S);
  return shareEarningsTab(S, now);
}

function shareAwardsTab(S, now) {
  const gaps = shareGaps(S, now);
  const gapLines = known => SHARE_KINDS.map(k => [k, gaps.filter(g => g.known === known && g.kind === k).map(g => g.year)]).filter(([, ys]) => ys.length);
  const knownGaps = gapLines(true), hopedGaps = gapLines(false);
  const names = `<div class="form-grid three share-names">${SHARE_KINDS.map(k => `<label class="field"><span>Name for “${esc(SHARE_DEFAULT_LABELS[k])}”</span><input data-share="labels.${k}" value="${esc(S.labels?.[k] || '')}" placeholder="${esc(SHARE_DEFAULT_LABELS[k])}" maxlength="40" autocomplete="off"></label>`).join('')}</div>
    <p class="muted small">Give each kind the name you know it by. The names stay on your devices.</p>`;
  const gapBox = knownGaps.length || hopedGaps.length ? `<div class="notice share-gaps">
      ${knownGaps.map(([k, ys]) => `<p>No ${esc(shareLabel(k))} award for ${shareYearsList(ys)}.</p>`).join('')}
      ${hopedGaps.length ? `<p class="muted">You’ve set none for: ${hopedGaps.map(([k, ys]) => `${esc(shareLabel(k))} in ${shareYearsList(ys)}`).join('; ')}.</p>` : ''}
    </div>` : '';
  const awards = [...S.awards].sort((a, b) => b.start - a.start || SHARE_KINDS.indexOf(a.kind) - SHARE_KINDS.indexOf(b.kind))
    .map(a => { const pays = awardPayments(a, S); return { a, done: pays.filter(x => x.date <= now), left: pays.filter(x => x.date > now) }; });
  const held = awards.filter(x => x.left.length || !x.done.length), past = awards.filter(x => !x.left.length && x.done.length);   // no start year yet: still held, so it can be fixed
  const row = ({ a, done, left }, isPast) => `<tr class="share-award"><th scope="row"><button class="linklike" data-share-award="${esc(a.id)}">${esc(shareLabel(a.kind))}</button><div class="muted small">${a.start == null ? 'Start year missing' : `Starts ${esc(String(a.start))}`}</div>${a.note ? `<div class="small share-note">${esc(a.note)}</div>` : ''}
        ${shareMissingYears(a, S, now).map(y => `<button class="linklike small share-missing" data-share-eps="${y}">Add what each share earned in ${y}</button>`).join('')}</th>
        <td class="num">${shareSharesText(a).replaceAll(' · ', '<span class="share-dot"> · </span>')}</td><td class="num">${money0(sum(done.map(x => x.amount)))}${done.length > 1 ? `<div class="muted small share-each">${done.map(x => `<span>${x.year}: ${money0(x.amount)}</span>`).join(' ')}</div>` : ''}</td>${isPast ? '' : `<td class="num">${money0(sum(left.map(x => x.amount)))}</td>`}</tr>`;
  const table = (xs, isPast) => `<div class="scroll-table"><table class="ledger compact share-awards"><thead><tr><th>Award</th><th class="num">Shares</th><th class="num">${isPast ? 'Paid (worked out)' : 'Paid so far (worked out)'}</th>${isPast ? '' : '<th class="num">Could still pay</th>'}</tr></thead><tbody>
    ${xs.map(x => row(x, isPast)).join('')}</tbody></table></div>`;
  const list = !awards.length ? emptyState('No awards yet', 'Add each award you hold: its kind, the year it starts and how many shares.', SHARE_ADD_BTNS)
    : held.length ? table(held) : '<p class="muted">Every award here has finished paying.</p>';
  return `<section class="panel"><header class="panel-head"><h2>Awards you hold</h2><span class="muted small">Tap an award to change it</span></header>${gapBox}${list}</section>
    ${past.length ? `<section class="panel share-finished"><header class="panel-head"><h2>Past awards</h2><span class="muted small">All paid out, in today’s share counts</span></header>${table(past, true)}</section>` : ''}
    ${awards.length ? `<div class="actions share-past-acts">${SHARE_LIST_BTN}</div>` : ''}
    <section class="panel"><header class="panel-head"><h2>Names</h2></header>${names}</section>`;
}

function sharePastTab(S) {
  const pays = [...S.payments].filter(x => /^\d{4}-\d{2}-\d{2}$/.test(String(x.date))).sort((a, b) => b.date.localeCompare(a.date));
  const head = `<div class="actions share-past-acts"><button class="btn" data-act="add-share-payment">Add a payment</button> ${SHARE_LIST_BTN}${pays.length ? '<span class="muted small">Tap a date to change a payment</span>' : ''}</div>`;
  if (!pays.length) return head + emptyState('No past payments yet', 'Add the share payments you’ve had, from your pay stubs or statements, to see them year by year.', '<button class="btn primary" data-act="add-share-payment">Add a payment</button>');
  const years = [...new Set(pays.map(x => yearOf(x.date)))].sort((a, b) => b - a), asc = [...years].reverse();
  const tot = (y, k) => round2(sum(pays.filter(x => yearOf(x.date) === y && (!k || x.kind === k)).map(x => Number(x.amount) || 0)));
  const series = SHARE_KINDS.map(k => ({ name: shareLabel(k), values: asc.map(y => tot(y, k)), color: SHARE_COLORS[k] })).filter(x => x.values.some(v => v > 0));
  const alone = x => pays.filter(p => p.kind === x.kind && yearOf(p.date) === yearOf(x.date)).length === 1;   // paid in two goes: nothing to set the figure beside
  const workedOut = x => { const w = alone(x) ? shareWorkedOut(x, S) : null; return w == null ? '' : `<div class="muted small share-worked">Worked out ${money(w)}</div>`; };
  return head + `<section class="panel">
    <header class="panel-head"><h2>Paid each year</h2><span class="muted small share-alltime">All time ${money(sum(pays.map(x => Number(x.amount) || 0)))}</span></header>
    ${chartHost({ type: 'bars', stacked: true, h: 190, label: 'Share payments by year', labels: asc.map(String), series, tip: i => `<strong>${asc[i]}</strong><br>${money0(tot(asc[i]))}` })}
    ${legend(series.map(x => [x.color, esc(x.name)]))}
  </section>
  ${years.map(y => `<section class="panel share-past-year"><header class="panel-head"><h2>${y}</h2><span class="num">${money(tot(y))}</span></header>
    <div class="scroll-table"><table class="ledger compact"><thead><tr><th>Date</th><th>Kind</th><th class="num">Amount</th></tr></thead><tbody>
    ${pays.filter(x => yearOf(x.date) === y).map(x => `<tr><td class="nowrap"><button class="linklike" data-share-pay="${esc(x.id)}">${dateLabel(x.date)}</button></td><td>${esc(shareLabel(x.kind))}${x.note ? `<div class="muted small">${esc(x.note)}</div>` : ''}</td><td class="num">${money(x.amount)}${workedOut(x)}</td></tr>`).join('')}
    </tbody><tfoot><tr><th scope="row" colspan="2">Total for ${y}</th><td class="num total">${money(tot(y))}</td></tr></tfoot></table></div></section>`).join('')}`;
}

function shareEarningsTab(S, now) {
  const win = shareWindow(S, now), starts = [...S.awards.map(a => numOrNull(a.start)), ...Object.keys(S.earnings || {}).map(Number)].filter(v => v != null && Number.isFinite(v) && v >= 2000);
  const first = starts.length ? Math.min(...starts) : win[0] - 1, years = [];
  for (let y = win[2]; y >= first; y--) years.push(y);
  const row = y => {
    const e = S.earnings?.[y], r = shareEPS(y, S), q = Array.isArray(e) ? e : [];
    const qText = i => (numOrNull(q[i]) != null ? money(q[i]) : '–');
    const cells = plainObj(e) ? '<td class="num muted hide-sm" colspan="4">The whole year</td>' : [0, 1, 2, 3].map(i => `<td class="num hide-sm">${numOrNull(q[i]) != null ? money(q[i]) : '<span class="muted">–</span>'}</td>`).join('');
    const small = plainObj(e) ? 'The whole year' : q.some(x => numOrNull(x) != null) ? [0, 1, 2, 3].map(qText).join(', ') : '';
    const note = r.whole ? '' : r.quarters ? `${money(r.earned)} earned so far, ${money(r.estimated)} estimate` : 'Your guess';
    return `<tr class="share-eps-row"><th scope="row"><button class="linklike" data-share-eps="${y}">${y}</button>${small ? `<div class="muted small sm-only">${small}</div>` : ''}</th>${cells}<td class="num"><strong>${money(r.value)}</strong>${note ? `<div class="muted small">${note}</div>` : ''}</td></tr>`;
  };
  return `<section class="panel"><header class="panel-head"><h2>What each share earns</h2><span class="muted small">Tap a year to type its figures</span></header>
    <p class="muted small">Each quarter’s figure, or one for the whole year. Where nothing is typed, Ọrọ̀ uses your guess on Next three years.</p>
    <div class="scroll-table"><table class="ledger compact share-eps"><thead><tr><th>Year</th><th class="num hide-sm">Jan–Mar</th><th class="num hide-sm">Apr–Jun</th><th class="num hide-sm">Jul–Sep</th><th class="num hide-sm">Oct–Dec</th><th class="num">For the year</th></tr></thead>
    <tbody>${years.map(row).join('')}</tbody></table></div>
  </section>
  <section class="panel"><header class="panel-head"><h2>Share count changed?</h2></header>
    <p class="muted small">If the company splits or combines shares, change every award and every figure at once.</p>
    <button class="btn" data-act="share-count">Share count changed</button></section>`;
}

/* ---------- windows ---------- */
const shareKindOptions = cur => SHARE_KINDS.map(k => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(shareLabel(k))}</option>`).join('');
const shareWhole = raw => { const v = parseAmount(String(raw ?? '').trim()); return Number.isFinite(v) && v === Math.round(v) ? v : NaN; };

function shareAwardModal(id) {
  const a = id ? state.shares.awards.find(x => x.id === id) : null;
  const v = a || { kind: 'yearly', start: new Date().getFullYear() + 1, shares: '', thirds: null, note: '' };
  const t = Array.isArray(v.thirds) && v.thirds.length === 3 ? v.thirds : splitThirds(v.shares);
  let edited = !!a && Array.isArray(a.thirds) && JSON.stringify(a.thirds) !== JSON.stringify(splitThirds(a.shares));
  openModal({
    title: a ? `${shareLabel(a.kind)} ${a.start}` : 'Add an award',
    body: `<form id="f" class="form-grid">
      <label class="field"><span>Kind</span><select name="kind">${shareKindOptions(v.kind)}</select></label>
      <label class="field"><span>The year it starts</span><input name="start" inputmode="numeric" value="${esc(v.start)}" autocomplete="off"><small class="muted">Awarded in December, starting January 1</small></label>
      <label class="field"><span>Shares</span><input name="shares" inputmode="numeric" value="${esc(v.shares)}" autocomplete="off"></label>
      <fieldset class="field wide share-thirds"><legend>The three parts (one vests each year)</legend><div class="share-thirds-row">
        ${[0, 1, 2].map(i => `<label><input name="third${i}" inputmode="numeric" value="${esc(String(t[i] ?? ''))}" aria-label="Part ${i + 1}"></label>`).join('')}</div></fieldset>
      <label class="field wide"><span>Note</span><input name="note" value="${esc(v.note || '')}" placeholder="Optional" autocomplete="off"></label>
    </form>`,
    actions: saveRow(a, 'Add award'),
  });
  const f = $('#f'), kind = f.elements.kind, parts = [0, 1, 2].map(i => f.elements[`third${i}`]);
  const showParts = () => { $('.share-thirds', f).hidden = kind.value !== 'thirds'; };
  kind.onchange = showParts; showParts();
  f.elements.shares.addEventListener('input', () => { if (edited) return; const n = shareWhole(f.elements.shares.value); if (Number.isFinite(n) && n > 0) splitThirds(n).forEach((x, i) => { parts[i].value = x; }); });
  parts.forEach(p => p.addEventListener('input', () => { edited = true; }));
  $('#save').onclick = () => {
    const d = formData(f), start = shareWhole(d.start), shares = shareWhole(d.shares);
    if (!(start >= 2000 && start <= 2100)) return toast('Type the year it starts, like 2026.');
    if (!(shares > 0)) return toast('Type how many shares, as a whole number above 0.');
    let thirds = null;
    if (d.kind === 'thirds') {
      thirds = [0, 1, 2].map(i => shareWhole(d[`third${i}`]));
      if (thirds.some(x => !(x >= 0))) return toast('Type each part as a whole number.');
      const total = thirds.reduce((x, y) => x + y, 0);
      if (total !== shares) return toast(`The three parts add up to ${shareCount(total)}, not ${shareCount(shares)}.`);
    }
    const rec = { kind: d.kind, start, shares, thirds, note: d.note.trim().slice(0, 120) };
    if (a) Object.assign(a, rec); else state.shares.awards.push({ id: uid(), ...rec });
    closeModal(); commit();
  };
  if (a) $('#del').onclick = () => { state.shares.awards = state.shares.awards.filter(x => x.id !== a.id); closeModal(); commit(); toast('Award deleted.', { label: 'Undo', fn: undo }); };
}

function sharePaymentModal(id) {
  const x = id ? state.shares.payments.find(p => p.id === id) : null;
  const v = x || { date: today(), kind: 'yearly', amount: '', note: '' };
  openModal({
    title: x ? `${shareLabel(x.kind)}, ${dateLabel(x.date)}` : 'Add a past payment',
    body: `<form id="f" class="form-grid">
      <label class="field"><span>Date paid</span><input type="date" name="date" value="${esc(v.date)}"></label>
      <label class="field"><span>Kind</span><select name="kind">${shareKindOptions(v.kind)}</select></label>
      <label class="field"><span>Amount before tax</span><input name="amount" inputmode="decimal" value="${esc(v.amount)}" autocomplete="off"></label>
      <label class="field"><span>Note</span><input name="note" value="${esc(v.note || '')}" placeholder="Optional" autocomplete="off"></label>
    </form>`,
    actions: saveRow(x, 'Add payment'),
  });
  $('#save').onclick = () => {
    const d = formData($('#f')), amt = parseAmount(d.amount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return toast('Pick the date it was paid.');
    if (!(Number.isFinite(amt) && amt > 0)) return toast('Type the amount, above $0.');
    const rec = { date: d.date, kind: d.kind, amount: round2(amt), note: d.note.trim().slice(0, 120) };
    if (x) Object.assign(x, rec); else state.shares.payments.push({ id: uid(), ...rec });
    closeModal(); commit();
  };
  if (x) $('#del').onclick = () => { state.shares.payments = state.shares.payments.filter(p => p.id !== x.id); closeModal(); commit(); toast('Payment deleted.', { label: 'Undo', fn: undo }); };
}

function shareEarningsModal(year) {
  year = Math.round(Number(year));
  const e = state.shares.earnings?.[year], whole = plainObj(e), q = Array.isArray(e) ? e : [];
  const val = n => (numOrNull(n) == null ? '' : esc(String(n)));
  openModal({
    title: `What each share earned in ${year}`,
    body: `<form id="f" class="form-grid">
      <label class="field wide"><span>Type it as</span><select name="how"><option value="q" ${whole ? '' : 'selected'}>Each quarter</option><option value="year" ${whole ? 'selected' : ''}>The whole year</option></select></label>
      ${['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'].map((l, i) => `<label class="field eps-q"><span>${l}</span><input name="q${i + 1}" inputmode="decimal" value="${val(q[i])}" autocomplete="off"></label>`).join('')}
      <label class="field wide eps-y"><span>For the year</span><input name="year" inputmode="decimal" value="${whole ? val(e.year) : ''}" autocomplete="off"></label>
      <p class="muted small wide">Leave a quarter blank until it’s out; Ọrọ̀ uses your guess for it.</p>
    </form>`,
    actions: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="save">Save</button>',
  });
  const f = $('#f'), sync = () => { const y = f.elements.how.value === 'year'; $$('.eps-q', f).forEach(el => { el.hidden = y; }); $('.eps-y', f).hidden = !y; };
  f.elements.how.onchange = sync; sync();
  $('#save').onclick = () => {
    const d = formData(f), read = raw => { const t = String(raw ?? '').trim(); if (t === '') return null; const v = parseAmount(t); return Number.isFinite(v) ? v : NaN; };
    let next;
    if (d.how === 'year') { const v = read(d.year); if (Number.isNaN(v)) return toast('Type a number, like 7 or 7.50.'); next = v == null ? undefined : { year: v }; }
    else { const qs = [1, 2, 3, 4].map(i => read(d[`q${i}`])); if (qs.some(Number.isNaN)) return toast('Type a number, like 1.75.'); next = qs.every(v => v == null) ? undefined : qs; }
    if (next === undefined) delete state.shares.earnings[year]; else state.shares.earnings[year] = next;
    closeModal(); commit();
  };
}

function shareCountModal() {
  const fmt = n => String(Math.round(n * 10000) / 10000);
  const say = m => (!Number.isFinite(m) ? 'Type how many new shares each old one became, like 3, or 1/2 if two became one.'
    : m >= 1 ? `Every award’s shares ×${fmt(m)}; what each share earns ÷${fmt(m)}. What could be paid stays the same.`
      : `Every award’s shares ÷${fmt(1 / m)}; what each share earns ×${fmt(1 / m)}. What could be paid stays the same.`);
  openModal({
    title: 'Share count changed',
    body: `<form id="f" class="form-grid"><label class="field wide"><span>Each old share became</span><input name="mult" inputmode="decimal" placeholder="e.g. 3" autocomplete="off"></label>
      <p class="wide small" id="mult-say">${esc(say(NaN))}</p></form>`,
    actions: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="save">Change them</button>',
  });
  const inp = $('#f').elements.mult; inp.addEventListener('input', () => { $('#mult-say').textContent = say(parseMultiplier(inp.value)); });
  $('#save').onclick = () => {
    const m = parseMultiplier(inp.value);
    if (!Number.isFinite(m) || m === 1) return toast('Type how many new shares each old one became, like 3.');
    applyShareCount(state.shares, m); closeModal(); commit();
    toast('Share counts changed.', { label: 'Undo', fn: undo });
  };
}

const SHARE_LIST_EXAMPLE = `Name, yearly, Alpha
Award, yearly, 2024, 300
Award, thirds, 2024, 100, 100, 100
Earned, 2024, 1.25, 1.25, 1.50, 1.25
Earned, 2023, 4.75
Paid, 2025-03-10, yearly, 1575.00`;
function shareListModal() {
  openModal({
    title: 'Add from a list', wide: true,
    body: `<p>Paste your awards, what each share earned and the payments you’ve had, or open them as a file. You’ll see what was read before anything is added.</p>
      <label class="field"><span>Your list</span><textarea id="sl-text" rows="7" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${esc(SHARE_LIST_EXAMPLE)}"></textarea></label>
      <label class="btn small">Open a file<input type="file" id="sl-file" accept=".txt,.csv,text/plain,text/csv" hidden></label>
      <details class="share-list-how"><summary>How to write a list</summary><pre>${esc(SHARE_LIST_EXAMPLE)}</pre>
        <p class="muted small">One line each. The kinds are yearly, thirds and at the end. Use today’s share counts for every award. Payments are before tax.</p></details>
      <div id="sl-say" aria-live="polite"></div>`,
    actions: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="save" disabled>Add them</button>',
  });
  const box = $('#sl-text'), save = $('#save'), S = () => state.shares;
  let plan = null;
  const few = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const parts = add => [add.awards.length && few(add.awards.length, 'award', 'awards'), Object.keys(add.earnings).length && `${few(Object.keys(add.earnings).length, 'year', 'years')} of what each share earned`,
    add.payments.length && few(add.payments.length, 'payment', 'payments'), Object.keys(add.names).length && few(Object.keys(add.names).length, 'name', 'names')].filter(Boolean);
  const show = () => {
    const list = parseShareList(box.value, S()); plan = planShareList(list, S());
    const { add, kept, named } = plan, name = k => esc(shareLabel(k, named));
    save.disabled = !plan.any;
    const lines = (title, xs) => (xs.length ? `<h3>${title}</h3><ul class="share-list-lines">${xs.map(([l, r]) => `<li><span>${l}</span><span class="num">${r}</span></li>`).join('')}</ul>` : '');
    const eps = e => (Array.isArray(e) ? e.filter(v => v != null).map(v => money(v)).join(', ') : money(e.year));
    $('#sl-say').innerHTML = !box.value.trim() ? '' : `${list.problems.length ? `<div class="notice small"><p>${few(list.problems.length, 'line', 'lines')} couldn’t be read, so ${list.problems.length === 1 ? 'it won’t' : 'they won’t'} be added:</p><ul>${list.problems.map(p => `<li>Line ${p.n}, “${esc(p.raw.slice(0, 80))}”. ${p.why}</li>`).join('')}</ul></div>` : ''}
      ${plan.any ? `<p><strong>Ready to add:</strong> ${parts(add).join(', ')}.</p>` : list.problems.length && !kept.length ? '' : '<p>Nothing new here to add.</p>'}
      ${kept.length ? `<p class="muted small">Already in Ọrọ̀ and left as ${kept.length === 1 ? 'it is' : 'they are'}: ${esc(kept.join('; '))}.</p>` : ''}
      ${lines('Payments, before tax', [...add.payments].sort((a, b) => b.date.localeCompare(a.date)).map(p => [`${dateLabel(p.date, true)}, ${name(p.kind)}`, money(p.amount)]).concat(add.payments.length > 1 ? [['<strong>All of them</strong>', `<strong>${money(sum(add.payments.map(p => p.amount)))}</strong>`]] : []))}
      ${lines('Awards', [...add.awards].sort((a, b) => b.start - a.start).map(a => [`${name(a.kind)} ${a.start}`, shareSharesText(a)]))}
      ${lines('What each share earned', Object.keys(add.earnings).sort().reverse().map(y => [y, eps(add.earnings[y])]))}
      ${lines('Names', Object.entries(add.names).map(([k, v]) => [esc(SHARE_DEFAULT_LABELS[k]), esc(v)]))}`;
  };
  const showRead = () => { show(); box.scrollTop = 0; if (isTouch()) box.blur(); $('#sl-say').scrollIntoView({ block: 'start' }); };   // a whole list at once: straight to what was read
  box.addEventListener('input', e => (e.inputType === 'insertFromPaste' ? showRead() : show()));
  $('#sl-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { box.value = await f.text(); showRead(); } catch (err) { toast('That file couldn’t be opened.'); }
    e.target.value = '';
  };
  save.onclick = () => {
    show();   // once more against what's there now, in case another device's changes came in meanwhile
    if (!plan.any) return;
    const said = parts(plan.add).join(', ');
    applyShareList(plan, S()); closeModal(); commit();
    toast(`Added ${said}.`, { label: 'Undo', fn: undo });
  };
}
