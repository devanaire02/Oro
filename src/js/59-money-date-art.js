/* ================= Money date's drawings: the cloth behind it, and the month's seal =================
   Both are drawn here from a few numbers, so nothing is fetched. The cloth is an àdìrẹ field: eight of the cloth's own
   shapes on a grid, gold knots where the lines cross, sparks that run along the lines, and about once a second one shape
   that traces itself in gold. The seal is different every month, because the month's own figures draw it. */
const artN = v => Math.round(v * 10) / 10;
const artRing = (x, y, r) => `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;
const artTimes = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
/* The eight shapes, each on a 100 by 100 square */
const MD_SHAPES = (() => {
  const leaf = deg => {
    const a = deg * Math.PI / 180, turn = ([x, y]) => `${artN(50 + (x - 50) * Math.cos(a) - (y - 78) * Math.sin(a))} ${artN(78 + (x - 50) * Math.sin(a) + (y - 78) * Math.cos(a))}`;
    const p = [[50, 70], [34, 56], [34, 30], [50, 14], [66, 30], [66, 56], [50, 70], [50, 20], [50, 90]].map(turn);
    return `M${p[0]}C${p[1]} ${p[2]} ${p[3]}C${p[4]} ${p[5]} ${p[6]}ZM${p[6]}L${p[7]}M${p[6]}L${p[8]}`;
  };
  return {
    rings: [34, 24, 14, 4].map(r => artRing(50, 50, r)).join(''),
    leaves: leaf(-32) + leaf(32),
    comb: artTimes(7, k => { const x = 26 + k * 8; return `M${x} 30L${x} 70${artRing(x, 21, 2)}${artRing(x, 79, 2)}`; }).join(''),
    diamonds: [34, 25, 16, 7].map(d => `M50 ${50 - d}L${50 + d} 50L50 ${50 + d}L${50 - d} 50Z`).join(''),
    spiral: artTimes(141, k => { const t = k / 140 * Math.PI * 6, r = 2 + t * 1.75; return `${k ? 'L' : 'M'}${artN(50 + r * Math.cos(t))},${artN(50 + r * Math.sin(t))}`; }).join(''),
    cowrie: `M50 14C76 28 76 72 50 86C24 72 24 28 50 14ZM50 24C56 40 56 60 50 76C44 60 44 40 50 24Z${artTimes(7, k => { const y = 32 + k * 6; return `M46 ${y}L42 ${y}M54 ${y}L58 ${y}`; }).join('')}M16 40L8 36M14 50L6 50M16 60L8 64M84 40L92 36M86 50L94 50M84 60L92 64`,
    chevrons: `${[36, 50, 64, 78].map(y => `M30 ${y}L50 ${y - 14}L70 ${y}`).join('')}${artRing(50, 14, 2.5)}${artRing(50, 88, 2.5)}`,
    stool: 'M20 26C20 18 80 18 80 26C80 34 20 34 20 26ZM28 32C38 42 38 62 26 72M72 32C62 42 62 62 74 72M22 72L78 72L78 80L22 80ZM44 36L44 70M56 36L56 70',
  };
})();
/* The field, 1440 by 900 on a 180 grid. The first layer (lines and knots) is on every page; the moving ones are on the
   first page only (98-money-date.css). The same "random" numbers each time, so the cloth is always the same cloth. */
function mdField() {
  const W = 1440, H = 900, G = 180, names = Object.keys(MD_SHAPES); let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280, at = (dur, delay) => `style="animation-duration:${artN(dur)}s;animation-delay:${artN(delay)}s"`;
  const xs = artTimes(W / G + 1, i => i * G), ys = artTimes(H / G + 1, i => i * G);
  const cells = ys.slice(0, -1).flatMap((y, r) => xs.slice(0, -1).map((x, c) => ({ col: c, use: `href="#md-${names[(r * 3 + c) % names.length]}" transform="translate(${x + 20} ${y + 20}) scale(1.4)"` })));
  const knots = xs.flatMap(x => ys.map(y => `<circle cx="${x}" cy="${y}" r="2.2" ${at(4 + rnd() * 4, -rnd() * 8)}/>`)).join('');
  const spark = (line, kind, dur, delay, back) => ['glow', 'core'].map(c => `<line ${line} pathLength="1" class="md-spark ${kind} ${c}${back ? ' back' : ''}" ${at(dur, delay)}/>`).join('');
  const sparks = xs.slice(1, -1).map(x => spark(`x1="${x}" y1="0" x2="${x}" y2="${H}"`, 'down', 4.5 + rnd() * 3.5, -rnd() * 8)).join('')
    + ys.slice(1, -1).map(y => spark(`x1="0" y1="${y}" x2="${W}" y2="${y}"`, 'over', 7 + rnd() * 4, -rnd() * 10, rnd() > 0.5)).join('');
  const pool = cells.filter(c => c.col >= 2);   // the shapes clear of the words on a wide screen
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const traced = pool.slice(0, 16).map((c, i) => ['glow', 'core'].map(k => `<use ${c.use} class="md-trace ${k}" style="animation-delay:${artN(0.6 + i)}s"/>`).join('')).join('');
  const svg = (cls, inner) => `<svg class="${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${inner}</svg>`;
  return `<div class="md-field" aria-hidden="true">
    ${svg('md-lines', `<defs>${names.map(k => `<path id="md-${k}" d="${MD_SHAPES[k]}" pathLength="1"/>`).join('')}<g id="md-cloth"><path d="${xs.map(x => `M${x} 0L${x} ${H}`).join('')}${ys.map(y => `M0 ${y}L${W} ${y}`).join('')}"/>${cells.map(c => `<use ${c.use}/>`).join('')}</g></defs><use href="#md-cloth"/>${knots}`)}
    ${svg('md-shimmer', '<use href="#md-cloth"/>')}
    ${svg('md-sparks', traced + sparks)}</div>`;
}
/* What draws a month's seal: its number (the ring of small circles), the share kept (how wide the petals open) and its
   paydays (how finely the border is cut). */
const sealFigures = mk => { const K = keptWithPayroll(mk, { lens: false }); return { m: +mk.slice(5), kept: isFinite(K.rate) ? clamp(K.rate * 100, 0, 60) : 0, paydays: paydaysIn(mk) }; };
/* One petalled line around the middle (c, c): k petals, swinging amp either side of R, turned by rot */
const sealRose = (c, R, amp, k, rot, steps) => `${artTimes(steps + 1, j => { const t = j / steps * Math.PI * 2, r = R + amp * Math.sin(k * t); return `${j ? 'L' : 'M'}${artN(c + r * Math.cos(t + rot))} ${artN(c + r * Math.sin(t + rot))}`; }).join('')}Z`;
function sealArt(mk) {
  const F = sealFigures(mk), C = 150, on = (r, a) => `${artN(C + r * Math.cos(a))} ${artN(C + r * Math.sin(a))}`, cuts = 54 + F.paydays * 18, gold = 'fill="none" stroke="var(--seal)"';
  const border = artTimes(cuts, i => { const a = i / cuts * Math.PI * 2, o = i % 2 ? 4 : 0; return `M${on(133 + o / 2, a)}L${on(145 - o / 2, a + 0.05)}`; }).join('');
  const months = artTimes(F.m, i => { const [x, y] = on(92, i / F.m * Math.PI * 2 - Math.PI / 2).split(' '); return `<circle cx="${x}" cy="${y}" r="7.5" ${gold} stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="2.6" fill="var(--seal)"/>`; }).join('');
  const petals = artTimes(7, i => `<path d="${sealRose(C, 50, 5 + F.kept * 0.55, F.m, i * Math.PI / (F.m * 3.5), 420)}" ${gold} stroke-width=".6" opacity=".9"/>`).join('');
  return `<svg class="seal" viewBox="0 0 300 300" role="img" aria-label="${monthLabel(mk)}’s seal, drawn from the month’s own figures">
    <circle cx="150" cy="150" r="150" fill="var(--seal-ground)"/><circle cx="150" cy="150" r="147" ${gold} stroke-width="2"/><circle cx="150" cy="150" r="131" ${gold} stroke-width="1.2"/>
    <path d="${border}" ${gold} stroke-width="1"/>
    <path id="seal-words" d="${artRing(150, 150, 119)}" fill="none"/><text class="seal-text"><textPath href="#seal-words" startOffset="2%">${monthLabel(mk)}, reviewed together</textPath></text>
    <circle cx="150" cy="150" r="108" ${gold} stroke-width=".8"/>${months}<circle cx="150" cy="150" r="76" ${gold} stroke-width=".8" stroke-dasharray="1.5 3"/>${petals}
    <path d="M150 142.5L157.5 150L150 157.5L142.5 150Z" fill="var(--seal)"/><path d="M150 135L165 150L150 165L135 150ZM150 127.5L172.5 150L150 172.5L127.5 150Z" ${gold} stroke-width="1.3"/></svg>`;
}
/* The small seals of a year, one for each month: drawn once it has been reviewed, an empty ring until then */
function sealRow(months) {
  const done = months.filter(m => state.reviews[m]?.completedAt);
  const mini = m => { const M = MONTHS[+m.slice(5) - 1], ok = done.includes(m), F = ok && sealFigures(m); return `<svg viewBox="0 0 34 34" class="${ok ? 'on' : ''}" role="img" aria-label="${M}, ${ok ? 'reviewed' : 'not reviewed'}"><title>${M}, ${ok ? 'reviewed' : 'not reviewed'}</title><circle cx="17" cy="17" r="15"/>${ok ? `<path d="${sealRose(17, 8, 0.8 + F.kept * 0.07, F.m, 0, 96)}"/><path class="mid" d="M17 13.5L20.5 17L17 20.5L13.5 17Z"/>` : ''}</svg>`; };
  return `<div class="md-seals"><p>${done.length ? `Reviewed together: ${done.length} of ${months.length} months` : 'No months reviewed together yet'}</p><div>${months.map(mini).join('')}</div></div>`;
}
