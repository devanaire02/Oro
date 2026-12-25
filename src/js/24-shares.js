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
function splitThirds(n) { n = Math.max(0, Math.round(Number(n) || 0)); const b = Math.floor(n / 3); return [n - 2 * b, b, b]; }
function shareGuess(year, S) { return numOrNull(S.guess?.byYear?.[year]) ?? numOrNull(S.guess?.perShare) ?? 0; }
/* What each share earns in a year: a whole-year figure, or the quarters published so far plus the guess for the rest. */
function shareEPS(year, S) {
  const e = S.earnings?.[year], guess = shareGuess(year, S);
  if (plainObj(e) && numOrNull(e.year) != null) { const v = numOrNull(e.year); return { value: v, earned: v, quarters: 4, estimated: 0, whole: true }; }
  if (Array.isArray(e)) {
    const nums = e.slice(0, 4).map(numOrNull).filter(x => x != null), earned = nums.reduce((a, b) => a + b, 0), estimated = (guess / 4) * (4 - nums.length);
    return { value: earned + estimated, earned, quarters: nums.length, estimated, whole: nums.length === 4 };
  }
  return { value: guess, earned: 0, quarters: 0, estimated: guess, whole: false };
}
function awardPayments(a, S) {
  const Y = numOrNull(a.start) == null ? NaN : Math.round(Number(a.start)), out = [], g = S.guess || {}, pd = { march: '03-10', june: '06-12', ...(g.payDays || {}) }, N = Number(a.shares) || 0;
  if (!Number.isFinite(Y)) return out;
  const E = y => shareEPS(y, S).value;
  const pay = (year, month, amt) => out.push({ date: `${year}-${pd[month]}`, year, month, kind: a.kind, awardId: a.id, hoped: !!a.hoped, amount: round2(Math.max(0, amt)) });
  if (a.kind === 'yearly') for (let y = Y; y <= Y + 2; y++) pay(y + 1, 'march', N * E(y));
  else if (a.kind === 'atEnd') pay(Y + 2, 'march', N * (E(Y) + E(Y + 1)));
  else if (a.kind === 'thirds') {
    const t = Array.isArray(a.thirds) && a.thirds.length === 3 ? a.thirds.map(x => Number(x) || 0) : splitThirds(N), up = 1 + (numOrNull(g.juneInterest) ?? 0) / 100;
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
function knownThrough(S) { const ys = (S.awards || []).map(a => numOrNull(a.start)).filter(v => v != null); return ys.length ? Math.max(...ys) : null; }
function hopedFirst(S, now) { const kt = knownThrough(S); return Math.max(kt == null ? -Infinity : kt + 1, yearOf(now) + 1); }   // never a year whose awards are already known
function hopedFrom(S, now) { const first = hopedFirst(S, now), typed = numOrNull(S.guess?.hopedFrom); return typed != null ? Math.max(first, Math.round(typed)) : first; }
function hopedShares(S, year, kind) { const f = S.guess?.future || {}; return Math.max(0, Math.round(numOrNull(f.byYear?.[year]?.[kind]) ?? numOrNull(f.default?.[kind]) ?? 0)); }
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
  const Y = yearOf(now), june = `${Y}-${S.guess?.payDays?.june || '06-12'}`, y0 = now < june ? Y : Y + 1;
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
    const first = Math.max(kt - 2, Math.min(...awards.map(a => numOrNull(a.start)).filter(v => v != null)));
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
  const f = S.guess.future, times = row => { for (const k of SHARE_KINDS) if (numOrNull(row?.[k]) != null) row[k] = Math.round(Number(row[k]) * m); };
  times(f.default); Object.values(f.byYear || {}).forEach(times);
  const div = v => (numOrNull(v) != null ? Number(v) / m : v);
  for (const [y, e] of Object.entries(S.earnings || {})) S.earnings[y] = Array.isArray(e) ? e.map(div) : plainObj(e) ? { ...e, year: div(e.year) } : e;
  S.guess.perShare = div(S.guess.perShare);
  for (const y of Object.keys(S.guess.byYear || {})) S.guess.byYear[y] = div(S.guess.byYear[y]);
}
/* ---------- a list of awards, what each share earned and past payments, pasted or opened as a file ----------
   One line each, starting Name, Award, Earned or Paid, with commas, tabs or semicolons between the parts:
     Name, yearly, Alpha                     the household's own name for a kind
     Award, yearly, 2024, 300, a note        kind, the year it starts, shares (thirds can give its three parts)
     Earned, 2024, 5.25                      the whole year, or two to four quarters (a dash for one not out)
     Paid, 2025-03-10, yearly, 1575.00       date paid, kind, amount before tax, a note
   Reading it changes nothing: planShareList says what would be added, applyShareList adds it. */
const SHARE_LIST_WORDS = { yearly: ['yearly', 'every year'], thirds: ['thirds', 'in thirds'], atEnd: ['atend', 'at the end', 'end'] };
function shareListCells(line) {
  const gap = /^[^,;\t]*([,;\t])/.exec(line)?.[1];   // whichever comes after the first word; the others can be part of a note
  const cells = line.split(gap === '\t' ? /\t/ : gap === ';' ? /;/ : /,(?!\d{3}(?!\d))/).map(c => c.trim().replace(/^"(.*)"$/, '$1').trim());   // the comma in 1,200 is not a gap
  while (cells.length && cells[cells.length - 1] === '') cells.pop();   // a spreadsheet pads short rows
  return cells;
}
function parseShareList(text, S) {
  const out = { names: {}, awards: [], earnings: {}, payments: [], problems: [] }, low = v => String(v ?? '').trim().toLowerCase();
  const rows = String(text ?? '').split(/\r\n?|\n/).map((raw, i) => ({ n: i + 1, raw: raw.trim() })).filter(r => r.raw && !r.raw.startsWith('#')).map(r => ({ ...r, cells: shareListCells(r.raw) }));
  const kindOf = v => SHARE_KINDS.find(k => [k, SHARE_DEFAULT_LABELS[k], S?.labels?.[k], out.names[k], ...SHARE_LIST_WORDS[k]].some(w => low(w) && low(w) === low(v)));
  const count = v => { const n = parseAmount(v); return Number.isFinite(n) && n > 0 && n === Math.round(n) ? n : NaN; };
  const year = v => (/^(19|20)\d\d$/.test(String(v ?? '').trim()) && Number(v) >= 2000 ? Number(v) : NaN);
  const note = cells => cells.join(', ').slice(0, 120), whichKind = 'Its kind is yearly, thirds or at the end.';
  const read = {
    name: c => {
      const k = kindOf(c[1]), name = String(c[2] || '').slice(0, 40);
      if (!k) return whichKind;
      if (!name) return 'The name is missing.';
      out.names[k] = name;
    },
    award: c => {
      const kind = kindOf(c[1]), start = year(c[2]);
      if (!kind) return whichKind;
      if (!start) return 'The year it starts should look like 2024.';
      const nums = []; let i = 3;
      while (i < c.length && nums.length < (kind === 'thirds' ? 3 : 1) && Number.isFinite(parseAmount(c[i]))) nums.push(count(c[i++]));
      if (!nums.length || nums.some(Number.isNaN)) return 'Shares should be a whole number above 0.';
      if (nums.length === 2) return 'Give all three parts, or one number for the whole award.';
      if (out.awards.some(a => a.kind === kind && a.start === start)) return 'That award is in the list twice.';
      const thirds = kind !== 'thirds' ? null : nums.length === 3 ? nums : splitThirds(nums[0]);
      out.awards.push({ kind, start, shares: thirds ? thirds.reduce((a, b) => a + b, 0) : nums[0], thirds, note: note(c.slice(i)) });
    },
    earned: c => {
      const y = year(c[1]), vals = c.slice(2).map(v => (/^[-–—]?$/.test(v) ? null : parseAmount(v)));
      if (!y) return 'The year should look like 2024.';
      if (!vals.some(v => v != null) || vals.length > 4 || vals.some(Number.isNaN)) return 'Give one figure for the year, or up to four quarters.';
      if (out.earnings[y]) return 'That year is in the list twice.';
      out.earnings[y] = vals.length === 1 ? { year: vals[0] } : [0, 1, 2, 3].map(i => vals[i] ?? null);
    },
    paid: c => {
      const date = parseDateFlexible(c[1]), kind = kindOf(c[2]), amount = parseAmount(c[3]);
      if (!date || !/\d{4}|\d[-/.]\d+[-/.]\d/.test(c[1])) return 'The date should look like 2025-03-10.';
      if (!kind) return whichKind;
      if (!(Number.isFinite(amount) && amount > 0)) return 'The amount should be above $0.';
      if (out.payments.some(x => x.date === date && x.kind === kind)) return 'That payment is in the list twice.';
      out.payments.push({ date, kind, amount: round2(amount), note: note(c.slice(4)) });
    },
  };
  const pass = names => rows.forEach(r => {
    const what = low(r.cells[0]).replace(/:$/, '');
    if ((what === 'name') !== names) return;
    const why = Object.hasOwn(read, what) ? read[what](r.cells) : 'Start each line with Name, Award, Earned or Paid.';
    if (why) out.problems.push({ n: r.n, raw: r.raw, why });
  });
  pass(true); pass(false);   // names first, so any line can use them
  out.problems.sort((a, b) => a.n - b.n);
  return out;
}
/* What a list would add. Anything already typed stays as it is: an award of that kind and year, a year's figures, a kind's
   name, and a payment of that kind within 45 days (each kind pays once a year, and the typed date can be a few days off). */
function planShareList(list, S) {
  const add = { names: {}, awards: [], earnings: {}, payments: [] }, kept = [];
  for (const [k, v] of Object.entries(list.names)) { const has = String(S.labels?.[k] || '').trim(); if (!has) add.names[k] = v; else if (has !== v) kept.push(`the name ${has}`); }
  const named = { labels: { ...S.labels, ...add.names } };
  for (const a of list.awards) (S.awards.some(x => x.kind === a.kind && Number(x.start) === a.start) ? kept.push(`${shareLabel(a.kind, named)} ${a.start}`) : add.awards.push(a));
  for (const [y, e] of Object.entries(list.earnings)) { if (S.earnings?.[y] === undefined) add.earnings[y] = e; else kept.push(`what each share earned in ${y}`); }
  for (const p of list.payments) (S.payments.some(x => x.kind === p.kind && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date)) && Math.abs(daysBetween(x.date, p.date)) <= 45) ? kept.push(`the payment on ${dateLabel(p.date, true)}`) : add.payments.push(p));
  return { add, kept, named, any: !!(add.awards.length || add.payments.length || Object.keys(add.earnings).length || Object.keys(add.names).length) };
}
function applyShareList(plan, S) {
  Object.assign(S.labels, plan.add.names); Object.assign(S.earnings, plan.add.earnings);
  S.awards.push(...plan.add.awards.map(a => ({ id: uid(), ...a })));
  S.payments.push(...plan.add.payments.map(p => ({ id: uid(), ...p })));
}
/* What the awards typed work out to for a past payment, or null when they can't say: no award paid that kind that year, or
   a year behind it has no full figures. */
function shareWorkedOut(p, S) {
  const y = yearOf(p.date), from = (S.awards || []).filter(a => a.kind === p.kind).map(a => [a, awardPayments(a, S).filter(x => x.year === y)]).filter(([, xs]) => xs.length);
  const behind = a => (a.kind === 'yearly' ? [y - 1] : Array.from({ length: y - Number(a.start) }, (_, i) => Number(a.start) + i));
  if (!from.length || from.some(([a]) => behind(a).some(v => !shareEPS(v, S).whole))) return null;
  return round2(sum(from.flatMap(([, xs]) => xs.map(x => x.amount))));
}
/* The rate taken off future share payments: the one typed on the Shares page, else this person's top rate on Taxes,
   else the usual flat withholding on bonuses (22% federal, Illinois, Social Security and Medicare). */
function shareTaxRate(S = state.shares, year = new Date().getFullYear()) {
  const typed = numOrNull(S?.guess?.taxRate);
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
