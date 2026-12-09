"use client";

import { useEffect, useState } from "react";
import { currencyOptions } from "@/lib/currency";

const currencyCodes = new Set(currencyOptions.map(({ code }) => code));

export function useCurrencyPreference() {
  const [currency, setCurrency] = useState("PHP");

  useEffect(() => {
    const savedCurrency = localStorage.getItem("pc-currency");
    if (currencyCodes.has(savedCurrency)) setCurrency(savedCurrency);
    const updateCurrency = (event) => {
      const nextCurrency = event.type === "storage"
        ? event.newValue
        : localStorage.getItem("pc-currency");
      if (currencyCodes.has(nextCurrency)) setCurrency(nextCurrency);
    };
    window.addEventListener("storage", updateCurrency);
    window.addEventListener("pc-currency-change", updateCurrency);
    return () => {
      window.removeEventListener("storage", updateCurrency);
      window.removeEventListener("pc-currency-change", updateCurrency);
    };
  }, []);

  return currency;
}

export function saveCurrencyPreference(currency) {
  if (!currencyCodes.has(currency)) return;
  localStorage.setItem("pc-currency", currency);
  window.dispatchEvent(new Event("pc-currency-change"));
}
