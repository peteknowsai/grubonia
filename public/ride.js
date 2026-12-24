// What the rider sees, the printed labels, and the test desk.
import { STATE, TZ } from '/settings.js';
import { label } from '/kitchen.js';
import { dock, head, html, oops, st, time, usd } from '/lib.js';

export function ride(S) {
  const { night: n, mine, taken, tonight, cooks, drops } = S.data, left = drops.filter(d => !d.done);
  const top = (sticker, title, words) => html`${st(sticker, { r: -3, css: 'height:210px;margin-inline:auto' })}<h1 data-say>${title}</h1>${words && html`<p>${words}</p>`}`;
  const page = (body, foot) => html`${head()}<main class="app gap">${oops(S.oops)}${body}</main>${foot && dock(foot)}`;
  if (taken) return page(top('bike', `${n.day} has a rider.`, `The next one is ${n.next}.`));
  if (!mine) return page(top('bike', `Ride ${n.day}?`, 'Bring the labels, pick up the bags, drop off dinner.'), html`<button class="btn" data-do="take">I’ll ride</button>`);
  if (!n.closed) return page(top('bike', 'You’re riding.', `Your labels and stops are ready ${n.closeDay.split(',')[0]} night.`));
  return page(html`<h1 data-say>${!drops.length ? 'No drop-offs this time.' : !left.length ? 'All delivered.' : tonight ? `${left.length} to drop off.` : `${n.day}`}</h1>
<div><h2 class="h3">Kitchens</h2>${cooks.map(c => html`<div class="item">${st('flyer')}<span>${c.cook}<br><span class="soft small">${c.address}</span><br><a class="link small" href="/labels/${c.id}">${c.boxes} labels</a></span>${c.got ? html`<i class="tick" role="img" aria-label="Picked up">✓</i>` : !c.bags ? html`<span class="soft small">Pickup only</span>` : html`<button class="do" data-do="got" data-cook="${c.id}" ${!(tonight && c.packed) && html`disabled`} aria-label="${c.packed ? `Got ${c.bags} ${c.bags === 1 ? 'bag' : 'bags'} from ${c.cook}` : `${c.cook}, not packed yet`}">${c.packed ? `Got ${c.bags} ${c.bags === 1 ? 'bag' : 'bags'}` : 'Not packed yet'}</button>`}</div>`)}</div>
${drops.length > 0 && html`<div><h2 class="h3">Drop-offs</h2>${drops.map(d => html`<div class="item"><span>${d.name}, ${d.slot}${d.address && html`<br>${d.address}`}<br><span class="soft small">${d.what}</span>${d.out && !d.done && html`<br>Aim for ${time(d.by)}`}${!d.done && !d.out && html`<br><span class="soft small">Waiting on ${d.wait.join(' and ')}</span>`}</span>${d.done ? html`<i class="tick" role="img" aria-label="Delivered">✓</i>${tonight && html`<button class="link" data-do="done" data-order="${d.id}" data-undo="1" aria-label="Undo, ${d.name} doesn’t have it yet">Undo</button>`}` : d.by && html`<div class="two">${d.out && html`<button class="do" data-do="done" data-order="${d.id}" aria-label="Handed over to ${d.name}">Handed over</button>`}<button class="link small" data-do="missed" data-order="${d.id}" data-name="${d.name}" data-what="${d.aboard}" data-lines="${d.lines}" aria-label="Couldn’t deliver, money back for ${d.name}">Couldn’t deliver</button></div>`}</div>`)}</div>`}`);
}

/** Colorado wants its words where the food changes hands. */
export const sign = S => html`${head(S.town.me?.cook ? '/kitchen/papers' : '/', S.town.me?.cook ? `${S.town.me.cook.cook}’s kitchen` : 'Grubonia')}<main><div class="app noprint" style="padding-bottom:20px"><h1>My door sign</h1><p style="margin-top:10px">Colorado wants this up wherever you hand out dinner.</p></div><div class="sign"><h2>Dinner’s here.</h2><p>${STATE.website}</p><p style="font-size:.8em">${STATE.url}</p></div></main>${dock(html`<button class="btn" data-do="print">Print my sign</button>`)}`;

export function labels(S) {
  const d = S.data, sheet = d.labels.flatMap(l => Array(l.count).fill(l));
  return html`${S.town.me?.rider ? head('/ride', 'My ride') : head('/kitchen/papers', `${d.cook}’s kitchen`)}<main><div class="app noprint" style="padding-bottom:20px"><h1>${d.cook}’s labels</h1><p style="margin-top:10px">${d.ready ? `${sheet.length} boxes, ${d.day}.` : 'This is how they’ll look. The full sheet is ready once orders close.'}</p></div><div class="sheet">${(d.ready ? sheet : d.labels).map(label)}</div></main>${d.ready && sheet.length > 0 && dock(html`<button class="btn" data-do="print">Print ${sheet.length} labels</button>`)}`;
}

const when = t => new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(t);
export function desk(S) {
  const d = S.data, a = d.audit, sum = (rows, k) => rows.reduce((n, r) => n + r[k], 0);
  const go = r => r.cook ? '/kitchen/papers' : r.rider ? '/ride' : '/';
  return html`${S.town.private && head()}<main class="desk gap"><h1 style="font-size:44px;padding-top:20px">Test desk</h1>${oops(S.oops)}
<div class="box gap"><p class="tot">${when(d.now)}</p>${d.next && html`<button class="btn" data-do="clock" ${S.busy && html`disabled`}>${d.next.name}: ${when(d.next.at)}</button>`}
<form class="temp" data-form="clock"><label class="field">Or pick a day<input type="date" name="date" required></label><label class="field">Hour<input name="hour" type="number" min="0" max="23" value="9"></label><button class="btn alt" style="width:auto">Go</button></form></div>
<div><h2 class="h3">Start the town over</h2><div class="people" style="margin-top:12px">${Object.entries(d.scenes).map(([k, words]) => html`<button data-do="scene" data-scene="${k}" ${S.busy && html`disabled`}>${words}</button>`)}</div></div>
<div><h2 class="h3">Be someone</h2><div class="people" style="margin-top:12px">${d.people.map(p => html`<button data-do="be" data-user="${p.id}" data-to="${go(p)}" ${S.busy && html`disabled`}>${p.name}<small>${p.dish ?? (p.rider ? 'Rider' : 'Neighbor')}</small></button>`)}</div><p class="small soft" style="margin-top:10px">Or sign in with any phone number and the password sample-dinner.</p></div>
<div><h2 class="h3">${a.ok ? 'Every dollar adds up.' : a.waiting || a.held ? `${a.waiting + a.held} payments still settling.` : 'The books don’t match.'}</h2><p class="small soft" style="margin:8px 0 16px">Payments are ${d.pay === 'pretend' ? 'pretend. The bank below is a stand-in with its own books' : 'in Stripe’s test mode'}.</p><div class="cols"><div class="scroll"><table><caption class="small">Cooks</caption><tr><th>Cook</th><th>Paid</th><th>Back</th><th>Fees</th><th>Groceries</th><th>Kept</th><th>Bank agrees</th></tr>${a.cooks.map(c => html`<tr><td>${c.name}</td><td>${usd(c.charged)}</td><td>${usd(c.back)}</td><td>${usd(c.fees)}</td><td>${usd(c.spent)}</td><td>${usd(c.charged - c.back - c.fees - c.spent)}</td><td>${c.bank == null ? 'Not checked' : c.bank ? 'Yes' : 'NO'}</td></tr>`)}<tr><th>All</th><td>${usd(sum(a.cooks, 'charged'))}</td><td>${usd(sum(a.cooks, 'back'))}</td><td>${usd(sum(a.cooks, 'fees'))}</td><td>${usd(sum(a.cooks, 'spent'))}</td><td></td><td></td></tr></table></div>
<div class="scroll"><table><caption class="small">Neighbors</caption><tr><th>Neighbor</th><th>Paid</th><th>Back</th><th>On their plates</th></tr>${a.neighbors.map(p => html`<tr><td>${p.name}</td><td>${usd(p.charged)}</td><td>${usd(p.back)}</td><td>${usd(p.plates)}</td></tr>`)}<tr><th>All</th><td>${usd(sum(a.neighbors, 'charged'))}</td><td>${usd(sum(a.neighbors, 'back'))}</td><td>${usd(sum(a.neighbors, 'plates'))}</td></tr></table></div></div></div>
${d.pay === 'pretend' && html`<button class="btn alt" data-do="bank" data-down="${d.down ? 0 : 1}">${d.down ? 'Switch the pretend bank back on' : 'Switch the pretend bank off'}</button>`}</main>`;
}
