// The sample town. Everyone here is made up: last name Sample, 555-01xx phones, SAMPLE registration numbers.
import { DISHES } from '../public/settings.js';
import { hashPass, newSalt } from './api.ts';
import { at } from './time.ts';
import type { Town } from './town.ts';

export const SCENES: Record<string, string> = {
  selling: 'Two weeks out, plates selling',
  papers: 'Five cooks, no papers yet',
  quiet: 'A slow month, nobody fills up',
};
// Kept out of public/settings.js: a cook's phone and address are nobody else's business.
const HOMES: Record<string, [phone: string, address: string]> = { linda: ['970-555-0142', '14 Sample Lane'], ellen: ['970-555-0143', '27 Sample Lane'], nora: ['970-555-0144', '31 Sample Lane'], russ: ['970-555-0145', '8 Sample Lane'], ben: ['970-555-0146', '52 Sample Lane'] };
const PASSWORD = 'sample-dinner';
const NEIGHBORS = 'Ada Paige Sam June Theo Ruth Walt Ivy Gus Lena Otis Meg Hank Nell Roy Cora Abe Dot Felix Wren Iris Joan Kip Lou'.split(' ');
const SOLD: Record<string, Record<string, number>> = {
  selling: { linda: 26, ellen: 16, nora: 19, russ: 24, ben: 9 },
  quiet: { linda: 11, ellen: 6, nora: 8, russ: 9, ben: 4 },
  papers: {},
};

export async function seed(t: Town, scene: string) {
  const salt = newSalt(), pass = await hashPass(PASSWORD, salt), ready = scene !== 'papers';
  if (t.pay.kind === 'pretend') await t.bank().wipe();
  t.wipe();
  t.setMeta('now', at(ready ? '2027-05-24' : '2027-05-03', 10));
  const person = (name: string, phone: string, address: string, rider = 0) =>
    t.one('INSERT INTO users(name, phone, salt, pass, address, rider) VALUES(?,?,?,?,?,?) RETURNING *', name, phone, salt, pass, address, rider)!;
  for (const d of DISHES) {
    const [phone, address] = HOMES[d.id], u = person(d.full, phone, address);
    t.all('INSERT INTO cooks(id, user_id, cook, full, phone, address, county, dish, price, get, ing, has, vegan_ing, vegan_has, meat, min, cap) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      d.id, u.id, d.cook, d.full, phone, address, 'Delta', d.dish, d.price * 100, d.get, d.ing, d.has, d.veganIng ?? '', d.veganHas ?? '', d.meat ?? 0, d.min, d.cap);
  }
  person('Remy Sample', '970-555-0190', '3 Sample Court', 1);
  person('Kit Sample', '970-555-0191', '5 Sample Court', 1);
  const neighbors = NEIGHBORS.map((n, i) => person(n + ' Sample', '970-555-01' + String(i).padStart(2, '0'), `${100 + i} Sample Street`));
  await t.tick();
  if (!ready) { if (t.pay.kind === 'pretend') await t.bank().setSwitch('wait', 40); return; }

  for (const [i, d] of DISHES.entries()) {
    const { account } = await t.pay.openAccount(d.id, d.full, 'http://localhost/kitchen/papers');
    t.all("UPDATE cooks SET class_on='2027-02-11', applied=1, reg_number=?, reg_on='2027-02-20', meat_ok=meat, account=?, bank_ready=1 WHERE id=?", `SAMPLE-000${i + 1}`, account, d.id);
    t.openMenu(t.one('SELECT * FROM cooks WHERE id=?', d.id)!);
  }
  // Spread the plates so most neighbors order from a cook or two. Ada, the first, orders nothing: she's for you to be.
  const plates = new Map<number, { cook: string; menu: number; style: string; qty: number }[]>(), crowd = neighbors.slice(1);
  DISHES.forEach((d, c) => {
    for (let left = SOLD[scene][d.id], k = 0; left > 0; k++) {
      const qty = Math.min(left, [2, 1, 3, 2, 4, 1][k % 6]), who = (c * 5 + k) % crowd.length;
      plates.set(who, [...plates.get(who) ?? [], { cook: d.id, menu: t.one('SELECT max(id) id FROM menus WHERE cook_id=?', d.id)!.id, style: d.veganIng && k % 3 === 1 ? 'vegan' : 'classic', qty }]);
      left -= qty;
    }
  });
  for (const [who, items] of [...plates].sort((a, b) => a[0] - b[0])) {
    const u = crowd[who], saved = await t.pay.saveCard(String(u.id), 'pm_card_visa', '');
    t.all("UPDATE users SET customer=?, card=?, card_name='4242' WHERE id=?", saved.customer, saved.card, u.id);
    const total = items.reduce((a, i) => a + i.qty * DISHES.find(d => d.id === i.cook)!.price * 100, 0);
    await t.order({ ...u, customer: saved.customer, card: saved.card, card_name: '4242' }, { key: 'sample-order-' + u.id, night: t.night()!.date, items, way: who % 3 === 2 ? 'pickup' : 'bike', slot: ['5:30', '6:00', '6:30'][who % 3 === 2 ? 1 : who % 2 * 2], address: u.address, card: '4242', total });
  }
  if (t.pay.kind === 'pretend') await t.bank().setSwitch('wait', 40);
}
