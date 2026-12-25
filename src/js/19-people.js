/* ================= who’s who, and whose money =================
   The household, who counts in your estate, and what the whose-money menu is showing (UI.lens). The figures depend on
   these, so they come before the calculations. */
const members = () => state.settings.members || [{ id: 'joint', name: 'Joint' }];
const memberName = id => members().find(m => m.id === id)?.name || 'Joint';
const memberColor = id => { const i = members().findIndex(m => m.id === id); return `var(--c${((i < 0 ? 0 : i) % 8) + 1})`; };
function personOf(t) { return t.person || acctById(t.accountId)?.owner || 'joint'; }

/* Owners: people (adults and children) and others (trusts, charities, someone else). Children's accounts, irrevocable
   trusts, charities and others are outside your estate: listed on Balance sheet › Out of estate, left out of net worth. */
const OWNER_ROLES = { adult: 'Adult', kid: 'Child', revocable: 'Revocable trust', irrevocable: 'Irrevocable trust', charity: 'Charity or DAF', other: 'Someone else' };
const OUT_OF_ESTATE = new Set(['kid', 'irrevocable', 'charity', 'other']);
const roleOf = id => (id || 'joint') === 'joint' ? 'joint' : (members().find(m => m.id === id)?.role || 'adult');
const isPerson = id => ['joint', 'adult', 'kid'].includes(roleOf(id));
const people = () => members().filter(m => isPerson(m.id));
const inEstate = id => !OUT_OF_ESTATE.has(roleOf(id));
const acctInEstate = a => inEstate(a.owner || 'joint');
const hasKids = () => members().some(m => roleOf(m.id) === 'kid');

/* The whose-money menu: '' everyone, 'nokids' everyone but the children, or one person */
function lensOwners() {
  if (!UI.lens) return null;
  if (UI.lens === 'nokids') return hasKids() ? new Set(members().filter(m => roleOf(m.id) !== 'kid').map(m => m.id)) : null;
  return members().some(m => m.id === UI.lens) ? new Set([UI.lens]) : null;
}
const lensActive = () => !!lensOwners();
const inLens = id => { const s = lensOwners(); return !s || s.has(id || 'joint'); };
function lensAccounts(list = activeAccounts()) { const s = lensOwners(); return s ? list.filter(a => s.has(a.owner || 'joint')) : list; }
function lensLabel() { return !lensActive() ? 'Everyone' : UI.lens === 'nokids' ? 'Without the kids' : memberName(UI.lens); }
/* When the menu shows one child (or a trust), their own accounts are what "net worth" means on screen */
const lensSingleOut = () => lensActive() && UI.lens !== 'nokids' && !inEstate(UI.lens);
/* A new account's owner: the person the menu is showing, otherwise joint */
function defaultOwner() { return UI.lens && members().some(m => m.id === UI.lens) ? UI.lens : 'joint'; }
function lensed(txs) { const s = lensOwners(); return s ? txs.filter(t => s.has(personOf(t))) : txs; }
/* "Net worth", "Net worth · Without the kids", or "Amara’s accounts" when the menu shows one child or trust */
function nwLabel() { return !lensActive() ? 'Net worth' : lensSingleOut() ? `${memberName(UI.lens)}’s accounts` : UI.lens === 'nokids' ? 'Net worth' : `Net worth · ${memberName(UI.lens)}`; }
