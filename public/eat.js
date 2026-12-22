// What neighbors see.
import { COLORS, COPY, NIGHT, STATE } from '/settings.js';
import { bar, dock, field, head, html, oops, pic, st, usd } from '/lib.js';

export const line = (d, n) => d.status === 'off' ? `${d.cook}’s not cooking this month` : d.left < 1 ? 'Sold out'
  : d.status === 'on' ? `${d.cook}’s cooking. ${n.closed ? `${d.sold} plates` : `${d.left} left`}` : `${d.min - d.sold} more and ${d.cook} cooks`;
export const canAdd = (d, n) => !n.closed && d.status !== 'off' && d.left > 0;
const split = k => k.split(':');
export const cartLines = S => Object.entries(S.cart.items).flatMap(([k, qty]) => { const [id, style = 'classic'] = split(k), d = S.town.dishes.find(d => d.id === id); return d ? [{ key: k, d, style, qty }] : []; });
export const cartTotal = S => cartLines(S).reduce((a, l) => a + l.d.price * l.qty, 0);

const HOW = [
  () => html`<span style="position:relative;display:block;width:210px;aspect-ratio:1;border-radius:50%;background:#fffdf6;box-shadow:inset 0 0 0 16px #e9e1cd">${st('dish-tamales', { r: -8, css: 'position:absolute;inset:14%;width:72%;height:72%' })}</span>`,
  () => html`${st('cook-noi', { css: 'height:190px' })}<span style="width:100%">${bar(19, 20, 30)}<span>1 more and Noi cooks</span></span>`,
  () => html`${st('cook-ben', { css: 'height:170px' })}<span class="alert" style="width:100%">Swap your dish<br>or get your $17 back</span>`,
  () => st('grocery-bag', { r: 5, css: 'height:210px' }),
  () => st('bike', { r: -3, css: 'height:190px' })];

const four = (rows, flip = 1, cls = '') => rows.map(([s, words], i) => html`<li>${st(s, { r: (i % 2 ? 4 : -4) * flip })}${words}</li>`);
const paint = c => html`--t:${c}`;

export function home(S) {
  const { town: { dishes, night: n, me } } = S, own = dishes.filter(d => d.sticker), more = dishes.filter(d => !d.sticker);
  const wide = own.length === 1 ? 9 : { 0: 0, 1: 4, 2: 2 }[own.length % 3]; // whole rows of three, with the odd ones two to a row
  const count = cartLines(S).length, J = COPY.join, A = COPY.act;
  return html`<main class="wrap">${S.town.private && html`<nav class="foot" aria-label="Private copy" style="justify-content:flex-end"><a class="link" href="/desk">Test desk</a></nav>`}<div class="grid">
<header class="tile mast" style="${paint(COLORS.masthead)}"><h1>Grubonia</h1><div><p class="tag">${COPY.tagline}</p><p style="margin-top:12px">${COPY.every}<br>${n.closed ? `Orders are closed. Next one’s ${n.next}.` : `Next one’s ${n.short}`}</p>${dishes.length > 0 && !n.closed && html`<a class="btn" href="/plate">${COPY.start}</a>`}</div><div class="table" aria-hidden="true">${['dish-tamales', 'dish-gyros', 'dish-curry', 'dish-pupusas', 'dish-ramen'].map((s, i) => { const p = [[0, 2, -8], [34, -4, 5], [60, 14, -4], [8, 46, 6], [46, 44, -7]][i]; return st(s, { r: p[2], css: `left:${p[0]}%;top:${p[1]}%` }); })}</div></header>
${n.moved && html`<div class="tile" style="${paint(COLORS.newDish)};grid-column:1/-1"><h2 class="h3">Dinner moved to ${n.moved.to}.</h2></div>`}
${more.map(d => html`<a class="tile dish big" style="${paint(COLORS.newDish)};grid-column:1/-1" href="/dish/${d.id}"><span class="row"><h2 class="h3">${d.dish}</h2><b>${usd(d.price)}</b></span><span>${d.full}</span>${bar(d.sold, d.min, d.cap)}<span class="small">${line(d, n)}</span></a>`)}
${own.map((d, i) => html`<a class="tile dish ${i < wide ? 'big' : ''}" ${own.length === 1 && html`data-one`} style="--t:${d.color};--ti:${d.ink}" href="/dish/${d.id}"><span class="art">${st(d.sticker, { alt: '', cls: 'd', r: d.tilt })}${st(d.face, { cls: 'c', r: 6 })}</span><span class="row"><h2 class="h3">${d.dish}</h2><b>${usd(d.price)}</b></span><span>${d.full}</span>${bar(d.sold, d.min, d.cap)}<span class="small">${line(d, n)}</span></a>`)}
${!dishes.length && html`<div class="tile" style="${paint(COLORS.newDish)};grid-column:1/-1"><h2 class="h3">${n.month}’s menu is open for cooks.</h2><p style="margin-top:8px">Dinner is ${n.day}.</p></div>`}
<section class="tile how" style="${paint(COLORS.how)};--ti:${COLORS.cream}"><div><h2>${COPY.how.title}</h2><div class="dots" role="group" aria-label="Steps">${COPY.how.steps.map((h, i) => html`<button data-do="how" data-i="${i}" aria-label="${h}" ${i === S.how && html`aria-current="step"`}><i></i></button>`)}</div><button class="nextstep" id="how-next" data-do="how" data-i="${(S.how + 1) % 5}">Next</button></div><button class="phone" id="how-phone" data-do="how" data-i="${(S.how + 1) % 5}" aria-label="${COPY.how.steps[S.how]} Next step"><span><strong>${COPY.how.steps[S.how]}</strong>${HOW[S.how]()}</span></button></section>
<section class="tile join" style="${paint(COLORS.join)}"><h2>${J.title}</h2><p style="font-size:20px;margin-top:10px">${J.lead}</p>
<ol class="four">${four(J.do)}</ol><h3>${J.getTitle}</h3>
<ul class="four">${four(J.get, -1)}</ul><p style="margin-bottom:24px">${J.money}</p><a class="btn" href="${me?.cook ? '/kitchen/papers' : '/cooks'}">${J.button}</a></section>
<section class="tile law" style="${paint(COLORS.act)}"><h2>${A.title}</h2><p>${A.text}</p><ul class="four three">${four(A.steps)}</ul><p>${A.cap}</p></section>
<section class="tile law" style="${paint(COLORS.legal)};--ti:${COLORS.cream}"><h2>${COPY.legal.title}</h2><p>${COPY.legal.text}</p><div class="duo">${st('cook-marisol', { r: -4 })}${st('dish-pupusas', { r: 5 })}</div></section></div>
<footer><p>${COPY.footer}</p><p style="margin-top:8px">${STATE.website}</p><nav class="foot" aria-label="You">${me ? html`${me.plate && html`<a class="link" href="/track">My dinner</a>`}${me.cook && html`<a class="link" href="/kitchen/sell">${me.cook.cook}’s kitchen</a>`}${me.rider && html`<a class="link" href="/ride">My ride</a>`}<button class="link" data-do="signOut">Sign out, ${me.name}</button>` : html`<a class="link" href="/sign-in">Sign in</a>`}</nav></footer></main>${
    me?.asked.length ? dock(html`<a class="btn" href="/track">${me.asked[0]}’s not cooking. You choose.</a>`)
      : count ? dock(html`<a class="btn" href="/plate">See my plate, ${usd(cartTotal(S))}</a>`)
        : me?.plate ? dock(html`<a class="btn" href="/track">Follow my dinner</a>`) : ''}`;
}

export function dish(S, id) {
  const n = S.town.night, d = S.town.dishes.find(d => d.id === id);
  if (!d) return lost('That dish isn’t on the menu.');
  const v = d.veganIng && S.vegan, has = v ? d.veganHas : d.has;
  const max = Math.max(0, d.left - cartLines(S).filter(l => l.d.id === id).reduce((a, l) => a + l.qty, 0)), q = Math.min(S.q, Math.max(1, max)), ok = canAdd(d, n) && max > 0;
  return html`${head()}<div style="background:${d.color ?? COLORS.newDish}"><div class="hero">${st(pic(d), { alt: d.dish, r: d.tilt })}</div></div><main class="app gap" style="padding-top:22px"><div><div class="row"><h1>${d.dish}</h1><b class="tot">${usd(d.price)}</b></div><p style="margin-top:8px">${d.get}</p></div>
<div class="item" style="border:0;padding:0">${d.face && st(d.face, { alt: d.cook })}<span>${d.full}<br><span class="soft">${d.say}</span></span></div>
${d.veganIng && html`<div class="pick" role="group" aria-label="Style"><button data-do="style" data-v="0" aria-pressed="${String(!v)}">Classic</button><button data-do="style" data-v="1" aria-pressed="${String(!!v)}">Vegan</button></div>`}
<div>${bar(d.sold, d.min, d.cap)}${line(d, n)}${n.closed && d.status !== 'off' && '. Orders are closed.'}</div><div class="small"><b>${has ? has + '.' : 'Ingredients.'}</b> ${v ? d.veganIng : d.ing}.<p class="soft" style="margin-top:10px">${STATE.label}</p></div></main>${
    dock(ok ? html`<div class="step"><button data-do="q" data-n="-1" aria-label="One less" ${q <= 1 && html`disabled`}>−</button><b>${q}</b><button data-do="q" data-n="1" aria-label="One more" ${q >= max && html`disabled`}>+</button></div><button class="btn" data-do="add" data-key="${id}${v ? ':vegan' : ''}" data-n="${q}">Add, ${usd(d.price * q)}</button>`
      : max < 1 && canAdd(d, n) ? html`<a class="btn alt" href="/plate">The rest are on your plate</a>` : html`<a class="btn alt" href="/">See the dishes</a>`)}`;
}

const SPOTS = [[[50, 50]], [[32, 42], [68, 58]], [[34, 34], [68, 42], [46, 70]], [[32, 34], [68, 34], [34, 68], [68, 68]], [[30, 34], [66, 28], [74, 62], [44, 74], [48, 50]], [[28, 36], [54, 24], [76, 44], [68, 72], [38, 74], [50, 50]]];
export function plate(S) {
  const { town: { dishes, night: n, me }, cart } = S, lines = cartLines(S), total = cartTotal(S);
  const on = lines.flatMap(l => Array(l.qty).fill(l.d)).slice(0, 6), P = SPOTS[on.length - 1], cooks = [...new Set(lines.map(l => l.d.cook))];
  if (n.closed) return html`${head()}<main class="app gap">${st('clock', { css: 'height:210px;margin-inline:auto' })}<h1>Orders are closed.</h1><p>Dinner’s ${n.day}. The next one is ${n.next}.</p></main>${me?.plate ? dock(html`<a class="btn" href="/track">Follow my dinner</a>`) : ''}`;
  return html`${head()}<main class="app gap"><h1 class="unseen">My plate</h1>${oops(S.oops)}<div class="plate" id="plate">${on.length ? on.map((d, i) => st(pic(d), { alt: d.short, r: [-8, 6, -4, 9, -6, 3][i], css: `left:${P[i][0]}%;top:${P[i][1]}%;${on.length < 2 ? 'width:66%' : ''}` })) : html`<p>Drag dinner here</p>`}</div>
<div class="tray">${dishes.map(d => { const ok = canAdd(d, n) && d.left > lines.filter(l => l.d.id === d.id).reduce((a, l) => a + l.qty, 0); return html`<div><button class="drag" data-drag="${d.id}" data-pic="${pic(d)}" tabindex="-1" aria-hidden="true" ${!ok && html`disabled style="opacity:.45"`}>${st(pic(d), { r: d.tilt })}</button><span class="small">${d.short}</span><button class="add" data-do="plus" data-key="${d.id}" ${ok ? html`aria-label="Add ${d.dish}, ${usd(d.price)}"` : html`disabled aria-label="${d.dish}, ${line(d, n)}"`}>${ok ? `+ ${usd(d.price)}` : d.status === 'off' ? 'Not on' : d.left < 1 ? 'Sold out' : 'All yours'}</button></div>`; })}</div>
${!dishes.length && html`<p>No dishes yet for ${n.day}.</p>`}
${lines.length > 0 && html`<div>${lines.map(l => html`<div class="item">${l.d.face ? st(l.d.face, { alt: '' }) : st('pot')}<span><a class="plain" href="/dish/${l.d.id}">${l.d.short}</a><br><span class="soft">${l.d.cook}${l.style === 'vegan' && ', vegan'}, ${usd(l.d.price * l.qty)}</span>${(l.style === 'vegan' ? l.d.veganHas : l.d.has) && html`<br><span class="soft small">${l.style === 'vegan' ? l.d.veganHas : l.d.has}</span>`}</span><div class="step"><button data-do="count" data-key="${l.key}" data-n="-1" aria-label="One less ${l.d.short}">−</button><b>${l.qty}</b><button data-do="count" data-key="${l.key}" data-n="1" aria-label="One more ${l.d.short}" ${lines.filter(x => x.d === l.d).reduce((a, x) => a + x.qty, 0) >= l.d.left && html`disabled`}>+</button></div></div>`)}</div>
<div class="pick" role="group" aria-label="How">${[['bike', 'By bike, free'], ['pickup', 'Pick it up']].map(([w, words]) => html`<button data-do="way" data-v="${w}" aria-pressed="${String(cart.way === w)}">${words}</button>`)}</div>
<div class="pick" role="group" aria-label="When">${NIGHT.slots.map(s => html`<button data-do="slot" data-v="${s}" aria-pressed="${String(cart.slot === s)}">${s}</button>`)}</div>
<div class="box row"><span>${n.day}<br><span class="soft small">${cooks.length > 1 ? `${cooks.length} payments, one to each cook` : 'Paid straight to ' + cooks[0]}</span></span><b class="tot">${usd(total)}</b></div>
${me?.card && html`<div class="row" style="align-items:center"><span class="small">${cart.way === 'bike' ? me.address : 'Picking up'}. Card ${me.card}.</span><a class="link small" href="/pay">Change</a></div>`}
<p class="small soft">If a cook falls short, you swap or get your money back. If they all do, dinner moves to ${n.nextMonth}. ${STATE.website}</p>`}</main>${lines.length ? dock(html`<button class="btn" data-do="pay" ${S.busy && html`disabled`}>${S.busy ? 'Paying…' : `Pay ${usd(total)}`}</button>`) : ''}`;
}

export function pay(S) {
  const { town: { me, cards, pay: kind, night: n }, cart } = S, bike = cart.way === 'bike';
  if (!cartLines(S).length) return plate(S);
  const usable = Object.entries(cards).filter(([k]) => kind === 'pretend' || k.startsWith('pm_card_'));
  const picked = S.form.card ?? usable.find(([, v]) => v.endsWith(', ' + me?.card))?.[0] ?? usable[0][0];
  return html`${head('/plate', 'My plate')}<main class="app"><form class="gap" id="pay" data-form="pay">${oops(S.oops)}<h1>${bike ? 'Where’s dinner going?' : 'Who’s picking up?'}</h1><p>${n.day}, ${cart.slot}<br><span class="soft">${cartLines(S).map(l => `${l.qty} × ${l.style === 'vegan' ? 'Vegan ' + l.d.short.toLowerCase() : l.d.short}`).join(', ')}</span></p>${!me && html`<a class="link" href="/sign-in?to=/pay" style="margin-top:6px">I’ve ordered before</a>`}
${!me && html`${field('Your name', 'name', { value: S.form.name, max: 30, auto: 'given-name' })}`}
${(bike || !me) && field(bike ? 'Your porch' : 'Your address', 'address', { value: S.form.address ?? me?.address, max: 120, auto: 'street-address', holder: '100 Sample Street' })}
${!me && html`${field('Phone', 'phone', { type: 'tel', value: S.form.phone, max: 20, auto: 'tel', holder: '970-555-0123', hint: 'Practice run: use a made-up 555‑01 number.' })}${field('Password', 'password', { type: 'password', max: 200, auto: 'new-password', hint: 'Eight letters or more, to follow your dinner.' })}`}
<fieldset style="border:0;padding:0;margin-inline:0"><legend>Pretend card</legend>${usable.map(([k, v]) => html`<label class="check"><input type="radio" name="card" value="${k}" ${k === picked && html`checked`}>${v}</label>`)}</fieldset></form></main>${dock(html`<button class="btn" form="pay" ${S.busy && html`disabled`}>${S.busy ? 'Paying…' : `Pay ${usd(cartTotal(S))}`}</button>`)}`;
}

export function signIn(S) {
  return html`${head()}<main class="app gap">${oops(S.oops)}${st('dish-pupusas', { r: -4, css: 'height:190px;margin-inline:auto' })}<h1>Good to see you.</h1><form class="gap" id="signin" data-form="signIn">${field('Phone', 'phone', { type: 'tel', value: S.form.phone, max: 20, auto: 'username' })}${field('Password', 'password', { type: 'password', max: 200, auto: 'current-password' })}</form></main>${dock(html`<button class="btn" form="signin" ${S.busy && html`disabled`}>Sign in</button>`)}`;
}

const allergens = d => (d.has || '').replace(/^Contains /, '').replace(/^./, c => c.toUpperCase());
const diff = c => c > 0 ? `${usd(c)} more` : c < 0 ? `${usd(-c)} back` : 'Same price';
const ROAD = [0, 0, 0, -60, 4, 46, 62];
function plateStatus(o, n, tonight, current) {
  const live = o.lines.filter(l => !l.asking), s = live.length ? Math.min(...live.map(l => l.stage)) : 1, bike = o.way === 'bike';
  const undecided = live.filter(l => l.menu === 'short').map(l => l.cook);
  if (n.moved && o.canTakeBack) return [`Dinner moved to ${n.moved.to}.`, 'No cook filled up in time. Your plate’s saved.', s];
  if (!current) return ['Hope it was good.', n.day, s];
  if (tonight && s < 3) return ['Dinner’s tonight.', `${o.slot}, ${bike ? 'by bike' : 'you pick it up'}`, s];
  return [...[['You’re in!', `${n.day}, ${o.slot}, ${bike ? 'by bike' : 'you pick it up'}`], ['One week to go.', o.lines.some(l => l.asking) ? '' : undecided.length ? `${undecided.join(' and ')} is a few plates short and deciding now.` : 'Everyone you picked is cooking.'],
    ['Orders are closed.', 'Your cooks shop Saturday.'], ['They’re cooking.', `${n.day}, ${o.slot}`], ['Packed and hot.', `${n.day}, ${o.slot}`],
    bike ? ['On the bike!', 'Almost there'] : ['Ready on the porch.', 'Come on by'], ['Dinner’s here.', 'Eat it hot']][s], s];
}
function alertBox(l, o, options, n) {
  const picks = options.filter(d => d.id !== l.cookId && d.left >= l.qty).flatMap(d => [{ d, style: 'classic', name: d.short, has: allergens(d) }, ...(d.veganIng ? [{ d, style: 'vegan', name: 'Vegan ' + d.short.toLowerCase(), has: allergens({ has: d.veganHas }) }] : [])]);
  return html`<div class="alert" role="alert"><div class="item" style="border:0;padding:0">${st(l.face ?? 'pot')}<span><h2 class="h3">${l.cook}’s not cooking this month.</h2></span></div><p style="margin-top:12px">${picks.length ? 'Swap' : 'No swaps left for'} your ${l.short.toLowerCase()}${picks.length ? ', or get' : '. Get'} ${usd(l.price * l.qty)} back.</p>
<div class="swap">${picks.map(p => html`<button data-do="swap" data-line="${l.id}" data-cook="${p.d.id}" data-menu="${p.d.menu}" data-style="${p.style}">${st(pic(p.d), { r: p.d.tilt })}<span>${p.name}</span><small class="diff">${diff((p.d.price - l.price) * l.qty)}</small>${p.has && html`<small>${p.has}</small>`}</button>`)}</div>
<button class="btn" data-do="back" data-line="${l.id}">Money back</button><p class="small">No answer by ${n.closeDay.split(',')[0]} night? We’ll refund you.</p></div>`;
}
export function track(S) {
  const { orders, night: n, options, current, tonight } = S.data;
  if (!orders.length) return html`${head()}<main class="app gap">${st('bike', { r: -3, css: 'height:210px;margin-inline:auto' })}<h1>Nothing on the way yet.</h1></main>${dock(html`<a class="btn" href="/plate">Fill my plate</a>`)}`;
  const back = orders.flatMap(o => o.back), gone = done => back.filter(r => r.done === done).reduce((a, r) => a + r.amount, 0);
  if (!orders.some(o => o.lines.length)) return html`${head()}<main class="app gap">${st('coin-purse', { r: -5, css: 'height:230px;margin-inline:auto' })}<h1>${back.every(r => r.done) ? 'Your money’s back.' : 'Your money’s on its way.'}</h1><p>${[gone(true) && `${usd(gone(true))} refunded`, gone(false) && `${usd(gone(false))} on its way`].filter(Boolean).join(', ')}. See you in ${n.moved ? n.month : n.nextMonth}?</p>${dock(html`<a class="btn" href="/">See the dishes</a>`)}</main>`;
  const live = orders.filter(o => o.lines.length), whole = orders.filter(o => !o.lines.length).flatMap(o => o.back); // orders that all went back
  return html`${head()}<main class="app gap">${oops(S.oops)}${live.map((o, i) => {
    const [title, sub, s] = plateStatus(o, n, tonight, current), bike = o.way === 'bike';
    return html`<section class="gap" ${i > 0 && html`style="border-top:1px solid var(--line);padding-top:26px;margin-top:30px"`}><div data-say>${i ? html`<h2>${title}</h2>` : html`<h1>${title}</h1>`}<p class="soft" style="margin-top:6px">${sub}</p></div>
${o.lines.filter(l => l.asking).map(l => alertBox(l, o, options, n))}
${s > 2 && bike && current && html`<div class="road" aria-hidden="true">${st('bike', { css: `left:${ROAD[s]}%` })}</div>`}
${o.swaps.map(w => html`<p data-say>${w.short} it is.${w.more < 0 ? ` ${usd(-w.more)} comes back to you.` : w.more > 0 ? ` ${usd(w.more)} more, paid to ${w.cook}.` : ' Same price.'}</p>`)}
${[...o.back.filter(r => r.why !== 'swapped'), ...(i ? [] : whole)].map(r => html`<p data-say>${usd(r.amount)} ${r.done ? 'went back to your card' : 'is on its way back to you'} for ${r.cook}’s ${r.short.toLowerCase()}.</p>`)}
<div>${o.lines.map(l => html`<div class="item">${st(pic(l), { r: l.tilt })}<span>${l.qty} × ${l.style === 'vegan' && 'Vegan '}${l.style === 'vegan' ? l.short.toLowerCase() : l.short}, ${l.cook}${l.need > 0 && html`<br><span class="soft small">${l.need} more and ${l.cook} cooks</span>`}${l.porch && l.stage < 6 && html`<br><span class="soft small">${l.porch}</span>`}<span class="steps" role="img" aria-label="${['Paid', 'Paid', 'Orders closed', 'Cooking', 'Packed', bike ? 'On the bike' : 'Ready on the porch', 'Handed over'][l.stage]}">${[2, 3, 4, 5, 6].map(k => html`<i class="${k <= l.stage ? 'on' : ''}"></i>`)}</span></span>${l.face && st(l.face)}</div>`)}</div>
<div class="box row"><span>Paid to ${[...new Set(o.lines.map(l => l.cook))].join(', ')}</span><b class="tot">${usd(o.lines.reduce((a, l) => a + l.price * l.qty, 0))}</b></div>
${o.canTakeBack && html`<button class="btn alt" data-do="backMoved" data-order="${o.id}">Money back</button>`}</section>`;
  })}</main>${!current || live.every(o => o.lines.every(l => l.stage === 6)) ? dock(html`<a class="btn" href="/">Order again</a>`) : ''}`;
}

export const lost = (words = 'Nothing on this plate.') => html`${head()}<main class="app gap">${st('pot', { r: -3, css: 'height:210px;margin-inline:auto' })}<h1>${words}</h1></main>${dock(html`<a class="btn" href="/">See the dishes</a>`)}`;
export const broken = S => html`${head()}<main class="app gap">${st('clock', { css: 'height:210px;margin-inline:auto' })}<h1>${S.broken}</h1></main>${dock(html`<button class="btn" data-do="again">Try again</button>`)}`;
