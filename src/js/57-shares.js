/* ================= Shares: what work share awards could pay, the next three years =================
   The numbers come from 24-shares.js. Nothing here is counted in net worth, retirement or goals: these are payments
   that may come, and the page says so. */
const SHARE_NOT_GUARANTEED = 'Not guaranteed. Payments depend on the company’s results and on staying employed; future awards may not come.';
const SHARE_COLORS = { yearly: 'var(--c1)', thirds: 'var(--c2)', atEnd: 'var(--c3)' };
const shareYearsList = ys => (ys.length < 2 ? String(ys[0] ?? '') : `${ys.slice(0, -1).join(', ')} or ${ys[ys.length - 1]}`);

/* A typed box on the Shares page: `path` is a dotted path under state.shares. Returns false for junk (nothing changes). */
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
  if (last === 'hopedFrom') { if (v < 2000 || v > 2100) return false; o[last] = Math.round(v); return true; }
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
  if (!S.awards.length) return head + emptyState('No awards yet', 'Add each award you hold: its kind, the year it starts and how many shares. Then type what you think each share will earn, and Ọrọ̀ works out what could come in each year.', '<button class="btn primary" data-act="add-share-award">Add an award</button>') + shareGuessesPanel(S, now);
  return head + shareAheadBody(S, now, p.y === '6' ? 6 : 3) + shareGuessesPanel(S, now) + shareHowItWorks(S);
};

function shareAheadBody(S, now, span) {
  const win = shareWindow(S, now), rate = shareTaxRate(S, yearOfISO(now)), hoped = S.guess.hoped !== false;
  const years = Array.from({ length: span }, (_, i) => win[0] + i);
  const Y = Object.fromEntries([win[0] - 1, ...years].map(y => [y, shareYear(y, S, now, rate)]));
  const drops = shareDrops(S, now, rate), gaps = shareGaps(S, now), m0 = n => money(n, { cents: false });
  const card = y => {
    const c = Y[y], change = round2(c.net - Y[y - 1].net), drop = drops.find(d => d.year === y);
    return `<article class="kpi share-year${drop ? ' dip' : ''}">
      <span class="kpi-label">${y}</span>
      <span class="kpi-value num">${m0(c.net)}</span>
      <span class="share-sub muted">after tax, ${m0(c.total)} before</span>
      <dl class="share-split"><div><dt>From awards you hold</dt><dd class="num">${m0(c.heldNet)}</dd></div>${hoped ? `<div><dt>If awards continue</dt><dd class="num">${m0(c.hopedNet)}</dd></div>` : ''}</dl>
      <p class="share-change">${Math.abs(change) < 0.5 ? `Same as ${y - 1}` : `${m0(Math.abs(change))} ${change < 0 ? 'less' : 'more'} than ${y - 1}`}</p>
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
      tip: i => { const c = Y[years[i]]; return `<strong>${years[i]}</strong><br>Before tax ${m0(c.total)}<br>After tax ${m0(c.net)}${hoped && c.hoped ? `<br><span class="muted">If awards continue ${m0(c.hoped)}</span>` : ''}`; } }) : ''}
    <p class="legend">${series.map(s => `<span><i class="${s.soft ? 'soft' : ''}" style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</p>
    <div class="scroll-table"><table class="ledger compact share-table"><thead><tr><th></th>${years.map(y => `<th class="num">${y}</th>`).join('')}</tr></thead><tbody>
      ${row('March', c => c.march)}${row('June', c => c.june)}${row('Before tax', c => c.total, 'total')}${row(`Tax (${pct(rate, 1)})`, c => -c.tax)}${row('After tax', c => c.net, 'total')}
    </tbody></table></div>
  </section>`;
}

function shareGuessesPanel(S, now) {
  const g = S.guess, win = shareWindow(S, now), from = hopedFrom(S, now), rateTaxes = (() => { const t = g.taxRate; g.taxRate = null; const r = shareTaxRate(S, yearOfISO(now)); g.taxRate = t; return r; })();
  const val = v => (v === null || v === undefined ? '' : esc(String(v)));
  const box = (path, label, v, ph, help = '', mode = 'decimal') => `<label class="field"><span>${label}</span><input data-share="${path}" inputmode="${mode}" value="${val(v)}" placeholder="${esc(String(ph ?? ''))}">${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  const eps = y => { const e = shareEPS(y, S); return e.quarters && !e.whole ? `${money(e.earned)} earned so far, the rest your guess` : ''; };
  const hopeYears = [from, from + 1, from + 2];
  return `<section class="panel share-guesses">
    <header class="panel-head"><h2>Your guesses</h2><span class="muted small">Change any of these to see what it does</span></header>
    <div class="form-grid four">
      ${box('guess.perShare', 'What each share earns in a year', g.perShare, 'e.g. 7', 'Your guess for any year with nothing published')}
      ${win.map(y => box(`guess.byYear.${y}`, `In ${y}`, g.byYear?.[y], shareGuess(y, S) || '', eps(y))).join('')}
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

/* The Awards, Past payments and What each share earns tabs. */
function shareTabBody(tab, S, now) { return `<p class="muted">${tab === 'awards' ? 'Your awards' : tab === 'past' ? 'Past payments' : 'What each share earns'} will show here.</p>`; }
