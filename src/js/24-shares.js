/* ================= Work share awards: the three kinds and what they could pay =================
   Plain names only: a kind is `yearly` (pays each year of its three), `thirds` (vests a third each year, paid each
   June with what it earned since the start) or `atEnd` (pays once after its two years). The household types its own
   names for them (state.shares.labels); these defaults show until it does. */
const SHARE_KINDS = ['yearly', 'thirds', 'atEnd'];
const SHARE_DEFAULT_LABELS = { yearly: 'Paid every year', thirds: 'Vests in thirds', atEnd: 'Paid at the end' };
function shareLabel(kind, S = state.shares) { return String(S?.labels?.[kind] || '').trim() || SHARE_DEFAULT_LABELS[kind] || kind; }
