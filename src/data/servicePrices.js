// Single source for service prices, in euros. Keep in sync with Fresha.
// team: price with any professional (Felipe, Victor, Leticía).
// founder: price when booked with Rafael Lima (Founder).
// Last checked against Fresha: 2026-12-03.
export const SERVICE_PRICES = {
  haircut: { team: 20, founder: 23 },
  "combo-haircut-shave": { team: 31, founder: 35.19 },
  "brows-straight-razor": { team: 6, founder: 7 },
  "hot-towel-shave": { team: 17, founder: 19 },
  "detox-facial-fullshave": { team: 33, founder: 36.75 },
  "combo-brows-contours": { team: 9, founder: 10.5 },
  "buzz-cut-barber": { team: 26, founder: 29.25 },
};

const DECIMAL_SEPARATOR = { PT: ",", EN: ".", ES: ",", RU: "," };

// "€20" for whole euros, "€35,19" / "€35.19" otherwise (the site's existing price style).
export function formatServicePrice(amount, language) {
  if (Number.isInteger(amount)) return `€${amount}`;
  return `€${amount.toFixed(2).replace(".", DECIMAL_SEPARATOR[language] ?? ",")}`;
}
