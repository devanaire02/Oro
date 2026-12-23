/* ================= Cash flow › Year by year (the numbers are in 24-yearly.js) ================= */
const YEARLY_COLORS = { actual: 'var(--c6)', income: 'var(--c1)', bonus: 'var(--c5)', held: 'var(--c2)', hoped: 'var(--c2)', out: 'var(--c4)' };

/* A box or switch in the panel: `path` is a dotted path under state.yearly. Returns false for junk (nothing changes). */
function setYearlyPath(path, el) {
  const keys = path.split('.'), last = keys.pop();
  let o = state.yearly;
  for (const k of keys) { if (!plainObj(o[k])) o[k] = {}; o = o[k]; }
  if (el.type === 'checkbox') { o[last] = el.checked; return true; }
  const raw = String(el.value ?? '').trim();
  if (path === 'bonus.month') { const m = Math.round(Number(raw)); if (!(m >= 1 && m <= 12)) return false; o[last] = m; return true; }
  if (raw === '') { if (keys.includes('byYear')) delete o[last]; else o[last] = null; return true; }
  const v = parseAmount(raw);
  if (!Number.isFinite(v) || v < 0) return false;
  o[last] = round2(v);
  return true;
}

function yearByYearPanel() {
  const now = today(), cur = yearOfISO(now), Y = state.yearly, S = state.shares, R = yearByYear(now), m0 = n => money(n, { cents: false });
  const owner = inLens(S.owner), ownerName = memberName(S.owner), rate = shareTaxRate(S, R.ahead[0]?.year ?? cur);
  const cols = [...R.past.map(p => ({ year: p.year, past: p })), ...R.ahead.map(a => ({ year: a.year, ahead: a }))];
  const head = c => `${c.year}${c.past?.partial ? `<div class="muted small">${c.year === cur ? 'so far' : 'part of the year'}</div>` : c.ahead?.actual ? '<div class="muted small">so far, then the rest</div>' : ''}`;
  const cell = (c, f) => { const v = f(c); return `<td class="num${c.past ? ' hide-sm' : ''}">${v == null ? '' : money(v)}</td>`; };
  const row = (label, f, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th>${cols.map(c => cell(c, f)).join('')}</tr>`;
  const anyShares = R.past.some(p => p.shares > 0);
  const series = [
    { name: 'Money in', values: cols.map(c => c.past ? c.past.income : c.ahead.actual?.income || 0), color: YEARLY_COLORS.actual },
    { name: 'Pay', values: cols.map(c => c.ahead?.layers.income || 0), color: YEARLY_COLORS.income },
    { name: 'Bonus', values: cols.map(c => c.ahead?.layers.bonus || 0), color: YEARLY_COLORS.bonus },
    { name: 'Shares you hold', values: cols.map(c => c.ahead?.layers.held || 0), color: YEARLY_COLORS.held },
    { name: 'If awards continue', values: cols.map(c => c.ahead?.layers.hoped || 0), color: YEARLY_COLORS.hoped, soft: true },
    { name: 'Money out', values: cols.map(c => -(c.past ? c.past.spending : c.ahead.moneyOut)), color: YEARLY_COLORS.out },
  ].filter(x => x.values.some(v => v));
  const recs = state.recurring.filter(r => Number(r.amount) > 0 && recurringInLens(r));
  const base = spendingBase(now), infl = shareNum(state.plan?.inflation) ?? 0;
  const sw = (k, label) => `<label class="check"><input type="checkbox" data-yearly="layers.${k}" ${Y.layers[k] !== false ? 'checked' : ''}> ${label}</label>`;
  const box = (path, label, v, ph, help = '') => `<label class="field"><span>${label}</span><input data-yearly="${path}" inputmode="decimal" value="${v == null ? '' : esc(String(v))}" placeholder="${esc(String(ph ?? ''))}" autocomplete="off">${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  return `<section class="panel yearly-panel">
    <header class="panel-head"><h2>Year by year</h2><span class="muted small">Past years as they happened, then the next three built up in layers</span></header>
    ${chartHost({ type: 'bars', stacked: true, h: 230, label: 'Money in and out, year by year', labels: cols.map(c => String(c.year)), series, zero: true,
      tip: i => { const c = cols[i], inn = c.past ? c.past.income : c.ahead.moneyIn, out = c.past ? c.past.spending : c.ahead.moneyOut; return `<strong>${c.year}</strong><br>In ${m0(inn)}<br>Out ${m0(out)}<br>Left over <span class="${signClass(inn - out)}">${m0(inn - out)}</span>`; } })}
    <p class="legend">${series.map(x => `<span><i class="${x.soft ? 'soft' : ''}" style="background:${x.color}"></i>${esc(x.name)}</span>`).join('')}</p>
    ${R.past.length ? '<p class="muted small sm-note">Past years are in the chart above.</p>' : ''}
    <div class="scroll-table"><table class="ledger compact yearly-table"><thead><tr><th></th>${cols.map(c => `<th class="num${c.past ? ' hide-sm' : ''}">${head(c)}</th>`).join('')}</tr></thead><tbody>
      ${row('Money in', c => c.past ? c.past.income : c.ahead.moneyIn, 'total')}
      ${row('Money out', c => c.past ? c.past.spending : c.ahead.moneyOut)}
      ${row('Left over', c => c.past ? c.past.net : c.ahead.left, 'total')}
      ${anyShares ? row('of which share payments (before tax)', c => (c.past ? c.past.shares : null), 'sub hide-sm') : ''}
      ${R.ahead.some(a => a.actual) ? row('Came in so far', c => c.ahead?.actual ? c.ahead.actual.income : null, 'sub') + row('Went out so far', c => c.ahead?.actual ? c.ahead.actual.spending : null, 'sub') : ''}
      ${row('Pay (scheduled)', c => c.ahead ? c.ahead.layers.income : null, 'sub')}
      ${row('Bonus, after tax', c => c.ahead ? c.ahead.layers.bonus : null, 'sub')}
      ${row('Shares you hold, after tax', c => c.ahead ? c.ahead.layers.held : null, 'sub')}
      ${row('If awards continue, after tax', c => c.ahead ? c.ahead.layers.hoped : null, 'sub')}
      ${row('Spending (projected)', c => c.ahead ? c.ahead.layers.spending : null, 'sub')}
    </tbody></table></div>
    ${R.drops.map(d => `<p class="share-gap"><strong>${d.year}:</strong> ${m0(-d.change)} less left over than ${d.year - 1}.</p>`).join('')}
    ${!owner ? `<p class="muted small">The bonus and share payments are ${esc(ownerName)}’s, so this whose-money choice leaves them out.</p>` : `<p class="muted small">${esc(SHARE_NOT_GUARANTEED)}</p>`}
    <div class="yearly-switches"><span class="muted small">Count</span>${sw('income', 'Pay')}${sw('bonus', 'Bonus')}${sw('held', 'Shares you hold')}${sw('hoped', 'If awards continue')}${sw('spending', 'Spending')}</div>
    <div class="yearly-settings"><h3 class="yearly-settings-head">What goes into the next three years</h3>
      <h4>Scheduled money in</h4>
      ${recs.length ? `<p class="muted small">Each is counted for a whole year, kept flat. Untick one that is really a bonus or share payment, so it isn’t counted twice.</p>
        ${recs.map(r => `<label class="check"><input type="checkbox" data-yearly-skip="${esc(r.id)}" ${Y.skip[r.id] ? '' : 'checked'}> ${esc(r.name)}, ${money(r.amount)} ${esc((FREQS[r.freq] || '').toLowerCase())}</label>`).join('')}`
        : '<p class="muted small">Add your paychecks as bills and paychecks above to count them here.</p>'}
      <h4>Bonus</h4>
      <div class="form-grid four">
        ${box('bonus.amount', 'Each year, before tax', Y.bonus.amount, 'e.g. 10,000')}
        <label class="field"><span>Paid in</span><select data-yearly="bonus.month">${MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === (Number(Y.bonus.month) || 12) ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
        ${R.ahead.map(a => box(`bonus.byYear.${a.year}`, `In ${a.year}`, Y.bonus.byYear?.[a.year], Y.bonus.amount ?? '')).join('')}
      </div>
      <p class="muted small">Counted for ${esc(ownerName)}, with ${pct(rate, 1)} tax taken off (the rate on Shares).</p>
      <h4>Spending</h4>
      <div class="form-grid four">${box('spending', 'Money out each year', Y.spending, Math.round(base), `Blank uses the last 12 months (${m0(base)}), up ${infl}% a year`)}</div>
    </div>
  </section>`;
}

/* Beside Cash flow's forecast while expected share payments are counted in it (the switch on Shares). */
function shareForecastNote() {
  if (!state.shares?.cash?.inForecast) return '';
  return `<p class="notice small share-fc-note">Expected share payments from awards you hold are counted here, after tax (<a href="#/shares">Shares</a>). If share payments are already set up as repeating money in, turn those off or delete them, or they’ll count twice.</p>`;
}
