"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, X } from "lucide-react";
import { useCurrencyPreference } from "@/hooks/useCurrencyPreference";
import { builtInCategories } from "@/lib/categories";
import { convertAmountToPhp } from "@/lib/currency";

export default function TransactionModal({ open, onClose, onSuccess, categories, initialType = "IN", initialAmount = "" }) {
  const [type, setType] = useState(initialType);
  const [amount, setAmount] = useState(initialAmount);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const currency = useCurrencyPreference();
  const categoryOptions = categories?.length
    ? categories
    : builtInCategories.map((name) => ({ id: name, name }));

  useEffect(() => {
    if (open) {
      setType(initialType);
      setAmount(initialAmount);
      setError("");
    }
  }, [open, initialType, initialAmount]);

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape" && open) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) {
      setError("Enter a positive amount with at most two decimals.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, amount: convertAmountToPhp(amount, currency).toFixed(2), description, category: category || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this transaction.");
      onSuccess?.(data.transaction);
      setAmount("");
      setDescription("");
      setCategory("");
      onClose();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="transaction-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-title">
        <div className="modal-header">
          <div>
            <p className="eyebrow">New transaction</p>
            <h2 id="transaction-title">Move money</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close transaction form"><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="type-toggle" role="group" aria-label="Transaction type">
            <button type="button" className={type === "IN" ? "active in" : ""} onClick={() => setType("IN")}><ArrowDownLeft size={18} /> Money in</button>
            <button type="button" className={type === "OUT" ? "active out" : ""} onClick={() => setType("OUT")}><ArrowUpRight size={18} /> Money out</button>
          </div>
          <label className="field amount-field">
            <span>Amount</span>
            <div><b>{currency}</b><input autoFocus inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" aria-describedby={error ? "amount-error" : undefined} /></div>
          </label>
          <label className="field">
            <span>Description <small>{description.length}/200</small></span>
            <input value={description} maxLength={200} onChange={(event) => setDescription(event.target.value)} placeholder="What was this for?" />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">No category</option>
              {categoryOptions.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
            </select>
          </label>
          {error && <p className="form-error" id="amount-error" role="alert">{error}</p>}
          <button className={`submit-button ${type === "OUT" ? "out" : "in"}`} type="submit" disabled={submitting}>{submitting ? "Saving..." : type === "IN" ? "Add money" : "Withdraw money"}</button>
        </form>
      </section>
    </div>
  );
}
