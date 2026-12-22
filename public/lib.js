import { TZ } from '/settings.js';

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const put = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : v == null || v === false || v === true ? '' : String(v).replace(/[&<>"']/g, c => ESC[c]);
/** Every value put into a template is escaped unless it is itself a template. */
export const html = (s, ...v) => new Raw(s.reduce((a, x, i) => a + put(v[i - 1]) + x));

export const usd = cents => { const d = Math.abs(cents) / 100; return (cents < 0 ? '−$' : '$') + (Number.isInteger(d) ? d.toLocaleString('en-US') : d.toFixed(2)); };
export const about = cents => usd(Math.round(cents / 100) * 100);
export const time = t => new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(t);
export const hour = s => { const [h, m] = s.split(':'); return `${h % 12 || 12}:${m}`; };

/** A sticker. `css` is extra inline style from our own code, never from a person. */
export const st = (name, { alt = '', cls = '', r = 0, css = '' } = {}) => html`<img class="st ${cls}" style="--r:${r}deg;${css}" src="/s/${name}.webp" alt="${alt}" draggable="false">`;
export const pic = d => d.sticker ?? 'pot';
export const bar = (sold, min, cap) => html`<span class="bar" aria-hidden="true"><i style="width:${Math.min(100, sold / cap * 100)}%"></i><u style="left:${Math.min(100, min / cap * 100)}%"></u></span>`;
export const head = (to = '/', title = 'Grubonia') => html`<nav class="head" aria-label="Back"><a href="${to}" aria-label="Back to ${title}"><span aria-hidden="true">←</span>${title}</a></nav>`;
export const dock = body => html`<div class="dock" role="region" aria-label="Next"><div>${body}</div></div>`;
export const oops = message => message && html`<div class="oops" id="oops" role="alert" tabindex="-1">${message}</div>`;
export const field = (label, name, { type = 'text', value = '', hint = '', max = 60, holder = '', auto = 'off', mode = '', required = true } = {}) => html`<label class="field">${label}<input name="${name}" type="${type}" maxlength="${max}" value="${value}" placeholder="${holder}" autocomplete="${auto}" ${mode && html`inputmode="${mode}"`} ${required && html`required`}>${hint && html`<small>${hint}</small>`}</label>`;
