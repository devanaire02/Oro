/* ================= Work share awards: the three kinds and what they could pay =================
   Plain names only: a kind is `yearly` (pays each year of its three), `thirds` (vests a third each year, paid each
   June with what it earned since the start) or `atEnd` (pays once after its two years). The household types its own
   names for them (state.shares.labels); these defaults show until it does. */
const SHARE_KINDS = ['yearly', 'thirds', 'atEnd'];
const SHARE_DEFAULT_LABELS = { yearly: 'Paid every year', thirds: 'Vests in thirds', atEnd: 'Paid at the end' };
function shareLabel(kind, S = state.shares) { return String(S?.labels?.[kind] || '').trim() || SHARE_DEFAULT_LABELS[kind] || kind; }

/* The rules, for an award starting Jan 1 of year Y with N shares, where E(y) is what each share earns in year y:
   - yearly: a March payment in Y+1, Y+2 and Y+3 of N × E(the year before)
   - thirds (t0, t1, t2): a third vests each Dec 31 of Y, Y+1, Y+2. June of y+1 pays the thirds already vested E(y),
     and the third vesting that Dec 31 everything since Y; then the June add-on (about 1%) on the whole payment
   - atEnd: one March payment in Y+2 of N × (E(Y) + E(Y+1))
   Good and bad years net out inside one payment; a payment is never below $0 and a shortfall isn't carried. */
const shareNum = v => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
const yearOfISO = iso => +String(iso).slice(0, 4);
function splitThirds(n) { n = Math.max(0, Math.round(Number(n) || 0)); const b = Math.floor(n / 3); return [n - 2 * b, b, b]; }
function shareGuess(year, S) { return shareNum(S.guess?.byYear?.[year]) ?? shareNum(S.guess?.perShare) ?? 0; }
/* What each share earns in a year: a whole-year figure, or the quarters published so far plus the guess for the rest. */
function shareEPS(year, S) {
  const e = S.earnings?.[year], guess = shareGuess(year, S);
  if (plainObj(e) && shareNum(e.year) != null) { const v = shareNum(e.year); return { value: v, earned: v, quarters: 4, estimated: 0, whole: true }; }
  if (Array.isArray(e)) {
    const nums = e.slice(0, 4).map(shareNum).filter(x => x != null), earned = nums.reduce((a, b) => a + b, 0), estimated = (guess / 4) * (4 - nums.length);
    return { value: earned + estimated, earned, quarters: nums.length, estimated, whole: nums.length === 4 };
  }
  return { value: guess, earned: 0, quarters: 0, estimated: guess, whole: false };
}
function awardPayments(a, S) {
  const Y = shareNum(a.start) == null ? NaN : Math.round(Number(a.start)), out = [], g = S.guess || {}, pd = { march: '03-10', june: '06-12', ...(g.payDays || {}) }, N = Number(a.shares) || 0;
  if (!Number.isFinite(Y)) return out;
  const E = y => shareEPS(y, S).value;
  const pay = (year, month, amt) => out.push({ date: `${year}-${pd[month]}`, year, month, kind: a.kind, awardId: a.id, hoped: !!a.hoped, amount: round2(Math.max(0, amt)) });
  if (a.kind === 'yearly') for (let y = Y; y <= Y + 2; y++) pay(y + 1, 'march', N * E(y));
  else if (a.kind === 'atEnd') pay(Y + 2, 'march', N * (E(Y) + E(Y + 1)));
  else if (a.kind === 'thirds') {
    const t = Array.isArray(a.thirds) && a.thirds.length === 3 ? a.thirds.map(x => Number(x) || 0) : splitThirds(N), up = 1 + (shareNum(g.juneInterest) ?? 0) / 100;
    let since = 0;
    for (let k = 0; k <= 2; k++) {
      const y = Y + k; since += E(y);
      let amt = t[k] * since;
      for (let j = 0; j < k; j++) amt += t[j] * E(y);
      pay(y + 1, 'june', Math.max(0, amt) * up);
    }
  }
  return out;
}
/* The newest award year typed (an award told about counts, even before it starts); every year up to it is known. */
function knownThrough(S) { const ys = (S.awards || []).map(a => shareNum(a.start)).filter(v => v != null); return ys.length ? Math.max(...ys) : null; }
function hopedFirst(S, now) { const kt = knownThrough(S); return Math.max(kt == null ? -Infinity : kt + 1, yearOfISO(now) + 1); }   // never a year whose awards are already known
function hopedFrom(S, now) { const first = hopedFirst(S, now), typed = shareNum(S.guess?.hopedFrom); return typed != null ? Math.max(first, Math.round(typed)) : first; }
function hopedShares(S, year, kind) { const f = S.guess?.future || {}; return Math.max(0, Math.round(shareNum(f.byYear?.[year]?.[kind]) ?? shareNum(f.default?.[kind]) ?? 0)); }
function hopedAwards(S, now, toYear) {
  if (S.guess?.hoped === false) return [];
  const out = [];
  for (let y = hopedFrom(S, now); y <= toYear; y++) for (const kind of SHARE_KINDS) {
    const n = hopedShares(S, y, kind);
    if (n > 0) out.push({ id: `hope-${y}-${kind}`, kind, start: y, shares: n, thirds: kind === 'thirds' ? splitThirds(n) : null, hoped: true });
  }
  return out;
}
function sharePayments(S, now, { toYear = shareWindow(S, now)[2], hoped = S.guess?.hoped !== false } = {}) {
  const held = (S.awards || []).flatMap(a => awardPayments(a, S));
  const hope = hoped ? hopedAwards(S, now, toYear).flatMap(a => awardPayments(a, S)) : [];
  return [...held, ...hope].sort((a, b) => a.date.localeCompare(b.date));
}
/* The next three years: this year and the next two while a payment of this year is still to come, else from next year. */
function shareWindow(S, now) {
  const Y = yearOfISO(now), june = `${Y}-${S.guess?.payDays?.june || '06-12'}`, y0 = now < june ? Y : Y + 1;
  return [y0, y0 + 1, y0 + 2];
}
/* One calendar year's payments (hoped-for awards through the year before, the last that can pay in it), and after `after`. */
function shareYear(year, S, now, rate, { after } = {}) {
  const ps = sharePayments(S, now, { toYear: year - 1 }).filter(p => p.year === year && (!after || p.date > after));
  const add = f => round2(ps.filter(f).reduce((a, p) => a + p.amount, 0));
  const held = add(p => !p.hoped), hoped = add(p => p.hoped), total = round2(held + hoped);
  const heldNet = round2(held * (1 - rate)), hopedNet = round2(hoped * (1 - rate)), net = round2(heldNet + hopedNet);
  return { year, march: add(p => p.month === 'march'), june: add(p => p.month === 'june'), held, hoped, total, tax: round2(total - net), net, heldNet, hopedNet,
    byKind: Object.fromEntries(SHARE_KINDS.map(k => [k, add(p => p.kind === k)])) };
}
/* A kind counts for gaps only if it's one he gets: held in the last three known years, or expected (a default above 0).
   Known gaps: a known year with no award of that kind. Hoped-for gaps: a hoped-for year set to none. */
function shareGaps(S, now) {
  const kt = knownThrough(S), awards = S.awards || [], out = [];
  const gets = SHARE_KINDS.filter(k => hopedShares(S, null, k) > 0 || (kt != null && awards.some(a => a.kind === k && a.start >= kt - 2 && a.start <= kt)));
  if (kt != null) {
    const first = Math.max(kt - 2, Math.min(...awards.map(a => shareNum(a.start)).filter(v => v != null)));
    for (let y = first; y <= kt; y++) for (const k of gets) if (!awards.some(a => a.kind === k && Number(a.start) === y)) out.push({ year: y, kind: k, known: true });
  }
  if (S.guess?.hoped !== false) { const from = hopedFrom(S, now); for (let y = from; y <= from + 2; y++) for (const k of gets) if (!hopedShares(S, y, k)) out.push({ year: y, kind: k, known: false }); }
  return out;
}
/* Window years that come in below the year before, with the gaps whose payments would have landed in them. */
function shareDrops(S, now, rate) {
  const gaps = shareGaps(S, now), out = [];
  for (const y of shareWindow(S, now)) {
    const change = round2(shareYear(y, S, now, rate).net - shareYear(y - 1, S, now, rate).net);
    if (change < 0) out.push({ year: y, change, causes: gaps.filter(g => (g.kind === 'atEnd' ? g.year === y - 2 : g.year >= y - 3 && g.year <= y - 1)).map(g => ({ year: g.year, kind: g.kind })) });
  }
  return out;
}
/* "Share count changed": 3, ×3, x3, 7/6 or 1.5. */
function parseMultiplier(text) {
  const t = String(text ?? '').trim().replace(/^[×xX*]\s*/, ''), m = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(t);
  const v = m ? Number(m[1]) / Number(m[2]) : /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(v) && v > 0 ? v : NaN;
}
/* Every share becomes m shares: held awards (each third rounded to whole shares) and future-award counts × m; every
   figure for what a share earns ÷ m. Typed past payments are dollars and stay as they are. */
function applyShareCount(S, m) {
  for (const a of S.awards || []) {
    if (Array.isArray(a.thirds) && a.thirds.length === 3) { a.thirds = a.thirds.map(t => Math.round((Number(t) || 0) * m)); a.shares = a.thirds.reduce((x, y) => x + y, 0); }
    else a.shares = Math.round((Number(a.shares) || 0) * m);
  }
  const f = S.guess.future, times = row => { for (const k of SHARE_KINDS) if (shareNum(row?.[k]) != null) row[k] = Math.round(Number(row[k]) * m); };
  times(f.default); Object.values(f.byYear || {}).forEach(times);
  const div = v => (shareNum(v) != null ? Number(v) / m : v);
  for (const [y, e] of Object.entries(S.earnings || {})) S.earnings[y] = Array.isArray(e) ? e.map(div) : plainObj(e) ? { ...e, year: div(e.year) } : e;
  S.guess.perShare = div(S.guess.perShare);
  for (const y of Object.keys(S.guess.byYear || {})) S.guess.byYear[y] = div(S.guess.byYear[y]);
}
/* The rate taken off future share payments: the one typed on the Shares page, else this person's top rate on Taxes,
   else the usual flat withholding on bonuses (22% federal, Illinois, Social Security and Medicare). */
function shareTaxRate(S = state.shares, year = new Date().getFullYear()) {
  const typed = shareNum(S?.guess?.taxRate);
  if (typed != null) return typed / 100;
  const y0 = Math.min(year, new Date().getFullYear());
  for (const y of [y0, y0 - 1]) {   // this year's pay on Taxes (typed or from stubs), else last year's; a year with no pay would give Social Security and Medicare alone
    try { const e = taxEstimate(y); if (e.H?.entered && e.top.all > 0) return e.top.all; } catch (e) { /* no tax figures yet */ }
  }
  return BONUS_FED_WH + IL_RATE + 0.0765;
}

/* Expected payments from awards held, after tax, for the 90-day forecast, coming up and the bill calendar. Nothing
   unless the switch on Shares is on; under the whose-money menu, only when the shares' owner is in it. */
function shareCashEvents(from, to, useLens = false) {
  const S = state.shares;
  if (!S?.cash?.inForecast || (useLens && !inLens(S.owner))) return [];
  return (S.awards || []).flatMap(a => awardPayments(a, S)).filter(p => p.date >= from && p.date <= to && p.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(p => ({ date: p.date, amount: round2(p.amount * (1 - shareTaxRate(S, p.year))), name: `${shareLabel(p.kind, S)} (estimate)`, id: `share-${p.awardId}-${p.date}`, share: true }));
}
