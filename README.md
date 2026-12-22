# Grubonia

A taste of your town. Neighbors order home cooking from people nearby, one Sunday a month.
Home cooks sell out one dinner before they shop.

This version runs on one Mac, with sample people and pretend money.

## Open it

```sh
npm install   # first time only
npm start
```

- The town: http://localhost:8027
- The test desk: http://localhost:8027/desk. Move the clock, be any sample person, start the month over, and see that every dollar adds up.

Every sample person signs in with their phone number and `sample-dinner`.

## Change it

Dates, prices, minimums, words and tile colors are all in [public/settings.js](public/settings.js).
After changing a price, minimum or dish, press "Start the town over" on the test desk.

## Check it

```sh
npm run check   # types, then money, privacy, calendar and one whole pretend month
npm run walk    # the real screens in Chrome, by touch, mouse and keyboard
```

## How it's built

One Cloudflare Worker, run locally by Wrangler. `src/town.ts` is the town's database and every rule about plates, nights and money.
`src/payments.ts` is the one way money moves: a pretend Stripe (`src/pretend.ts`) or Stripe Connect with a test key.
The screens in `public/` are plain JavaScript.

**Test payments only.** The app won't start if it finds a live Stripe key. To use Stripe's test mode, put a test key in `.dev.vars` as `STRIPE_SECRET_KEY`. That adapter has not been run against Stripe yet.
