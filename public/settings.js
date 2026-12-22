// The one place for dates, copy, prices, minimums and tile colors.
// Both the server (src/) and the screens (public/) read this file.

export const NAME = 'Grubonia';
export const TZ = 'America/Denver';

export const NIGHT = {
  weekday: 0, nth: 1, // first Sunday of the month
  checkDaysBefore: 7, checkHour: 9, // the day every cook at their minimum is on
  choiceHours: 24, // how long a short cook has to choose before orders move
  closeDaysBefore: 2, closeHour: 21, // orders close Friday, 9 at night
  slots: ['5:30', '6:00', '6:30'],
  tripHours: 2, // state limit: one trip, two hours
};

export const MENU = { min: 20, minLow: 6, minHigh: 60, capHigh: 100, priceHigh: 60, holdF: 135 };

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
  newDish: '#dceaf4', cook: '#f6c445', cream: '#fff6e0', ink: '#16302b',
};

export const COPY = {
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
    get: [['coin-purse', 'Sold before you shop'], ['flyer', 'Your own page and posts'], ['grocery-bag', 'A shopping list'], ['clock', 'An hour-by-hour plan']],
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
// recipe: [item, amount for one plate, unit]. plan: [time, what, note]; {3} means three per plate.
const HOLD = ['17:15', 'Check the heat', '135°F or hotter'];
const PACK = ['17:20', 'Pack the boxes', 'Your rider brings the labels. Stick one on each box.'];
export const DISHES = [
  { id: 'lupe', cook: 'Lupe', full: 'Lupe Archuleta', phone: '970-555-0142', county: 'Delta', address: '14 Sample Lane',
    dish: 'Green chile pork tamales', inPost: 'green chile pork tamales', short: 'Tamales', price: 15, min: 20, cap: 40, get: 'Three tamales', say: 'Her grandmother’s recipe.',
    ing: 'Pork, masa (corn, water, lime), roasted green chile, lard, garlic, cumin, salt', has: '', meat: 1,
    sticker: 'dish-tamales', face: 'cook-lupe', color: '#cdd3ff', ink: '#16302b', tilt: -5,
    recipe: [['Pork shoulder', 0.4, 'lb'], ['Masa', 0.4, 'lb'], ['Roasted green chile', 0.15, 'lb'], ['Lard', 0.08, 'lb'], ['Corn husks', 4, ''], ['Garlic', 0.5, 'cloves'], ['Cumin and salt', 0, ''], ['Boxes', 1, '']],
    plan: [['14:00', 'Braise the pork', 'Write down the temperature', 'temp'], ['15:30', 'Fill and fold', '{3} tamales, gloves on'], ['16:30', 'Steam', 'Both pots'], HOLD, PACK] },
  { id: 'eleni', cook: 'Eleni', full: 'Eleni Pappas', phone: '970-555-0143', county: 'Delta', address: '27 Sample Lane',
    dish: 'Colorado lamb gyros', short: 'Gyros', price: 18, min: 12, cap: 24, get: 'Two gyros', say: 'Her dad’s way.',
    ing: 'Lamb, pita (wheat, water, yeast, salt), yogurt (milk), tomato, onion, cucumber, garlic, dill, lemon', has: 'Contains wheat and milk', meat: 1,
    sticker: 'dish-gyros', face: 'cook-eleni', color: '#23418c', ink: '#fff6e0', tilt: 4,
    recipe: [['Lamb', 0.5, 'lb'], ['Pita', 2, ''], ['Yogurt', 0.2, 'lb'], ['Tomatoes', 0.5, ''], ['Onions', 0.25, ''], ['Cucumbers', 0.25, ''], ['Lemons', 0.25, ''], ['Garlic and dill', 0, ''], ['Boxes', 1, '']],
    plan: [['14:00', 'Roast the lamb', 'Write down the temperature', 'temp'], ['15:30', 'Make the sauce', 'Keep it cold'], ['16:45', 'Warm the pita and fill', '{2} gyros, gloves on'], HOLD, PACK] },
  { id: 'noi', cook: 'Noi', full: 'Noi Srisuk', phone: '970-555-0144', county: 'Delta', address: '31 Sample Lane',
    dish: 'Thai coconut curry', short: 'Curry', price: 16, min: 20, cap: 30, get: 'Curry and rice', say: 'Her mom’s, from scratch.',
    ing: 'Coconut milk, red pepper, green beans, Thai eggplant, bamboo shoots, Thai basil, lemongrass, ginger, garlic, chile, fish sauce, rice', has: 'Contains fish',
    veganIng: 'Coconut milk, red pepper, green beans, Thai eggplant, bamboo shoots, Thai basil, lemongrass, ginger, garlic, chile, soy sauce (soy), rice', veganHas: 'Contains soy',
    sticker: 'dish-curry', face: 'cook-noi', color: '#bfe3d6', ink: '#16302b', tilt: -3,
    recipe: [['Coconut milk', 0.5, 'cans'], ['Red peppers', 0.5, ''], ['Green beans', 0.1, 'lb'], ['Thai eggplant', 0.15, 'lb'], ['Bamboo shoots', 0.25, 'cans'], ['Jasmine rice', 0.2, 'lb'], ['Thai basil', 0.1, 'bunches'], ['Lemongrass, ginger, garlic, chile', 0, ''], ['Fish sauce, and soy sauce for the vegan pot', 0, ''], ['Boxes', 1, '']],
    plan: [['14:30', 'Pound the paste', 'Gloves on for the chiles'], ['15:30', 'Simmer both pots', 'Fish sauce in one, soy in the other. Write down the temperature', 'temp'], ['16:30', 'Steam the rice', 'Lid on'], HOLD, PACK] },
  { id: 'marisol', cook: 'Marisol', full: 'Marisol Rivas', phone: '970-555-0145', county: 'Delta', address: '8 Sample Lane',
    dish: 'Bean and cheese pupusas', inPost: 'bean and cheese pupusas', short: 'Pupusas', price: 14, min: 20, cap: 30, get: 'Three pupusas, slaw and salsa', say: 'Every Sunday, for thirty years.',
    ing: 'Masa (corn, water, lime), cheese (milk, salt, enzymes), red beans, cabbage, carrot, tomato, vinegar, oregano, salt', has: 'Contains milk',
    sticker: 'dish-pupusas', face: 'cook-marisol', color: '#b2371f', ink: '#fff6e0', tilt: 5,
    recipe: [['Masa', 0.4, 'lb'], ['Cheese', 0.2, 'lb'], ['Red beans', 0.15, 'lb'], ['Cabbage', 0.1, 'heads'], ['Carrots', 0.25, ''], ['Tomatoes', 0.5, ''], ['Vinegar, oregano, salt', 0, ''], ['Boxes', 1, '']],
    plan: [['14:00', 'Cook the beans', 'Write down the temperature', 'temp'], ['15:15', 'Slaw and salsa', 'Keep them cold'], ['16:00', 'Fill and griddle', '{3} pupusas, gloves on'], HOLD, PACK] },
  { id: 'ben', cook: 'Ben', full: 'Ben Okada', phone: '970-555-0146', county: 'Delta', address: '52 Sample Lane',
    dish: 'Mushroom ramen', inPost: 'mushroom ramen', short: 'Ramen', price: 17, min: 20, cap: 30, get: 'One deep bowl', say: 'Broth on by sunrise.',
    ing: 'Noodles (wheat, water, salt), mushrooms, soy sauce (soy, wheat), scallion, sesame oil, ginger, garlic', has: 'Contains wheat, soy and sesame',
    sticker: 'dish-ramen', face: 'cook-ben', color: '#f6c445', ink: '#16302b', tilt: -4,
    recipe: [['Noodles', 0.35, 'lb'], ['Mushrooms', 0.35, 'lb'], ['Scallions', 0.25, 'bunches'], ['Soy sauce', 2, 'tbsp'], ['Sesame oil', 1, 'tsp'], ['Ginger and garlic', 0, ''], ['Bowls with lids', 1, '']],
    plan: [['6:00', 'Broth on', 'Low and slow. Write down the temperature', 'temp'], ['15:30', 'Roast the mushrooms', 'Two trays'], ['16:45', 'Boil the noodles', '{1} bowls'], HOLD, PACK] },
];

// The plan for a cook who brings their own dish.
export const PLAN = [['14:00', 'Start cooking', 'Write down the temperature', 'temp'], ['16:00', 'Finish the dish', 'Gloves on, no bare hands'], HOLD, PACK];

