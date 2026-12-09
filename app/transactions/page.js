"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Pencil, Search, Trash2, X } from "lucide-react";
import useAutoRefresh, { AUTO_REFRESH_INTERVAL_TEXT } from "@/hooks/useAutoRefresh";
import { useCurrencyPreference } from "@/hooks/useCurrencyPreference";
import { formatPhpCents } from "@/lib/currency";

export default function TransactionsPage() {
  const [data, setData] = useState({ transactions: [], categories: [], currency: "PHP", pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshIssue, setRefreshIssue] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("date");
  const [order, setOrder] = useState("desc");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [confirmClearFilters, setConfirmClearFilters] = useState(false);
  const clearFiltersCancelRef = useRef(null);
  const currency = useCurrencyPreference();

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError("");
      setRefreshIssue(false);
    }
    const params = new URLSearchParams({ page, limit: 12, sort, order });
    if (search) params.set("search", search);
    if (search) {
      params.set("currency", currency);
      params.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
      params.set("locale", Intl.DateTimeFormat().resolvedOptions().locale);
    }
    if (type) params.set("type", type);
    if (category) params.set("category", category);
    if (from) params.set("from", new Date(`${from}T00:00:00`).toISOString());
    if (to) params.set("to", new Date(`${to}T23:59:59`).toISOString());
    try {
      const response = await fetch(`/api/transactions?${params}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData(result);
      setError("");
      setRefreshIssue(false);
    } catch (loadError) {
      if (silent) setRefreshIssue(true);
      else setError(loadError.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, search, type, category, from, to, sort, order, currency]);

  useEffect(() => { load(); }, [load]);
  useAutoRefresh(load);
  useEffect(() => {
    if (confirmClearFilters) clearFiltersCancelRef.current?.focus();
  }, [confirmClearFilters]);

  function resetFilters() {
    setSearch(""); setType(""); setCategory(""); setFrom(""); setTo(""); setPage(1);
  }

  async function saveEdit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/transactions/${editing.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: String(form.get("description")), category: String(form.get("category")) || null }),
    });
    if (response.ok) { setEditing(null); load(); }
  }

  async function confirmDelete() {
    const response = await fetch(`/api/transactions/${deleting.id}`, { method: "DELETE" });
    if (response.ok) { setDeleting(null); load(); }
  }

  return (
    <div className="page history-page">
      <section className="page-heading">
        <div><p className="eyebrow">Wallet activity</p><h1>Transactions</h1><p className={refreshIssue ? "refresh-note stale" : "refresh-note"} role="status"><span aria-hidden="true" /> {refreshIssue ? "Couldn't refresh · showing latest loaded data" : `Auto-updates ${AUTO_REFRESH_INTERVAL_TEXT}`}</p></div>
        <a className="export-button" href={`/api/transactions/export?currency=${currency}`}><Download size={17} /> <span>Export CSV</span></a>
      </section>

      <section className="filter-bar" aria-label="Transaction filters">
        <label className="search-field"><Search size={16} /><input aria-label="Search transaction details" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search all transaction details" /></label>
        <select aria-label="Filter by type" value={type} onChange={(event) => { setType(event.target.value); setPage(1); }}><option value="">All types</option><option value="IN">Money in</option><option value="OUT">Money out</option></select>
        <select aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}><option value="">All categories</option>{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <label className="date-filter"><span>From</span><input aria-label="From date" type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} /></label>
        <label className="date-filter"><span>To</span><input aria-label="To date" type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} /></label>
        <button className="clear-button" type="button" onClick={() => setConfirmClearFilters(true)}><X size={15} /> Clear</button>
      </section>

      <section className="table-panel">
        <div className="table-toolbar"><p>{data.total} transaction{data.total === 1 ? "" : "s"}</p><div><button type="button" className={sort === "date" ? "active" : ""} onClick={() => setSort("date")}>Date</button><button type="button" className={sort === "amount" ? "active" : ""} onClick={() => setSort("amount")}>Amount</button><button type="button" className="order-button" onClick={() => setOrder(order === "desc" ? "asc" : "desc")}>{order === "desc" ? "Newest" : "Oldest"}</button></div></div>
        {loading ? <div className="table-skeleton" aria-label="Loading transactions"><div /><div /><div /><div /></div> : error ? <div className="inline-error" role="alert">{error}<button type="button" onClick={load}>Retry</button></div> : !data.transactions.length ? <div className="empty-table"><h2>No matching transactions</h2><p>Try changing the filters or add a new one.</p></div> : (
          <div className="table-scroll" tabIndex={0} aria-label="Transaction records"><table><thead><tr><th scope="col">Date & time</th><th scope="col">Type</th><th scope="col">Description</th><th scope="col">Category</th><th scope="col">Amount</th><th scope="col">Running balance</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{data.transactions.map((item) => (
            <tr key={item.id}><td data-label="Date & time"><strong>{new Intl.DateTimeFormat("en-US", { month: "2-digit", day: "2-digit", year: "2-digit" }).format(new Date(item.createdAt))}</strong><small>{new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(item.createdAt))}</small></td><td data-label="Type"><span className={`type-pill ${item.type.toLowerCase()}`}>{item.type === "IN" ? "In" : "Out"}</span></td><td data-label="Description">{item.description || "—"}</td><td data-label="Category">{item.category || "—"}</td><td data-label="Amount" className={item.type === "IN" ? "in-copy" : "out-copy"}><strong>{item.type === "IN" ? "+" : "−"}{formatPhpCents(item.amountCents, currency)}</strong></td><td data-label="Running balance">{formatPhpCents(item.balanceAfterCents, currency)}</td><td data-label="Actions"><div className="row-actions"><button type="button" onClick={() => setEditing(item)} aria-label="Edit transaction"><Pencil size={15} /></button><button type="button" onClick={() => setDeleting(item)} aria-label="Delete transaction"><Trash2 size={15} /></button></div></td></tr>
          ))}</tbody></table></div>
        )}
        {data.pages > 1 && <div className="pagination"><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {data.pages}</span><button type="button" disabled={page === data.pages} onClick={() => setPage(page + 1)}>Next</button></div>}
      </section>

      {editing && <div className="modal-backdrop"><form className="small-modal" onSubmit={saveEdit}><div className="modal-header"><div><p className="eyebrow">Edit transaction</p><h2>Update details</h2></div><button type="button" className="icon-button" onClick={() => setEditing(null)} aria-label="Close"><X size={18} /></button></div><label className="field"><span>Description <small>{String(editing.description).length}/200</small></span><input name="description" defaultValue={editing.description} maxLength={200} /></label><label className="field"><span>Category</span><select name="category" defaultValue={editing.category || ""}><option value="">No category</option>{data.categories.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}</select></label><button className="submit-button in" type="submit">Save changes</button></form></div>}
      {deleting && <div className="modal-backdrop"><section className="confirm-modal" role="alertdialog" aria-labelledby="delete-title"><p className="eyebrow">Confirm delete</p><h2 id="delete-title">Delete this transaction?</h2><p>This will recalculate the wallet balance and running balances.</p><div><button type="button" className="cancel-button" onClick={() => setDeleting(null)}>Cancel</button><button type="button" className="delete-button" onClick={confirmDelete}>Delete</button></div></section></div>}
      {confirmClearFilters && <div className="modal-backdrop"><section className="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="clear-filters-title" aria-describedby="clear-filters-description" onKeyDown={(event) => event.key === "Escape" && setConfirmClearFilters(false)}><p className="eyebrow">Confirm clear</p><h2 id="clear-filters-title">Clear all filters?</h2><p id="clear-filters-description">This resets search, type, category, and date filters. Your transaction records will not be deleted.</p><div><button ref={clearFiltersCancelRef} type="button" className="cancel-button" onClick={() => setConfirmClearFilters(false)}>Keep filters</button><button type="button" className="clear-confirm-button" onClick={() => { resetFilters(); setConfirmClearFilters(false); }}>Clear filters</button></div></section></div>}
    </div>
  );
}
