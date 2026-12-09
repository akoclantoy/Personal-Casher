"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LogOut, Moon, RotateCcw, Sun } from "lucide-react";
import { useCurrencyPreference, saveCurrencyPreference } from "@/hooks/useCurrencyPreference";
import { currencyOptions, formatCurrencyAmount } from "@/lib/currency";

export default function SettingsPage() {
  const router = useRouter();
  const [theme, setTheme] = useState("light");
  const currency = useCurrencyPreference();
  const [saved, setSaved] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const clearHistoryCancelRef = useRef(null);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme || "light");
  }, []);
  useEffect(() => {
    if (confirmClearHistory) clearHistoryCancelRef.current?.focus();
  }, [confirmClearHistory]);

  function selectTheme(next) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("pc-theme", next);
  }

  function selectCurrency(nextCurrency) {
    saveCurrencyPreference(nextCurrency);
    setSaved(`${nextCurrency} is now your display currency`);
    window.setTimeout(() => setSaved(""), 2400);
  }

  function clearHistory() {
    localStorage.removeItem("pc-calculator-history");
    setConfirmClearHistory(false);
    setSaved("Local calculator history cleared");
    window.setTimeout(() => setSaved(""), 2400);
  }

  async function signOut() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Sign out could not be completed.");
      }
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setLogoutError(error.message || "Sign out could not be completed. Try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="page settings-page">
      {saved && <div className="toast" role="status">{saved}</div>}
      <section className="page-heading"><div><p className="eyebrow">Personalize</p><h1>Settings</h1></div></section>
      <div className="settings-grid">
        <section className="settings-panel"><div className="settings-heading"><div><h2>Appearance</h2><p>Choose how Personal Casher looks.</p></div></div><div className="theme-options"><button type="button" className={theme === "light" ? "selected" : ""} onClick={() => selectTheme("light")}><Sun size={18} /><span><strong>Light</strong><small>Bright and clear</small></span></button><button type="button" className={theme === "dark" ? "selected" : ""} onClick={() => selectTheme("dark")}><Moon size={18} /><span><strong>Dark</strong><small>Easy on the eyes</small></span></button></div></section>
        <section className="settings-panel currency-panel">
          <div className="settings-heading"><div><h2>Currency</h2><p>Wallet amounts are stored in PHP and converted for display.</p></div></div>
          <div className="currency-options" role="group" aria-label="Display currency">
            {currencyOptions.map((option) => (
              <button
                className={`currency-option${currency === option.code ? " selected" : ""}`}
                type="button"
                key={option.code}
                onClick={() => selectCurrency(option.code)}
                aria-pressed={currency === option.code}
              >
                {option.icon
                  ? <Image className="currency-icon" src={option.icon} alt="" width={38} height={38} />
                  : <span className="currency-icon currency-icon-text" aria-hidden="true">{option.symbol}</span>}
                <span className="currency-option-copy"><strong>{option.code}</strong><small>{option.name}</small></span>
                <small className="currency-rate">{option.code === "PHP" ? "Base currency" : `1 ${option.code} = ${formatCurrencyAmount(option.rate, "PHP")}`}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="settings-panel"><div className="settings-heading"><div><h2>Local data</h2><p>Clear browser-only calculator history.</p></div></div><button className="reset-button" type="button" onClick={() => setConfirmClearHistory(true)}><RotateCcw size={16} /> Clear calculator history</button></section>
        <section className="settings-panel"><div className="settings-heading"><div><h2>Account</h2><p>Sign out of your Personal Casher account on this device.</p></div></div>{logoutError && <p className="settings-error" role="alert">{logoutError}</p>}<button className="settings-signout" type="button" onClick={signOut} disabled={loggingOut}><LogOut size={16} /> {loggingOut ? "Signing out..." : "Sign out"}</button></section>
      </div>
      {confirmClearHistory && <div className="modal-backdrop"><section className="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="clear-history-title" aria-describedby="clear-history-description" onKeyDown={(event) => event.key === "Escape" && setConfirmClearHistory(false)}><p className="eyebrow">Confirm clear</p><h2 id="clear-history-title">Clear calculator history?</h2><p id="clear-history-description">This permanently removes calculator history stored in this browser. Wallet and transaction data will not be affected.</p><div><button ref={clearHistoryCancelRef} type="button" className="cancel-button" onClick={() => setConfirmClearHistory(false)}>Cancel</button><button type="button" className="delete-button" onClick={clearHistory}>Clear history</button></div></section></div>}
    </div>
  );
}
