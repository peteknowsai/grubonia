// What cooks see: papers, selling, cooking, earned.
import { COLORS, COPY, DISHES, MENU, STATE } from '/settings.js';
import { lost } from '/eat.js';
import { about, bar, dock, field, head, hour, html, oops, pic, st, time, usd } from '/lib.js';

const stepper = (name, label, value, { low = MENU.minLow, high, off, by = 2 }) => html`<div class="row" style="align-items:center"><span>${label}</span><div class="step"><button type="button" data-do="${name}" data-n="-${by}" aria-label="${label}: fewer" ${(off || value <= low) && html`disabled`}>−</button><b>${value}</b><button type="button" data-do="${name}" data-n="${by}" aria-label="${label}: more" ${(off || value >= high) && html`disabled`}>+</button></div></div>`;

export function cooks(S) {
  return html`${head()}<main class="app"><form class="gap" id="start" data-form="start">${oops(S.oops)}${st('pot', { r: -3, css: 'height:210px;margin-inline:auto' })}<h1>What do people always ask you to make?</h1>
${field('Your dish', 'dish', { value: S.form.dish, max: 40, holder: 'Peach cobbler' })}${!S.town.me && field('Your name', 'name', { value: S.form.name, max: 30, holder: 'First name', auto: 'given-name' })}
${stepper('startMin', 'Cook if you sell', S.startMin, { high: MENU.minHigh })}
<a href="/see/papers" class="link">See ${DISHES[0].cook}’s kitchen</a></form></main>${dock(html`<button class="btn" form="start">Start with my dish</button>`)}`;
}
export function cooksYou(S) {
  return html`${head('/cooks', 'My dish')}<main class="app"><form class="gap" id="you" data-form="you">${oops(S.oops)}<h1>Where do you cook, ${(S.form.name || 'chef').trim().split(/\s+/)[0]}?</h1>
${field('Your kitchen’s address', 'address', { value: S.form.address, max: 120, auto: 'street-address', holder: '200 Sample Lane', hint: 'Only your rider and people picking up see it.' })}
${field('Phone', 'phone', { type: 'tel', value: S.form.phone, max: 20, auto: 'tel', holder: '970-555-0123', hint: 'It goes on your label. Practice run: use a made-up 555‑01 number.' })}
${field('Password', 'password', { type: 'password', max: 200, auto: 'new-password', hint: 'Eight letters or more.' })}
<a class="link" href="/sign-in?to=/cooks">I have an account</a></form></main>${dock(html`<button class="btn" form="you" ${S.busy && html`disabled`}>Next, my papers</button>`)}`;
}

const TABS = [['papers', 'Papers'], ['sell', 'Sell'], ['cook', 'Cook'], ['earned', 'Earned']];
export function kitchen(S, tab, base = '/kitchen') {
  const k = S.data, view = { papers, sell, cook, earned }[tab];
  if (!view) return lost();
  const [body, foot] = view(S, k, base !== '/kitchen');
  return html`${head(base === '/kitchen' ? '/' : '/cooks', `${k.cook.cook}’s kitchen`)}<main class="app gap"><nav class="tabs" aria-label="Kitchen">${TABS.map(([t, words]) => html`<a href="${base}/${t}" ${t === tab && html`aria-current="page"`}>${words}</a>`)}</nav>${oops(S.oops)}${body}</main>${foot && dock(foot)}`;
}

export const label = l => html`<div class="label"><h2>${l.dish}</h2><p><b>Made ${l.made.replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1')}</b></p><p><b>Ingredients:</b> ${l.ing.replace(/^./, c => c.toLowerCase())}</p><p><b>${l.full}</b>, ${l.county} County<br>${l.phone}<br>Registration ${l.number}</p><p>${STATE.label}</p><p>${STATE.url}</p></div>`;

function papers(S, k, tour) {
  const { cook: c, missing, menu: m } = k, has = x => !missing.includes(x), live = m && !m.over && m.status !== 'off';
  const waiting = missing.length === 1 && missing[0] === 'number' && c.applied && !c.reg_number, nextUp = missing[0];
  const paper = (id, sticker, title, body, state) => {
    const ok = has(id), row = html`${st(sticker)}<span>${title}${state && html`<br><span class="soft small">${state}</span>`}</span>${ok ? html`<i class="tick" aria-label="Done">✓</i>` : body && id === nextUp && html`<span class="next">Next</span>`}`;
    return tour || !body ? html`<div class="item">${row}</div>` : html`<details class="paper" data-paper="${id}" ${(S.open ?? nextUp) === id && html`open`}><summary class="item">${row}</summary>${body}</details>`;
  };
  const save = html`<button class="btn" ${S.busy && html`disabled`}>Save</button>`, out = (to, words) => html`<a class="link" href="${to}" target="_blank" rel="noreferrer">${words}</a>`;
  return [html`<h1 data-say>${!missing.length ? 'All set to sell.' : waiting ? 'Waiting on Colorado.' : 'Let’s get you set.'}</h1><div>
${paper('dish', pic(c), c.dish, live ? null : html`<form class="gap" data-form="dish">${field('Your dish', 'dish', { value: c.dish, max: 40 })}${field('Price, in dollars', 'price', { value: c.price ? c.price / 100 : '', mode: 'numeric', max: 3 })}${field('One plate is', 'get', { value: c.get, holder: 'Three tamales' })}
<label class="field">Every ingredient<textarea name="ing" maxlength="600" required placeholder="Peaches, flour (wheat), butter (milk), sugar">${c.ing}</textarea></label>${field('Allergens', 'has', { value: c.has, max: 120, holder: 'Contains wheat and milk', hint: 'Or say None.' })}${field('Your county', 'county', { value: c.county, max: 40, holder: 'Delta' })}
<label class="check"><input type="checkbox" name="meat" ${!!c.meat && html`checked`}>It has meat</label>${save}</form>`)}
${paper('class', 'thermometer', 'Food safety class', html`<form class="gap" data-form="class"><p class="small">Pick one that covers time and temperature. You’ll need the certificate to register.</p>${out(k.links.training, 'See Colorado’s list')}
${field('Day you finished', 'day', { type: 'date', value: c.class_on })}<label class="check"><input type="checkbox" name="covers" required ${!!c.class_on && html`checked`}>It covered time and temperature</label>${save}</form>`)}
${paper('number', 'certificate', 'Colorado registration', html`<form class="gap" data-form="number"><p class="small">You sign up on Colorado’s own page, once a year. We couldn’t find a published fee.</p>${out(k.links.register, 'Open Colorado’s page')}
${!c.applied && html`<button type="button" class="btn alt" data-do="applied">I’ve sent it in</button>`}${field('Your number', 'number', { value: c.reg_number, max: 40, holder: 'SAMPLE-0123', hint: 'Practice run: make one up that starts with SAMPLE-.' })}${field('Day you registered', 'day', { type: 'date', value: c.reg_on || k.today })}${save}</form>`, !has('number') && (c.reg_number && c.class_on ? 'Runs out before dinner. Renew it, then save the new date.' : !!c.applied && 'Sent in. Add your number when it comes.'))}
${!!c.meat && paper('meat', 'grocery-bag', 'My meat comes from an inspected source', html`<div class="gap in">${out(k.links.meat, 'What Colorado says')}<button class="btn" data-do="meat">Yes, it does</button></div>`)}
${paper('bank', 'coin-purse', has('bank') ? 'Bank connected' : 'Connect your bank', has('bank') ? null : html`<div class="gap in"><p class="small">${k.bankIsPretend ? 'A pretend bank for now. No real money moves.' : 'You’ll finish on Stripe’s test page.'}</p><button class="btn" data-do="bank">Connect my bank</button></div>`)}
${paper('number', 'flyer', has('number') ? 'Labels, coming with your rider' : 'Labels, once your number’s in', null)}</div>
${has('number') && has('dish') && html`${label({ dish: c.dish, made: k.night.date, ing: c.ing, full: c.full, county: c.county, phone: c.phone, number: c.reg_number })}${!tour && html`<a class="link" href="/labels/${c.id}">See my label sheet</a>`}`}`,
    !tour && !missing.length && k.canOpen && html`<button class="btn" data-do="open" ${S.busy && html`disabled`}>Put it on the menu for ${k.opensFor}</button>`];
}

const fill = (words, k) => words.replace(/\{(\w+)\}/g, (_, w) => ({ dish: k.cook.inPost ?? k.cook.dish, price: k.menu.price / 100, day: k.night.day, left: k.menu.cap - k.menu.taken, need: k.menu.min - k.menu.sold })[w] ?? '');
export const posts = k => k.menu ? COPY.posts[k.menu.status === 'on' ? (k.menu.cap <= k.menu.taken ? 'full' : 'on') : 'selling'].map(([to, words]) => { const s = fill(words, k); return [to, s.replace(/(^|[.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase())]; }) : [];
const who = o => html`${o.name}${o.style === 'vegan' && ', vegan'}`;

function sell(S, k, tour) {
  const { menu: m, night: n, cook: c } = k;
  if (!m || (m.over && k.canOpen)) return [html`${st(pic(c), { css: 'height:220px;margin-inline:auto' })}<h1>${k.missing.length ? 'Papers first.' : 'Ready when you are.'}</h1>`, k.missing.length ? html`<a class="btn" href="/kitchen/papers">My papers</a>` : html`<button class="btn" data-do="open">Put it on the menu for ${k.opensFor}</button>`];
  const short = m.min - m.sold, full = m.taken >= m.cap, off = m.status === 'off', closed = n.closed || off;
  const title = off ? 'Not this month.' : m.status === 'on' ? (full ? 'Sold out!' : 'You’re cooking!') : `${short} short.`;
  const words = off ? 'Your neighbors get to swap or get their money back.' : m.status === 'on' ? `${usd(m.sold * m.price)} paid. Shop Saturday, cook Sunday.` : m.status === 'short' ? '' : n.moved ? `Dinner moved to ${n.moved.to}. Everyone gets another month to fill up.` : `${n.checkDay} is the day we count.`;
  return [html`<div class="tile" style="--t:${c.color ?? COLORS.newDish};--ti:${c.ink ?? COLORS.ink}">${st(pic(c), { alt: c.dish, r: c.tilt, css: 'height:220px;width:100%' })}${bar(m.sold, m.min, m.cap)}<b>${m.sold} ${m.sold === 1 ? 'plate' : 'plates'} sold</b></div><div data-say><h1>${title}</h1>${words && html`<p style="margin-top:10px">${words}</p>`}</div>
${m.status === 'short' && html`<div class="alert gap"><p>Choose by ${n.chooseDay.split(',')[0]} at 9 AM. After that, they swap.</p><div class="pick"><button data-do="choose" data-cook="1">Cook anyway</button><button data-do="choose" data-cook="0">Let them swap</button></div></div>`}
${!off && html`<div>${stepper('min', 'Cook if I sell', m.min, { high: Math.min(MENU.minHigh, m.cap), off: m.status !== 'selling' || closed, by: 1 })}<div style="height:12px"></div>${stepper('cap', 'Most I’ll make', m.cap, { low: Math.max(m.min, m.taken), high: MENU.capHigh, off: closed, by: 1 })}</div>`}
${!closed && html`<div class="gap"><h2 class="h3">Posts to copy</h2>${posts(k).map(([to, words], i) => html`<div class="post"><b>${to}</b><p>${words}</p><button class="link" data-do="copy" data-i="${i}">${S.copied === i ? 'Copied, ready to paste' : 'Copy'}</button></div>`)}</div>`}
${m.orders.length > 0 && html`<div><h2 class="h3">Orders</h2>${m.orders.map(o => html`<div class="item"><span>${who(o)}</span><b>${o.qty}</b></div>`)}</div>`}
${!off && !m.over && !tour && html`<details class="paper"><summary class="item"><span class="soft">Can’t cook after all?</span></summary><div class="gap in"><p>${m.sold ? (n.closed ? 'Everyone gets their money back.' : 'Your neighbors get to swap or get their money back.') : 'You’ll come off the menu.'}</p><button class="btn alt" data-do="drop">Take me off this month</button></div></details>`}
${off && k.canOpen && !k.missing.length && html`<button class="btn alt" data-do="open">Put it back on for ${k.opensFor}</button>`}`,
    !closed && html`<button class="btn" data-do="copy" data-i="0" data-share="1">${S.copied === 'share' ? 'Copied, ready to paste' : 'Share my menu'}</button>`];
}

const spent = (S, k) => html`<form class="temp" data-form="spent" style="margin-top:20px"><label class="field">What groceries cost<input name="dollars" inputmode="decimal" maxlength="8" required value="${k.money?.spent == null ? '' : k.money.spent / 100}" style="background:var(--card);color:inherit;border-color:var(--edge)"></label><button class="btn alt" style="width:auto">Save</button></form>`;

function cook(S, k, tour) {
  const { menu: m, night: n } = k;
  if (!m || m.status === 'off') return [html`${st('clock', { css: 'height:210px;margin-inline:auto' })}<h1>${m ? 'Not this month.' : 'Nothing to cook yet.'}</h1>`];
  const plan = from => html`<div>${m.plan.slice(from).map(p => html`<div class="item"><b>${hour(p.time)}</b><span>${p.what}</span></div>`)}</div>`;
  if (!n.closed) return [html`${st('grocery-bag', { r: 3, css: 'height:210px;margin-inline:auto' })}<h1>Your list is ready Friday night.</h1><p>Then you’ll know how many plates to shop for.</p>${plan(0)}`];
  if (m.over) return [html`${st('pot', { r: -3, css: 'height:210px;margin-inline:auto' })}<h1>${m.sold ? 'That’s a wrap.' : 'No dinner went out.'}</h1><p>${m.sold ? `${m.sold} plates, ${n.day}.` : 'Everyone got their money back.'}</p>`, html`<a class="btn" href="/kitchen/earned">See what I earned</a>`];
  const list = html`<div class="list">${m.list.map((x, i) => html`<label class="item"><input type="checkbox" data-do="shop" data-i="${i}" ${x.got && html`checked`}><span>${x.item}</span><b>${x.amount}</b></label>`)}</div>`;
  if (!m.tonight) return [html`${st('grocery-bag', { r: 3, css: 'height:190px;margin-inline:auto' })}<h1>Shop for ${m.sold} plates.</h1>${list}${spent(S, k)}`];
  const at = m.steps, last = m.plan.length - 1, p = m.plan[Math.min(at, last)], hold = at === last - 1, waiting = m.orders.filter(o => !o.packed), out = m.orders.filter(o => !o.gone);
  const record = m.temps.length > 0 && html`<div><h2 class="h3">Temperatures</h2>${m.temps.map(t => html`<div class="item"><b>${time(t.at)}</b><span>${m.plan[t.step].what}</span><b>${t.f}°F</b></div>`)}</div>`;
  if (at < last) return [html`<div class="tile gap" style="--t:${COLORS.cook}">${st(hold ? 'thermometer' : 'pot', { r: -3, css: 'height:150px' })}<p>${hour(p.time)}</p><h1 data-say>${p.what}</h1><p>${p.note}</p><form data-form="step" class="gap">${p.temp && html`<div class="temp"><label class="field">Temperature, °F<input name="f" inputmode="decimal" maxlength="5" required></label></div>`}<button class="btn" ${S.busy && html`disabled`}>Done</button></form></div>${plan(at + 1)}${record}
${m.list.length > 0 && html`<details class="paper"><summary class="item"><span class="soft">Shopping list</span></summary>${list}</details>`}`];
  return [html`${st(waiting.length ? 'grocery-bag' : 'bike', { r: -3, css: 'height:200px;margin-inline:auto' })}<h1 data-say>${!m.orders.length ? 'No bags tonight.' : waiting.length ? p.what + '.' : out.length ? 'Bags are ready.' : 'All handed over.'}</h1>${waiting.length > 0 && html`<p>${p.note}</p>`}
<div class="list">${m.orders.map(o => o.gone ? html`<div class="item"><i class="tick" role="img" aria-label="Handed over">✓</i><span>${who(o)}<br><span class="soft small">${o.way === 'bike' ? 'On the bike' : 'Picked up'}</span></span><b>${o.qty}</b>${o.way === 'pickup' && html`<button class="link" data-do="handed" data-line="${o.line}" data-undo="1" aria-label="Undo, ${o.name} hasn’t picked up">Undo</button>`}</div>`
    : html`<div class="item"><label class="check" style="flex:1"><input type="checkbox" data-do="pack" data-line="${o.line}" ${o.packed && html`checked`}><span>${who(o)}<br><span class="soft small">${o.way === 'bike' ? 'Bike' : 'Pickup'}, ${o.slot}</span></span></label><b>${o.qty}</b>${o.packed && o.way === 'pickup' && html`<button class="link" data-do="handed" data-line="${o.line}" aria-label="Handed over to ${o.name}">Handed over</button>`}</div>`)}</div>${record}`,
    !out.length && !tour && html`<a class="btn" href="/kitchen/earned">See what I earned</a>`];
}

function earned(S, k, tour) {
  const b = k.money;
  if (!b) return [html`${st('coin-purse', { r: -5, css: 'height:210px;margin-inline:auto' })}<h1>Nothing yet.</h1>`];
  const row = (words, n) => html`<div class="row"><span>${words}</span><span class="num">${n}</span></div>`;
  return [html`${st('coin-purse', { r: -5, css: 'height:210px;margin-inline:auto' })}<h1>${b.final && b.spent != null ? 'You kept' : 'So far,'} ${about(b.kept)}.</h1><p class="soft">${b.day}</p><div class="box gap" style="--gap:8px">${row(`${b.plates} plates`, usd(b.got - b.back))}${row('Card fees', usd(-b.fees))}${row('Groceries', b.spent == null ? 'Add below' : usd(-b.spent))}${b.back > 0 && html`<p class="small soft">${usd(b.back)} went back to neighbors. The card company keeps its fee on those.</p>`}</div>
${!tour && b.final && spent(S, k)}<p class="small soft">A first payout can take 7 to 14 days to reach your bank.</p>`,
    k.canOpen && !k.missing.length && html`<button class="btn" data-do="open">Cook again ${k.opensFor}</button>`];
}

/** Linda's kitchen, for cooks looking around. Made up from settings.js: nothing here comes from a real kitchen. */
export function tour(tab) {
  const d = DISHES[0], sold = 26, stage = tab === 'cook' || tab === 'earned';
  const n = { date: '2027-06-06', day: 'Sunday, June 6', checkDay: 'Sunday, May 30', closed: stage, moved: null };
  const got = sold * d.price * 100, fees = 1354, groceries = 10400;
  return {
    cook: { ...d, county: 'Delta', phone: '970-555-0199', price: d.price * 100, reg_number: 'SAMPLE-0000', class_on: '2027-02-11', applied: 1 }, missing: [], night: n, canOpen: false, links: {},
    menu: { status: 'on', min: d.min, cap: d.cap, price: d.price * 100, sold, taken: sold, steps: 0, tonight: true, temps: [], list: [], orders: [['Paige', 4], ['Sam', 2], ['June', 2]].map(([name, qty], id) => ({ id, name, qty, way: 'bike', slot: '6:00' })),
      plan: d.plan.map(([time, what, note]) => ({ time, what, note: note.replace(/\{(\d)\}/, (_, x) => sold * x) })) },
    money: { got, back: 0, fees, spent: groceries, kept: got - fees - groceries, plates: sold, day: n.day, final: true },
  };
}
