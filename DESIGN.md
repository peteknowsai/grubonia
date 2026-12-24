---
name: Grubonia
colors:
  masa: "#f4f0e6"
  spruce: "#16302b"
  sage-ink: "#566560"
  butcher-paper: "#d8d2c2"
  rice: "#fffdf6"
  cream: "#fff6e0"
  sun: "#f6c445"
  brick: "#b2371f"
  basil: "#1d7a4b"
  field-edge: "#8d8a7c"
typography:
  display: { fontFamily: "Caprasimo, Georgia, serif", fontWeight: 400, fontSize: "clamp(66px, 14.5vw, 152px)", lineHeight: 0.84, letterSpacing: "-0.03em" }
  headline: { fontFamily: "Caprasimo, Georgia, serif", fontWeight: 400, fontSize: "clamp(32px, 6vw, 50px)", lineHeight: 1.02 }
  title: { fontFamily: "Caprasimo, Georgia, serif", fontWeight: 400, fontSize: "25px", lineHeight: 1.02 }
  body: { fontFamily: "Hanken Grotesk, system-ui, sans-serif", fontWeight: 600, fontSize: "17px", lineHeight: 1.4 }
  label: { fontFamily: "Hanken Grotesk, system-ui, sans-serif", fontWeight: 400, fontSize: "14px", lineHeight: 1.4 }
rounded:
  sm: "6px"
  pill: "20px"
components:
  button-primary: { backgroundColor: "{colors.brick}", textColor: "#ffffff", rounded: "{rounded.sm}", padding: "17px 20px" }
  button-quiet: { backgroundColor: "{colors.rice}", textColor: "{colors.spruce}", rounded: "{rounded.sm}", padding: "17px 20px" }
  notice: { backgroundColor: "{colors.sun}", textColor: "{colors.spruce}", rounded: "{rounded.sm}", padding: "18px" }
---

# Design System: Grubonia

## Overview
Die-cut stickers on butcher paper. Big, flat, loud blocks of color carry one drawn dish each.
Inside the app the page goes quiet: one column, one heading, one button. No photographs.
The approved mock-up is in `specs/mock`.

## Colors
The tokens live at the top of `public/style.css`; dark mode swaps the paper and ink there.
Each dish's tile color lives in `public/settings.js`. Brick is only for the main button and the current tab.
Sun means "look here": the masthead, an alert, the next step.

## Typography
Caprasimo for headings and big money. Hanken Grotesk for everything else. Nothing under 14px on a screen; printed labels may be 12.

## Layout
Home is a 12px-gap tile grid. Every other screen is one 500px column with the main button fixed at the foot. Check 390, 1280 and 1440.

## Elevation & Depth
Stickers have a small soft shadow. Buttons sit on a 4px solid edge and press down. Nothing else floats.

## Shapes
Tiles are square. Buttons, boxes and fields are 6px. Only small tags and step buttons are round.

## Components
Tile, sticker, sold bar with a mark at the minimum, fixed foot button, plate, tray, papers checklist, notice, label, place (a tile holding a named plate), code field, door sign. All in `public/style.css` and `public/lib.js`.

## Do's and Don'ts
- Do use the stickers in `public/s`. Don't draw new ones without Pete, and never use photos.
- Do put words, dates, prices and colors in `public/settings.js`.
- Don't add a second heading size, a card inside a card, or a paragraph where a line will do.
