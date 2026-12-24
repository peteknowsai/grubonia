// The one place for dates, copy, prices, minimums and tile colors.
// Both the server (src/) and the screens (public/) read this file.

export const NAME = 'Grubonia';
export const TZ = 'America/Denver';
export const COUNTY = 'Delta'; // Paonia's county, which Colorado wants on every label

export const NIGHT = {
  weekday: 0, nth: 1, // first Sunday of the month
  checkDaysBefore: 7, checkHour: 9, // the day every cook at their minimum is on
  choiceHours: 24, // how long a short cook has to choose before orders move
  closeDaysBefore: 2, closeHour: 21, // orders close Friday, 9 at night
  slots: ['5:30', '6:00', '6:30'],
  // The goal the rider sees. The app never blocks or refunds on it. Colorado's own limit is two hours, one trip:
  // https://cdphe.colorado.gov/dehs/cf/2027-tamale-act/frequently-asked-questions (read December 22, 2026).
  tripHours: 2,
};

export const MENU = { min: 20, minLow: 6, minHigh: 60, capHigh: 100, priceHigh: 60 };

// If no cook reaches their minimum the night moves a month.
// 'move': paid orders move with it, and neighbors can take the money back in one tap.
// 'refund': everyone is refunded right away.
export const ALL_SHORT = /** @type {'move' | 'refund'} */ ('move');

export const SAMPLES_ONLY = true; // sample people only: 555-01xx phones, SAMPLE registration numbers

export const LINKS = {
  training: 'https://cdphe.colorado.gov/dehs/cf/2027-tamale-act/food-safety-training',
  register: 'https://myhealthdepartment.com/colorado',
  act: 'https://cdphe.colorado.gov/dehs/cf/2027-tamale-act',
  meat: 'https://cdphe.colorado.gov/dehs/cf/2027-tamale-act/food-eligibility',
};

// The state's words. Do not edit without rechecking
// https://cdphe.colorado.gov/dehs/cf/2027-tamale-act/labeling (read December 21, 2026).
export const STATE = {
  label: 'This product was produced in a home kitchen that is not subject to state licensure or inspection and that may also process common food allergens such as tree nuts, peanuts, eggs, soy, wheat, milk, sesame, fish, and crustacean shellfish. This product is not intended for resale.',
  website: 'This product was produced in a home kitchen that is not subject to state licensure or inspection. This product is not intended for resale.',
  url: 'cdphe.colorado.gov/dehs/cottage-foods',
};

export const COLORS = {
  masthead: '#f6c445', how: '#16302b', join: '#cdd3ff', act: '#bfe3d6', legal: '#23418c',
  newDish: '#dceaf4', cream: '#fff6e0', ink: '#16302b',
};

/** The real town's five places: tile color, then ink if it isn't dark. */
export const PLACES = [['#cdd3ff'], ['#23418c', '#fff6e0'], ['#bfe3d6'], ['#b2371f', '#fff6e0'], ['#f6c445']];

export const COPY = {
  table: {
    title: 'Five plates to fill. One could be yours.',
    full: 'Five plates, five cooks.',
    when: 'Paonia, first Sunday of every month',
    ask: 'What would you make?',
    chair: 'We’ll email you when the first dinner opens.',
    tell: 'Grubonia has five plates to fill in Paonia, and one could be yours. What do people always ask you to make? {site}',
    footer: 'Made in home kitchens in Paonia.',
  },
  notAllowed: 'Colorado leaves these out: raw milk, alcohol, cannabis or CBD, home-canned low-acid food, food you ferment or pickle that has to stay cold, and food you smoke, cure or vacuum-pack to preserve it. Smoking for flavor is fine.',
  classFacts: 'Colorado State University Extension teaches one online. About 3½ hours, about $50.',
  tagline: 'A taste of your town.',
  every: 'First Sunday of every month',
  start: 'Fill my plate',
  how: {
    title: 'How dinner happens',
    steps: ['Pick a dish.', 'Cooks go live at 20 plates.', 'Ben’s short. You choose.', 'Orders close Friday night.', 'Dinner’s Sunday.'],
  },
  join: {
    title: 'We’re looking for our first five chefs.',
    lead: 'Want to be one? You’d be a charter member.',
    do: [['dish-pupusas', 'Pick your one dish'], ['thermometer', 'Take the food safety class, $50'], ['certificate', 'Register with Colorado'], ['pot', 'Cook one night']],
    getTitle: 'What you get',
    get: [['coin-purse', 'Sold before you shop'], ['certificate', 'Your papers, one at a time'], ['flyer', 'Your own page and posts'], ['bike', 'A rider to deliver it']],
    money: 'Every dollar but the card fee is yours.',
    button: 'Start with my dish',
  },
  act: {
    title: 'Thank the Tamale Act.',
    text: 'Since January 1, Colorado lets you sell hot dinners from your own kitchen. Three things make it official, and we walk you through each one.',
    steps: [['thermometer', 'Take a food safety course'], ['certificate', 'Register every year'], ['flyer', 'Label every box']],
    cap: 'You can sell up to $150,000 a year.',
  },
  legal: {
    title: 'Is this legal? Yep.',
    text: 'Every cook has taken a food safety course and is registered with Colorado. The state doesn’t inspect home kitchens, so each box tells you what’s in it, who made it and where to look them up.',
  },
  footer: 'Made in home kitchens. You pay each cook directly. Sample cooks and pretend money.',
  pack: 'Keep hot food at 135°F or hotter, and cold food at 41°F or colder.',
  labels: 'Your rider brings the labels. Stick one on each box.',
  // Ready-written posts. {dish} {price} {day} {short} {left} {need} {site} are filled in.
  posts: {
    selling: [
      ['Tell your street', 'I’m making {dish} on {day}. ${price}. Order by Friday night on Grubonia.'],
      ['Ask a friend', '{need} more and I’m cooking {dish} on {day}. Want one? It’s on Grubonia.'],
    ],
    on: [
      ['Tell your street', 'I’m making {dish} on {day}. ${price}. Order by Friday night on Grubonia.'],
      ['Last call', 'It’s happening! {left} plates of {dish} left for {day}. Orders close Friday night on Grubonia.'],
    ],
    full: [['Say thanks', 'Sold out! Thank you. {dish}, {day}. See you Sunday.']],
  },
};

// The launch cooks. Made-up people, one dish each. Prices are whole dollars.
export const DISHES = [
  { id: 'linda', cook: 'Linda', full: 'Linda Carver',
    dish: 'Green chile pork tamales', inPost: 'green chile pork tamales', short: 'Tamales', price: 15, min: 20, cap: 40, get: 'Three tamales', say: 'A Christmas Eve tradition.',
    ing: 'Pork, masa (corn, water, lime), roasted green chile, lard, garlic, cumin, salt', has: '', meat: 1,
    sticker: 'dish-tamales', face: 'cook-linda', color: '#cdd3ff', ink: '#16302b', tilt: -5 },
  { id: 'ellen', cook: 'Ellen', full: 'Ellen Hart',
    dish: 'Colorado lamb gyros', short: 'Gyros', price: 18, min: 12, cap: 24, get: 'Two gyros', say: 'Learned over a summer in Greece.',
    ing: 'Lamb, pita (wheat, water, yeast, salt), yogurt (milk), tomato, onion, cucumber, garlic, dill, lemon', has: 'Contains wheat and milk', meat: 1,
    sticker: 'dish-gyros', face: 'cook-ellen', color: '#23418c', ink: '#fff6e0', tilt: 4 },
  { id: 'nora', cook: 'Nora', full: 'Nora Whitlock',
    dish: 'Thai coconut curry', short: 'Curry', price: 16, min: 20, cap: 30, get: 'Curry and rice', say: 'From scratch, paste and all.',
    ing: 'Coconut milk, red pepper, green beans, Thai eggplant, bamboo shoots, Thai basil, lemongrass, ginger, garlic, chile, fish sauce, rice', has: 'Contains fish',
    veganIng: 'Coconut milk, red pepper, green beans, Thai eggplant, bamboo shoots, Thai basil, lemongrass, ginger, garlic, chile, soy sauce (soy), rice', veganHas: 'Contains soy',
    sticker: 'dish-curry', face: 'cook-nora', color: '#bfe3d6', ink: '#16302b', tilt: -3 },
  { id: 'russ', cook: 'Russ', full: 'Russ Dalton',
    dish: 'Bean and cheese pupusas', inPost: 'bean and cheese pupusas', short: 'Pupusas', price: 14, min: 20, cap: 30, get: 'Three pupusas, slaw and salsa', say: 'Every Sunday, for thirty years.',
    ing: 'Masa (corn, water, lime), cheese (milk, salt, enzymes), red beans, cabbage, carrot, tomato, vinegar, oregano, salt', has: 'Contains milk',
    sticker: 'dish-pupusas', face: 'cook-russ', color: '#b2371f', ink: '#fff6e0', tilt: 5 },
  { id: 'ben', cook: 'Ben', full: 'Ben Olsen',
    dish: 'Mushroom ramen', inPost: 'mushroom ramen', short: 'Ramen', price: 17, min: 20, cap: 30, get: 'One deep bowl', say: 'Broth on by sunrise.',
    ing: 'Noodles (wheat, water, salt), mushrooms, soy sauce (soy, wheat), scallion, sesame oil, ginger, garlic', has: 'Contains wheat, soy and sesame',
    sticker: 'dish-ramen', face: 'cook-ben', color: '#f6c445', ink: '#16302b', tilt: -4 },
];

