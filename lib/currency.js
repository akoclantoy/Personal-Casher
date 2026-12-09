export const currencyOptions = [
  { code: "PHP", name: "Philippine Peso", rate: 1, symbol: "₱" },
  { code: "USD", name: "US Dollar", rate: 64.08, symbol: "$", icon: "/currencies/USD.png" },
  { code: "EUR", name: "Euro", rate: 69.69, symbol: "€", icon: "/currencies/EUR.png" },
  { code: "JPY", name: "Japanese Yen", rate: 0.4, symbol: "¥", icon: "/currencies/JPY.png" },
];

const currenciesByCode = new Map(currencyOptions.map((currency) => [currency.code, currency]));

export function getCurrencyRate(currency) {
  return currenciesByCode.get(currency)?.rate || 1;
}

export function convertPhpCents(cents, currency) {
  return Number(cents || 0) / getCurrencyRate(currency);
}

export function convertAmountToPhp(amount, currency) {
  return Number(amount) * getCurrencyRate(currency);
}

export function formatCurrencyAmount(amount, currency) {
  const fractionDigits = currency === "JPY" ? 0 : 2;
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(amount);
}

export function formatPhpCents(cents, currency) {
  return formatCurrencyAmount(convertPhpCents(cents, currency) / 100, currency);
}
