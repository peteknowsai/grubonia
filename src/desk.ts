// The test desk: a clock you can move, sample people to be, and a check that every dollar adds up.
// It only exists when TEST_DESK is on and the app is opened on this machine.
import { signIn } from './api.ts';
import { seed, SCENES } from './seed.ts';
import { addDays, at, checkAt, chooseBy, closeAt } from './time.ts';
import { Oops, type Row, type Town } from './town.ts';

const stops = (date: string): [string, number][] => [
  ['One week out', checkAt(date)], ['Short cooks’ time is up', chooseBy(date)], ['Orders close', closeAt(date)],
  ['Saturday, shopping', at(addDays(date, -1), 9)], ['Sunday, cooking starts', at(date, 14)], ['Sunday, dinner’s packed', at(date, 17, 20)],
  ['Sunday, on the road', at(date, 17, 45)], ['Monday', at(addDays(date, 1), 9)],
];

export async function desk(t: Town, method: string, what: string, body: Row, headers: Headers, secure: boolean) {
  if (!t.testDesk) throw new Oops('Nothing here.', 404);
  if (method === 'POST') {
    if (what === 'start') {
      if (!(body.scene in SCENES)) throw new Oops('Which town?', 400);
      await seed(t, body.scene);
    } else if (what === 'clock') {
      const to = body.to === 'next' ? stops(t.night()!.date).find(([, at]) => at > t.now())?.[1] : typeof body.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(body.date) ? at(body.date, Number(body.hour) || 0, Number(body.minute) || 0) : NaN;
      if (!Number.isFinite(to)) throw new Oops('When?', 400);
      if (to! < t.now()) throw new Oops('The clock only goes forward. Start the town over to go back.');
      t.setMeta('now', to!);
      await t.tick();
    } else if (what === 'be') {
      const u = t.one('SELECT id FROM users WHERE id=?', Number(body.user));
      if (!u) throw new Oops('Who?', 404);
      headers.set('set-cookie', await signIn(t, u.id, secure));
    } else if (what === 'bank') {
      if (t.pay.kind !== 'pretend') throw new Oops('Only the pretend bank has a switch.');
      await t.bank().setSwitch('down', body.down ? 1 : 0);
      t.setMeta('down', body.down ? 1 : 0);
      await t.tick();
    } else throw new Oops('Nothing here.', 404);
  }
  const n = t.night()!, next = stops(n.date).find(([, at]) => at > t.now());
  return {
    now: t.now(), night: n.date, moved: n.moved_from, next: next ? { name: next[0], at: next[1] } : null, scenes: SCENES, empty: !t.meta('now'),
    pay: t.pay.kind, down: t.meta('down') === '1', audit: await t.audit(),
    people: t.all('SELECT u.id, u.name, u.phone, u.rider, u.sample, c.id cook, c.dish FROM users u LEFT JOIN cooks c ON c.user_id=u.id ORDER BY c.id IS NULL, u.rider DESC, u.id'),
  };
}
