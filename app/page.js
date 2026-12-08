"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Plus } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import CountUp from "@/components/CountUp";
import TransactionModal from "@/components/TransactionModal";

function peso(cents) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(Number(cents || 0) / 100);
}

function TotalsRow({ totals }) {
  return (
    <div className="total-grid">
      {[["Today", totals.today], ["This week", totals.week], ["This month", totals.month]].map(([label, values]) => (
        <div className="total-item" key={label}>
          <p>{label}</p>
          <div><span className="in-copy"><b>+</b> {peso(values.inCents)}</span><span className="out-copy"><b>−</b> {peso(values.outCents)}</span></div>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [wallet, setWallet] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState("IN");
  const [modalAmount, setModalAmount] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const [walletResponse, transactionResponse] = await Promise.all([
        fetch(`/api/wallet?timezone=${encodeURIComponent(timezone)}`, { cache: "no-store" }),
        fetch("/api/transactions?limit=5&sort=date&order=desc", { cache: "no-store" }),
      ]);
      const walletData = await walletResponse.json();
      const transactionData = await transactionResponse.json();
      if (!walletResponse.ok) throw new Error(walletData.error);
      if (!transactionResponse.ok) throw new Error(transactionData.error);
      setWallet(walletData);
      setRecent(transactionData.transactions);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function openModal(type, amount = "") {
    setModalType(type);
    setModalAmount(amount);
    setModalOpen(true);
  }

  function onSuccess() {
    setToast("Transaction added successfully");
    load();
    window.setTimeout(() => setToast(""), 3200);
  }

  const chartData = (wallet?.chart || []).map((day) => ({ ...day, inCents: Number(day.inCents) / 100, outCents: Number(day.outCents) / 100 }));

  return (
    <div className="page dashboard-page">
      {toast && <div className="toast" role="status">{toast}</div>}
      {loading && !wallet ? (
        <div className="dashboard-skeleton" aria-label="Loading wallet"><div /><div /><div /></div>
      ) : error ? (
        <section className="error-state" role="alert"><h1>Wallet unavailable</h1><p>{error}</p><button type="button" onClick={load}>Try again</button></section>
      ) : (
        <>
          <section className="dashboard-heading">
            <div><p className="eyebrow">Personal overview</p><h1>Your money, in focus.</h1></div>
            <div className="quick-actions">
              <button className="action-button in" type="button" onClick={() => openModal("IN")} aria-label="Add money" title="Add money"><Plus size={18} /> Add money</button>
              <button className="action-button out" type="button" onClick={() => openModal("OUT")} aria-label="Withdraw money" title="Withdraw money"><ArrowUpRight size={18} /> Withdraw</button>
            </div>
          </section>

          <section className="balance-card">
            <div className="balance-copy"><span>Wallet balance</span><strong><CountUp value={Number(wallet.balanceCents)} /></strong></div>
            <div className="balance-mark"><div className="wallet-orbit"><span /><span /><span /></div></div>
            <TotalsRow totals={wallet.totals} />
          </section>

          <div className="dashboard-grid">
            <section className="panel chart-panel">
              <div className="panel-heading"><div><p className="eyebrow">Cash flow</p><h2>Last 7 days</h2></div><div className="chart-legend"><span><i className="in-dot" /> In</span><span><i className="out-dot" /> Out</span></div></div>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={4}>
                    <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} tickFormatter={(value) => `₱${value}`} />
                    <Tooltip cursor={{ fill: "var(--chart-hover)" }} formatter={(value) => peso(value * 100)} />
                    <Bar dataKey="inCents" name="In" fill="var(--green)" radius={[5, 5, 1, 1]} maxBarSize={18} />
                    <Bar dataKey="outCents" name="Out" fill="var(--coral)" radius={[5, 5, 1, 1]} maxBarSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel recent-panel">
              <div className="panel-heading"><div><p className="eyebrow">Activity</p><h2>Recent transactions</h2></div><Link href="/transactions">View all</Link></div>
              {recent.length ? <div className="recent-list">{recent.map((item) => (
                <article className="recent-row" key={item.id}>
                  <span className={`transaction-icon ${item.type.toLowerCase()}`}>{item.type === "IN" ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}</span>
                  <div className="recent-description"><strong>{item.description || (item.type === "IN" ? "Money added" : "Money withdrawn")}</strong><small>{item.category || "Other"} · {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(item.createdAt))}</small></div>
                  <strong className={item.type === "IN" ? "in-copy" : "out-copy"}>{item.type === "IN" ? "+" : "−"}{peso(item.amountCents)}</strong>
                </article>
              ))}</div> : <div className="empty-state"><p>No transactions yet</p><button type="button" onClick={() => openModal("IN")}>Add your first one</button></div>}
            </section>
          </div>
        </>
      )}
      <TransactionModal open={modalOpen} onClose={() => setModalOpen(false)} onSuccess={onSuccess} initialType={modalType} initialAmount={modalAmount} />
    </div>
  );
}
