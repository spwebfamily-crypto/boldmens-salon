// Price formatting for the store (EUR, per site language).

const LOCALES = { PT: "pt-PT", EN: "en-IE", ES: "es-ES", RU: "ru-RU" };

export function formatPrice(money, language) {
  return new Intl.NumberFormat(LOCALES[language] ?? LOCALES.PT, {
    style: "currency",
    currency: money.currencyCode,
  }).format(money.amount);
}
