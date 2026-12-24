// Where each address goes, what each button does, and keeping the screen up to date.
import { COPY, MENU } from '/settings.js';
import * as eat from '/eat.js';
import * as cook from '/kitchen.js';
import * as rider from '/ride.js';
import * as join from '/join.js';

const CART = 'grubonia.plate', WHO = 'grubonia.who', $ = s => document.querySelector(s);
const freshCart = () => ({ items: {}, menus: {}, way: 'bike', slot: '6:00', night: '', key: crypto.randomUUID() });
const stored = () => { try { const c = JSON.parse(localStorage.getItem(CART)); return c?.items && c.menus && c.key ? c : null; } catch { return null; } };
const readCart = () => stored() ?? freshCart();
/** What they typed before going to look for their code. Phones reload a page left for the mail app. */
const FORM = 'grubonia.form', readForm = () => { try { return JSON.parse(sessionStorage.getItem(FORM)) ?? {}; } catch { return {}; } };
function keepForm(f) { S.form = f ?? {}; try { if (f) sessionStorage.setItem(FORM, JSON.stringify(f)); else sessionStorage.removeItem(FORM); } catch { /* private window: it lasts until a reload */ } }
const S = { town: null, data: null, cart: readCart(), how: 0, q: 1, vegan: false, form: readForm(), startMin: MENU.min, oops: '', busy: false, copied: null, open: null, broken: '' };
const saveCart = () => { try { localStorage.setItem(CART, JSON.stringify(S.cart)); } catch { /* private window: the plate lasts until the tab closes */ } };
/** The plate as last saved by any tab, which this one may not have heard about yet. */
const latest = () => { const c = stored(); return c ? { ...c, night: S.cart.night } : S.cart; };
/** The part of a plate people choose. */
const holds = c => JSON.stringify([c.items, c.menus, c.way, c.slot]);
/** This try got its answer, so the next press is a new order. If another tab is already on a newer try, its key stays: that's how a lost answer is found again. */
const newKey = old => { S.cart = latest(); if (S.cart.key !== old) return; S.cart.key = crypto.randomUUID(); delete S.cart.paying; saveCart(); };

// ---- Talking to the server ----

let era = 0; // goes up when someone else signs in, so a late answer to the last person is ignored
async function ask(path, body, who = S.town?.me?.id ?? '') {
  const mine = era;
  let res, out;
  // An answer cut off halfway says nothing about what happened, so it counts as no answer.
  try { res = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-who': String(who) }, body: JSON.stringify(body) } : {}); out = await res.json(); }
  catch { throw Object.assign(new Error(S.town?.private ? 'We lost the connection, or it’s time to sign in again. Reload the page.' : 'We lost the connection. Try again.'), { offline: true }); }
  if (out.town && mine === era) {
    if (S.town && S.town.me?.id !== out.town.me?.id && !path.startsWith('sign-')) forget();
    S.town = out.town;
  }
  if (!res.ok) throw Object.assign(new Error(out.error), { status: res.status, ...out });
  return out;
}

/** Clears what the last person typed and saw. */
function forget() { $('#view').textContent = shown = ''; keepForm(); }

// ---- Screens ----

const TITLES = { plate: 'My plate', pay: 'Pay', track: 'My dinner', 'sign-in': 'Sign in', cooks: 'Cook with us', place: 'My place', code: 'My code', chair: 'My chair', sign: 'Door sign', ride: 'My ride', labels: 'Labels', desk: 'Test desk' };
const DATA = { track: () => 'track', kitchen: () => 'kitchen', ride: () => 'ride', labels: id => 'labels/' + id, desk: () => 'desk' };
const place = () => { const [a = '', b = '', c] = location.pathname.split('/').slice(1); return { a, b, c }; };
const view = () => {
  if (S.broken) return eat.broken(S);
  const { a, b, c } = place();
  if (c) return eat.lost();
  if (S.town.real) switch (a) {
    case '': return join.table(S);
    case 'place': case 'cooks': return join.place(S);
    case 'sign-in': return join.signIn(S);
    case 'code': return join.code(S);
    case 'chair': return join.chair(S);
    case 'kitchen': return b && b !== 'papers' ? eat.lost() : cook.kitchen(S, 'papers');
    case 'labels': return rider.labels(S);
    case 'sign': return rider.sign(S);
    default: return eat.lost();
  }
  switch (a) {
    case '': return eat.home(S);
    case 'dish': return eat.dish(S, b);
    case 'plate': return eat.plate(S);
    case 'pay': return eat.pay(S);
    case 'sign-in': return eat.signIn(S);
    case 'track': return eat.track(S);
    case 'cooks': return b === 'you' ? cook.cooksYou(S) : cook.cooks(S);
    case 'kitchen': return cook.kitchen(S, b || 'papers');
    case 'see': return cook.kitchen({ ...S, data: cook.tour(b) }, b || 'papers', '/see');
    case 'ride': return rider.ride(S);
    case 'labels': return rider.labels(S);
    case 'sign': return rider.sign(S);
    case 'desk': return rider.desk(S);
    default: return eat.lost();
  }
};

let drawn = '', shown = '', shownAt = '', sent = '', told = '';
const TABS = { papers: 'Papers', sell: 'Sell', pack: 'Pack', earned: 'Earned' };
const titleOf = () => {
  const { a, b } = place(), dish = a === 'dish' && S.town?.dishes.find(d => d.id === b)?.dish;
  if (a === 'kitchen' || a === 'see') return `${TABS[b || 'papers'] ?? 'Not found'}, ${a === 'see' ? 'a cook’s' : 'my'} kitchen, Grubonia`;
  return a ? `${dish || TITLES[a] || 'Not found'}, Grubonia` : 'Grubonia, a taste of your town';
};
/** Puts the keyboard back where it was, or at the top of what's new if that's gone. */
function refocus(key) {
  const was = key && $(`#view ${key}`), to = (S.oops && $('.oops')) || (was && !was.disabled ? was : $('#view h1'));
  if (!to) return;
  if (to.matches('h1')) { to.tabIndex = -1; to.style.outline = 'none'; }
  to.focus({ preventScroll: true });
}
/** Everything typed on this screen, and a way to put it back after a redraw. A form that was just saved starts fresh. */
function typed() {
  if (shownAt !== location.pathname) return () => {};
  const all = [...document.querySelectorAll('#view form')].filter(f => f.dataset.form !== sent).flatMap(f => [...f.elements].filter(e => e.name).map(e => [`[data-form="${f.dataset.form}"] [name="${e.name}"]${e.type === 'radio' ? `[value="${CSS.escape(e.value)}"]` : ''}`, e.value, e.checked, e.defaultValue, e.defaultChecked]));
  const changed = all.filter(([, value, checked, was, wasChecked]) => value !== was || checked !== wasChecked);
  return () => { for (const [q, value, checked] of changed) { const e = $(q); if (e) { if (/radio|checkbox/.test(e.type)) e.checked = checked; else e.value = value; } } };
}
const keyOf = el => el && el !== document.body ? el.id ? '#' + el.id : el.name ? `${el.form?.dataset.form ? `[data-form="${el.form.dataset.form}"] ` : ''}[name="${el.name}"]${el.type === 'radio' ? `[value="${el.value}"]` : ''}` : el.getAttribute('form') ? `[form="${el.getAttribute('form')}"]` : el.dataset?.do ? Object.entries(el.dataset).filter(([k]) => k !== 'undo').map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('') : el.getAttribute?.('href') ? `a[href="${CSS.escape(el.getAttribute('href'))}"]` : null : null;
/** Draws the screen if it changed, keeping the keyboard where it was. */
function draw() {
  if (!S.broken && (!S.town || (DATA[place().a] && !S.data))) return; // still loading
  const next = String(view());
  drawn = ordering() ? JSON.stringify(onScreen()) : '';
  if (next === shown) return;
  const had = document.activeElement, key = keyOf(had), putBack = typed();
  $('#view').innerHTML = shown = next; putBack();
  document.title = titleOf();
  if (key && !S.busy && had !== document.activeElement) refocus(key);
  // Read out what changed, but not a screen someone just opened: its heading gets the focus.
  const news = [...document.querySelectorAll('#view [data-say]')].map(e => e.textContent).join('. ');
  if (news !== told && shownAt === location.pathname) say(news);
  told = news; shownAt = location.pathname;
}
const say = words => { $('#say').textContent = words; };

let visit = 0;
async function load(quiet) {
  const mine = ++visit, { a, b } = place();
  try {
    const out = DATA[a] ? await ask(DATA[a](b)) : S.town && !quiet && a !== '' && a !== 'dish' && a !== 'plate' ? {} : await ask('town');
    if (!S.town) await ask('town');
    if (mine !== visit) return false;
    if (DATA[a]) S.data = out;
    S.broken = '';
  } catch (e) {
    if (mine !== visit) return false;
    if (e.status === 401) { go('/sign-in?to=' + encodeURIComponent(location.pathname), true); return false; }
    if (e.status === 403 && a === 'kitchen') { go('/cooks', true); return false; }
    if (quiet && e.status !== 403) return false;
    S.data = null; S.broken = e.message;
  }
  trimCart();
  draw();
  return true;
}
/** Someone else may have bought the last ones: the plate never holds more than what's left. */
function trimCart() {
  if (!S.town) return;
  // Plates being paid for right now are already out of what's left, so they don't count against this neighbor.
  const own = d => (S.cart.paying ?? []).filter(i => i.cook === d.id && i.menu === d.menu).reduce((a, i) => a + i.qty, 0);
  const left = Object.fromEntries(S.town.dishes.map(d => [d.id, !S.town.night.closed && d.status !== 'off' && d.menu === S.cart.menus[d.id] ? d.left + own(d) : 0]));
  let changed = '';
  for (const k of Object.keys(S.cart.items)) {
    const id = k.split(':')[0], n = Math.min(S.cart.items[k], left[id] ?? 0);
    if (n < S.cart.items[k]) { const d = S.town.dishes.find(d => d.id === id); changed = n ? `Only ${n} left from ${d.cook}.` : d && eat.canAdd(d, S.town.night) && d.menu !== S.cart.menus[id] ? `${d.cook} changed the menu, so we cleared that off your plate.` : `${d ? `${d.short} from ${d.cook}` : 'That dish'} is gone, so we took it off your plate.`; }
    if (n > 0) { S.cart.items[k] = n; left[id] -= n; } else delete S.cart.items[k];
  }
  const { date, day, closed } = S.town.night, moved = S.cart.night !== date;
  if (moved && S.cart.night && Object.keys(S.cart.items).length) changed += `${changed && ' '}Dinner’s ${day} now.`;
  S.cart.night = date;
  if (changed && !closed) S.oops = [S.oops, changed].filter(Boolean).join(' ');
  if (changed || moved) saveCart();
}
async function show() {
  if (await load()) { scrollTo(0, 0); const h = $('#view h1, #view h2'); if (h && shown.length && show.moved) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); } show.moved = true; }
}
function go(to, swap) {
  history[swap ? 'replaceState' : 'pushState'](null, '', to);
  Object.assign(S, { q: 1, oops: '', copied: null, open: null, data: null });
  return show();
}
addEventListener('popstate', () => { Object.assign(S, { q: 1, oops: '', copied: null, open: null, data: null }); show(); });

let submitted = '';
/** Runs one action at a time, shows what went wrong, and refreshes. */
async function act(job, form = '', y = scrollY) {
  if (S.busy) return;
  const at = location.pathname, key = keyOf(document.activeElement);
  let wrong = '';
  const from = submitted, plate = ordering() && holds(S.cart); submitted = '';
  S.busy = true; S.oops = ''; draw();
  try { await job(); sent = form; } catch (e) { if (e.status === 401 && place().a !== 'sign-in') { S.busy = false; return go('/sign-in?to=' + encodeURIComponent(location.pathname)); } S.oops = e.message; wrong = e.field; if (e.status === 409) await ask('town').catch(() => {}); }
  S.busy = false;
  // Another tab changed the plate while this was going on: nobody pays for one they haven't seen.
  if (plate && ordering() && holds(latest()) !== plate) { S.cart = latest(); return lookAgain(S.oops); }
  if (DATA[place().a]) { const words = S.oops; await load(true); S.oops ||= words; }
  trimCart(); draw();
  sent = '';
  if (at !== location.pathname) return;
  const bad = wrong && $(`#view [data-form="${from}"] [name="${wrong}"]`);
  if (bad) { const words = $('.oops'); if (words) bad.closest('.field')?.before(words); bad.setAttribute('aria-invalid', 'true'); bad.setAttribute('aria-describedby', 'oops'); bad.focus({ preventScroll: true }); }
  else if (S.oops || document.activeElement === document.body) refocus(key);
  // A stop that moved in the list takes the keyboard with it, so keep it in sight. Not if they've scrolled on.
  if (key && y === scrollY && document.activeElement === $(`#view ${key}`)) document.activeElement.scrollIntoView({ block: 'nearest' });
  if (S.oops) $('.oops')?.scrollIntoView({ block: 'center' });
}

/** For lists people tap down quickly: each tap waits its turn, so none is dropped while the last one saves. */
let turn = Promise.resolve(), waiting = 0;
function inTurn(job) {
  const who = S.town?.me?.id, at = location.pathname, y = scrollY, behind = waiting++ > 0;
  turn = turn.catch(() => {}).then(async () => {
    try {
      while (S.busy) await new Promise(ok => setTimeout(ok, 50)); // another button's still saving
      // Signed out, or someone else signed in, since the tap: it isn't theirs to finish.
      if (place().a === 'sign-in' || S.town?.me?.id !== who) return;
      const words = behind ? S.oops : '', here = location.pathname;
      // On another screen by now? Not every screen has a place for this, and a refund that failed has to be seen.
      await act(() => job().catch(e => { if (location.pathname === at) throw e; alert(`Your last tap didn’t save. ${e.message}`); if (e.status === 401) throw e; }), '', y);
      // The next one saving doesn't hide that.
      if (words && !S.oops && location.pathname === here && S.town?.me?.id === who) notice(words);
    } finally { waiting--; }
  });
}

// ---- Buttons ----

const change = (key, n) => { S.oops = ''; const d = S.town.dishes.find(d => d.id === key.split(':')[0]); if (d && n > 0 && !eat.cartLines(S).some(l => l.d === d)) S.cart.menus[d.id] = d.menu; const v = (S.cart.items[key] || 0) + n; if (v > 0) S.cart.items[key] = v; else { delete S.cart.items[key]; if (d && !eat.cartLines(S).some(l => l.d === d)) delete S.cart.menus[d.id]; } trimCart(); saveCart(); };
/** The plate as it is now. If a cook changes it meanwhile, the server says so and nobody's charged. */
const onScreen = () => ({ key: S.cart.key, night: S.town.night.date, way: S.cart.way, slot: S.cart.slot, address: S.town.me?.address ?? '', card: S.town.me?.card ?? '', total: eat.cartTotal(S), items: eat.cartLines(S).map(l => ({ cook: l.d.id, menu: l.d.menu, style: l.style, qty: l.qty })) });
/** The plate, but only if it's the one this screen shows. Another tab may have just changed it. */
const seen = () => { S.cart = latest(); const body = S.town && onScreen(); if (body && JSON.stringify(body) === drawn) return body; lookAgain(); };
/** Takes what was just paid for off the plate. Anything another tab added meanwhile stays. */
function bought(body) {
  S.cart = latest();
  if (S.cart.key !== body.key) return;
  for (const i of body.items) { if (S.cart.menus[i.cook] !== i.menu) continue; const k = i.style === 'vegan' ? i.cook + ':vegan' : i.cook, n = (S.cart.items[k] ?? 0) - i.qty; if (n > 0) S.cart.items[k] = n; else delete S.cart.items[k]; }
  for (const id of Object.keys(S.cart.menus)) if (!Object.keys(S.cart.items).some(k => k.split(':')[0] === id)) delete S.cart.menus[id];
  saveCart(); newKey(body.key);
}
/** `who` is whoever pressed Pay, even if someone else signs in before the answer comes. */
async function pay(body, who) {
  let r;
  S.cart = latest(); if (S.cart.key === body.key) { S.cart.paying = body.items; saveCart(); }
  // No answer? Ask again with the same key, which finds the first try instead of paying twice.
  try { r = await ask('order', body, who).catch(e => { if (e.offline) return ask('order', body, who); throw e; }); }
  catch (e) { if (e.offline) throw new Error('We lost the connection. Press Pay again. You won’t be charged twice.'); S.cart = latest(); if (S.cart.key === body.key) { delete S.cart.paying; saveCart(); } throw e; }
  if (r.status === 'paying') throw new Error('Still going through. Press Pay again. You won’t be charged twice.');
  if (r.status !== 'paid') {
    // The old key belongs to the failed try. A new one lets them try again.
    newKey(body.key);
    throw new Error(r.undoing ? 'That didn’t go through. Anything we charged is going back to your card.' : 'That card didn’t go through. You weren’t charged.');
  }
  if (r.other) {
    newKey(body.key);
    const how = r.gone ? `That dinner’s off now, and your money’s ${r.owed ? 'on its way back' : 'back on your card'}.` : r.touched ? 'Some of it has changed since, and My dinner shows where it stands.' : 'It’s paid for, with the dishes, time and address you had then.';
    throw new Error(`Your last try went through after all. ${how} Press Pay only if you want this one${r.gone ? '' : ' too'}.`);
  }
  bought(body);
  S.busy = false;
  await go('/track');
}
const numbers = (dMin, dCap) => act(() => { const m = S.data.menu; return ask('kitchen/numbers', { min: m.min + dMin, cap: m.cap + dCap }); });
const DO = {
  how: d => { S.how = +d.i; draw(); say(document.querySelector('.phone strong').textContent); },
  q: d => { S.q = Math.max(1, S.q + +d.n); draw(); },
  style: d => { S.vegan = d.v === '1'; draw(); },
  add: d => { change(d.key, +d.n); go('/plate'); },
  plus: d => { change(d.key, 1); draw(); said(d.key); },
  count: d => { change(d.key, +d.n); draw(); said(d.key); },
  way: d => { S.cart.way = d.v; saveCart(); draw(); },
  slot: d => { S.cart.slot = d.v; saveCart(); draw(); },
  pay: () => { const { me } = S.town; if (!me || !me.card || (S.cart.way === 'bike' && !me.address)) return go('/pay'); const body = seen(); if (body) act(() => pay(body, me.id)); },
  swap: d => act(() => ask('swap', { line: +d.line, cook: d.cook, menu: +d.menu, style: d.style })),
  back: d => act(() => ask('money-back', { line: +d.line })),
  backMoved: d => act(() => ask('money-back-moved', { order: +d.order })),
  newCode: () => act(async () => { const r = await ask('code', { email: S.form.email }); keepForm({ ...S.form, practice: r.practice }); say('We sent a new code.'); }),
  leave: () => confirm(S.town.me?.cook ? 'Give up your place and take you off the list? We’ll delete what you gave us.' : 'Take you off the list? We’ll delete your email.') && act(async () => { try { await ask('leave', {}); } finally { newPerson(); } keepForm(); S.busy = false; await go('/'); }),
  tell: async () => { try { await navigator.clipboard.writeText(COPY.table.tell.replace('{site}', location.origin)); S.copied = 'tell'; say('Copied'); } catch { S.oops = 'Couldn’t copy here. Tell them about Grubonia yourself.'; } draw(); },
  signOut: () => act(async () => { try { await ask('sign-out', {}); } finally { newPerson(); } S.cart = freshCart(); S.form = {}; saveCart(); }),
  again: () => location.reload(), // on the private copy, this is also what brings back the sign-in page
  startMin: d => { S.startMin = Math.min(MENU.minHigh, Math.max(MENU.minLow, S.startMin + +d.n)); draw(); },
  applied: () => paper('applied', {}),
  meat: () => paper('meat', {}),
  bank: d => d.down !== undefined ? act(() => ask('desk/bank', { down: d.down === '1' })) : act(async () => { const r = await ask('kitchen/bank', {}); if (r.url) location.href = r.url; }),
  open: () => act(async () => { await ask('kitchen/open', {}); S.busy = false; await go('/kitchen/sell'); }),
  min: d => numbers(+d.n, 0), cap: d => numbers(0, +d.n),
  choose: d => act(() => ask('kitchen/choose', { cook: d.cook === '1' })),
  drop: () => act(() => ask('kitchen/drop', {})),
  copy: async d => {
    const k = place().a === 'see' ? cook.tour('sell') : S.data;
    try { await navigator.clipboard.writeText(cook.posts(k)[+d.i][1]); S.copied = d.share ? 'share' : +d.i; say('Copied'); } catch { S.oops = 'Couldn’t copy here. Press and hold the words instead.'; }
    draw();
  },
  pack: (d, el) => { const packed = el.checked; inTurn(() => ask('kitchen/pack', { line: +d.line, packed })); },
  handed: d => inTurn(() => ask('kitchen/handed', { line: +d.line, undo: !!d.undo })),
  take: () => act(() => ask('ride/take', {})),
  got: d => inTurn(() => ask('ride/got', { cook: d.cook })),
  done: d => inTurn(() => ask('ride/done', { order: +d.order, undo: !!d.undo })),
  missed: d => confirm(`Give ${d.name} the money back for ${d.what}?`) && inTurn(() => ask('ride/missed', { order: +d.order, lines: d.lines })),
  print: () => print(),
  clock: () => act(() => ask('desk/clock', { to: 'next' })),
  scene: d => act(async () => { await ask('desk/start', { scene: d.scene }); S.cart = freshCart(); saveCart(); }),
  be: d => act(async () => { await ask('desk/be', { user: +d.user }); newPerson(); S.cart = freshCart(); S.form = {}; saveCart(); S.town = null; S.busy = false; await go(d.to); }),
};
const said = key => { const n = S.cart.items[key] || 0, d = S.town.dishes.find(d => d.id === key.split(':')[0]); say(d ? `${n} ${d.short} on your plate` : ''); };

const next = () => { const to = new URLSearchParams(location.search).get('to'); return to && /^\/(?!\/)/.test(to) ? to : '/'; };
/** Sends a code, and keeps what they typed until it comes back. */
const sendCode = f => act(async () => { S.form = { ...f }; const r = await ask('code', { email: f.email }); keepForm({ ...f, practice: r.practice }); S.busy = false; await go('/code'); });
/** They're in: to their papers, or their chair if they're hungry or the places ran out. */
async function settle(r) { keepForm(); S.busy = false; await go(r.town.me.cook ? '/kitchen/papers' : '/chair'); if (r.full) notice('The last place just went. We saved you a chair.'); }
const FORMS = {
  hungry: sendCode, hello: sendCode,
  place: f => S.town.me ? act(async () => settle(await ask('place', f))) : sendCode(f),
  code: f => act(async () => { const { practice, ...rest } = S.form, r = await ask('sign-in', { ...rest, ...f }); newPerson(); await settle(r); }),
  signIn: f => act(async () => { const was = S.town.me?.id; const { town } = await ask('sign-in', f); newPerson(); if (was && was !== town.me.id) { S.cart = freshCart(); saveCart(); } S.form = {}; S.busy = false; await go(next()); }),
  pay: f => {
    let body = seen(), who = S.town?.me?.id;
    // What's typed here is what they agreed to, whatever another tab saves meanwhile.
    if (body) body = { ...body, address: f.address ?? '', card: S.town.cards[f.card]?.split(', ')[1] ?? '' };
    return body && act(async () => {
      if (!who) { who = (await ask('sign-up', f)).town.me.id; newPerson(); }
      await ask('me', { ...(f.address ? { address: f.address } : {}), card: f.card }, who);
      await pay(body, who);
    });
  },
  start: f => { S.form = { ...S.form, ...f }; return S.town.me ? act(() => newKitchen(S.town.me.id)) : go('/cooks/you'); },
  you: f => { const { password, ...rest } = f; S.form = { ...S.form, ...rest }; return act(async () => { let who = S.town.me?.id; const dish = S.form; if (!who) { who = (await ask('sign-up', { ...S.form, password })).town.me.id; newPerson(); } S.form = dish; await newKitchen(who); }); },
  dish: f => paper('dish', { ...f, price: Number(f.price), meat: !!f.meat }),
  class: f => paper('class', { day: f.day, covers: !!f.covers }),
  number: f => paper('number', f),
  spent: f => act(() => ask('kitchen/spent', f), 'spent'),
  clock: f => act(() => ask('desk/clock', { date: f.date, hour: +f.hour })),
};
/** Saves a paper, then takes them to the next one. */
const paper = async (name, body) => {
  let saved;
  await act(async () => { if (name !== 'applied') S.open = name; await ask('kitchen/' + name, body); S.open = null; saved = true; }, name);
  const h = $('#view h1');
  if (!saved || S.oops || place().a !== 'kitchen' || !h) return;
  say('Saved. ' + h.textContent);
  const to = $('.paper[open] summary') ?? h;
  to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'center' });
};
async function newKitchen(who) {
  if (!S.form.dish) return go('/cooks');
  await ask('kitchen/dish', { dish: S.form.dish, min: S.startMin }, who);
  S.form = {}; S.busy = false;
  await go('/kitchen/papers');
}

// The plate says what they'd make, as they type it.
document.addEventListener('input', e => { if (e.target.matches('[data-form=place] [name=dish]')) { const p = $('#place .plate p'); p.textContent = e.target.value || COPY.table.ask; p.toggleAttribute('data-long', join.long(p.textContent)); } });

// The tour is for looking: its buttons don't do anything but copy.
const looking = name => place().a === 'see' && name !== 'copy';
const justLooking = () => { S.oops = 'You’re just looking. Start with your own dish and these are yours.'; draw(); $('.oops')?.scrollIntoView({ block: 'center' }); };
let dragged = 0;
document.addEventListener('click', e => {
  const link = e.target.closest('a[href]');
  if (link && !link.target && link.origin === location.origin && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
    e.preventDefault();
    const start = $('#start'); if (start) S.form = { ...S.form, ...Object.fromEntries(new FormData(start)) }; // a look at Linda's kitchen keeps your dish
    return void go(link.pathname + link.search);
  }
  const b = e.target.closest('button,input[data-do]');
  if (!b || b.disabled) return;
  if (b.dataset.drag) { if (Date.now() - dragged > 400) DO.plus({ key: b.dataset.drag }); return; }
  if (b.dataset.do && looking(b.dataset.do)) { if (b.type === 'checkbox') b.checked = !b.checked; return justLooking(); }
  if (b.dataset.do) DO[b.dataset.do](b.dataset, b);
});
document.addEventListener('submit', e => { e.preventDefault(); const name = e.target.dataset.form; if (name && looking(name)) return justLooking(); submitted = name ?? ''; if (name) FORMS[name](Object.fromEntries(new FormData(e.target))); });

// ---- Dragging a sticker onto the plate ----

let grab = null;
const over = e => { const r = $('#plate')?.getBoundingClientRect(); return r && Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width / 2 + 20; };
addEventListener('pointerdown', e => { const b = e.target.closest?.('[data-drag]'); if (b && !b.disabled && !e.button) { grab = { id: b.dataset.drag, pic: b.dataset.pic, x: e.clientX, y: e.clientY, el: null }; try { b.releasePointerCapture(e.pointerId); } catch { /* mouse */ } } });
addEventListener('pointermove', e => {
  if (!grab) return;
  if (!grab.el && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 8) { grab.el = new Image(); grab.el.src = `/s/${grab.pic}.webp`; grab.el.className = 'st ghost'; document.body.append(grab.el); }
  if (grab.el) { grab.el.style.left = e.clientX + 'px'; grab.el.style.top = e.clientY + 'px'; $('#plate')?.classList.toggle('over', !!over(e)); }
});
const drop = e => {
  if (!grab) return;
  const g = grab; grab = null; g.el?.remove(); $('#plate')?.classList.remove('over');
  if (g.el) { dragged = Date.now(); if (e.type === 'pointerup' && over(e)) DO.plus({ key: g.id }); }
};
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

// ---- Staying up to date ----

const typing = () => /INPUT|TEXTAREA|SUMMARY/.test(document.activeElement?.tagName ?? '') || !!$('#view details[open]:not([data-paper])');
setInterval(() => {
  const { a, b } = place();
  if (document.hidden || S.busy || grab || S.broken || typing()) return;
  if (['', 'dish', 'plate', 'track', 'ride'].includes(a) || (a === 'kitchen' && b !== 'papers')) load(true);
}, 4000);
// Someone signed in or out in another tab: nothing of the last person's stays on this one.
const newPerson = () => { era++; try { localStorage.setItem(WHO, crypto.randomUUID()); } catch { /* private window */ } };
addEventListener('storage', e => { if (e.key === WHO) { era++; forget(); S.town = S.data = null; S.broken = ''; show().then(() => S.town?.me && ordering() && notice(`You’re signed in as ${S.town.me.name} now.`)); } });
addEventListener('storage', e => {
  if (e.key !== CART) return;
  const was = holds(S.cart);
  S.cart = { ...readCart(), night: S.cart.night };
  if (!S.town) return;
  // Nobody pays for a plate they haven't seen.
  if (was !== holds(S.cart) && ordering() && !S.busy) return void lookAgain();
  draw(); load(true);
});
const lookAgain = (words = '') => go('/plate', true).then(() => notice(`Your plate changed in another tab. ${words}`.trim()));
const ordering = () => ['plate', 'pay'].includes(place().a);
const notice = words => { S.oops = [words, S.oops].filter(Boolean).join(' '); draw(); };

show();
