// The real town: five plates to claim, a chair for everyone hungry, and signing in by email.
import { COLORS, COPY, PLACES, STATE } from '/settings.js';
import { dock, field, head, html, oops, st } from '/lib.js';

const T = COPY.table, email = (S, hint) => field('Your email', 'email', { type: 'email', value: S.form.email, max: 254, auto: 'email', holder: 'you@example.com', hint });
/** Long dishes, or long words, get smaller type so they stay on the plate. */
export const long = words => words.length > 24 || /\S{10}/.test(words);
const plate = words => html`<div class="plate"><p ${long(words) && html`data-long`}>${words}</p></div>`;
const full = S => S.town.places.length >= PLACES.length;

export function table(S) {
  const { places, me } = S.town;
  return html`<main class="wrap">${oops(S.oops)}<div class="grid">
<header class="tile mast" style="--t:${COLORS.masthead}"><h1>Grubonia</h1><div><p class="tag">${full(S) ? T.full : T.title}</p><p style="margin-top:12px">${T.when}</p></div>${st('pot', { r: -4, css: 'height:260px;margin:auto' })}</header>
<ul class="places">${PLACES.map(([t, ti], i) => { const p = places[i], css = `--t:${t}${ti ? ';--ti:' + ti : ''}`, inside = html`${plate(p ? p.dish : T.ask)}<span>${p ? p.mine ? 'Your place' : `${p.cook}’s place` : me?.cook ? 'Still open' : 'Take this place'}</span>`; return html`<li>${(p ? !p.mine : me?.cook) ? html`<div class="tile place" style="${css}">${inside}</div>` : html`<a class="tile place" style="${css}" href="${p ? '/kitchen/papers' : '/place'}" id="place-${i}">${inside}</a>`}</li>`; })}</ul>
<section class="tile how" id="chair" style="--t:${COLORS.how};--ti:${COLORS.cream}">${me ? html`<div><h2>${me.cook ? 'You’re in.' : 'You’ve got a chair.'}</h2><p style="margin-top:12px">${T.chair}</p></div><a class="btn" href="${me.cook ? '/kitchen/papers' : '/chair'}">${me.cook ? 'My papers' : 'My chair'}</a>`
    : html`<div><h2>Just hungry? Pull up a chair.</h2><p style="margin-top:12px">${T.chair}</p></div><form class="gap" data-form="hungry">${email(S, '')}<button class="btn" ${S.busy && html`disabled`}>Save me a chair</button></form>`}</section></div>
<footer><p>${T.footer}</p><p style="margin-top:8px">${STATE.website}</p><nav class="foot" aria-label="You">${me ? html`<button class="link" data-do="signOut">Sign out, ${me.name || me.email}</button>` : html`<a class="link" href="/sign-in">Sign in</a>`}</nav></footer></main>`;
}

export function place(S) {
  const { me } = S.town;
  if (me?.cook) return html`${head()}<main class="app gap">${st('pot', { r: -3, css: 'height:210px;margin-inline:auto' })}<h1>You have a place.</h1></main>${dock(html`<a class="btn" href="/kitchen/papers">My papers</a>`)}`;
  if (full(S)) return html`${head()}<main class="app gap">${oops(S.oops)}${st('pot', { r: -3, css: 'height:210px;margin-inline:auto' })}<h1>${T.full}</h1><p>Pull up a chair, and come hungry.</p></main>${dock(html`<a class="btn" href="${me ? '/chair' : '/'}">${me ? 'My chair' : 'Pull up a chair'}</a>`)}`;
  return html`${head()}<main class="app"><form class="gap" id="place" data-form="place">${oops(S.oops)}<div style="width:210px;margin:auto" aria-hidden="true">${plate(S.form.dish || T.ask)}</div><h1>This place could be yours.</h1>
${field('Your dish', 'dish', { value: S.form.dish, max: 40, holder: 'Chicken and dumplings' })}${field('Your full name', 'name', { value: S.form.name ?? me?.name, max: 60, auto: 'name', hint: 'Colorado wants it on your label. The home page shows your first name and your dish.' })}${!me && email(S, 'We’ll send a six-digit code. No password.')}</form></main>${dock(html`<button class="btn" form="place" ${S.busy && html`disabled`}>${me ? 'Hold my place' : 'Send my code'}</button>`)}`;
}

export function signIn(S) {
  return html`${head()}<main class="app"><form class="gap" id="hello" data-form="hello">${oops(S.oops)}${st('dish-pupusas', { r: -4, css: 'height:190px;margin-inline:auto' })}<h1>Good to see you.</h1>${email(S, 'We’ll send a six-digit code. No password.')}</form></main>${dock(html`<button class="btn" form="hello" ${S.busy && html`disabled`}>Send my code</button>`)}`;
}

export function code(S) {
  if (!S.form.email) return signIn(S); // opened again after a reload
  return html`${head('/', 'Grubonia')}<main class="app"><form class="gap" id="code" data-form="code">${oops(S.oops)}<h1>${S.form.practice ? 'Here’s your code.' : 'Check your email.'}</h1><p>${S.form.practice ? html`Practice run: it’s <b>${S.form.practice}</b>. Nothing was sent.` : html`We sent six digits to ${S.form.email}. They work for ten minutes.`}${S.form.dish && !full(S) && ' If a place is still open, it’s yours.'}</p>
<label class="field">Your code<input class="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label><nav class="foot" aria-label="Code"><button type="button" class="link" data-do="newCode">Send a new code</button><a class="link" href="${S.form.dish ? '/place' : '/sign-in'}">Use a different email</a></nav></form></main>${dock(html`<button class="btn" form="code" ${S.busy && html`disabled`}>Come on in</button>`)}`;
}

export function chair(S) {
  const { me, places } = S.town;
  if (!me) return signIn(S);
  return html`${head()}<main class="app gap">${oops(S.oops)}${st('bike', { r: -3, css: 'height:200px;margin-inline:auto' })}<h1>You’ve got a chair.</h1><p>${places.length ? `${places.length} of ${PLACES.length} places at the stove ${places.length === 1 ? 'is' : 'are'} taken. ` : ''}${T.chair} Nothing to pay, nothing to order yet.</p>
<nav class="foot" aria-label="You">${!me.cook && !full(S) && html`<a class="link" href="/place">I cook too</a>`}<button class="link" data-do="leave">Take me off the list</button></nav></main>${!full(S) && dock(html`<button class="btn" data-do="tell">${S.copied === 'tell' ? 'Copied, ready to paste' : 'Tell a cook you know'}</button>`)}`;
}
