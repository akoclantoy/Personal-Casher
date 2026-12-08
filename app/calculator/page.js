"use client";

import { useEffect, useRef, useState } from "react";
import { Backspace, Delete, History, RotateCcw } from "lucide-react";
import TransactionModal from "@/components/TransactionModal";

const keys = ["C", "±", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "back", "="];

function precedence(operator) { return operator === "+" || operator === "−" ? 1 : 2; }

function evaluateExpression(tokens) {
  const output = [];
  const operators = [];
  let expectNumber = true;
  for (const token of tokens) {
    if (/^\d+(?:\.\d*)?$/.test(token)) {
      if (!expectNumber) throw new Error("Invalid expression");
      output.push(Number(token));
      expectNumber = false;
    } else if (["+", "−", "×", "÷", "%"].includes(token)) {
      if (token === "%" && !expectNumber) {
        output[output.length - 1] /= 100;
        continue;
      }
      if (expectNumber) throw new Error("Invalid expression");
      while (operators.length && precedence(operators.at(-1)) >= precedence(token)) output.push(operators.pop());
      operators.push(token); expectNumber = true;
    }
  }
  if (expectNumber) throw new Error("Invalid expression");
  while (operators.length) output.push(operators.pop());
  const stack = [];
  for (const token of output) {
    if (typeof token === "number") stack.push(token);
    else {
      const right = stack.pop(); const left = stack.pop();
      if (left === undefined || right === undefined) throw new Error("Invalid expression");
      if (token === "÷" && right === 0) throw new Error("Cannot divide by zero");
      if (token === "+") stack.push(left + right);
      if (token === "−") stack.push(left - right);
      if (token === "×") stack.push(left * right);
      if (token === "÷") stack.push(left / right);
    }
  }
  if (stack.length !== 1 || !Number.isFinite(stack[0])) throw new Error("Invalid expression");
  return stack[0];
}

function tokenize(expression) {
  const normalized = expression.replaceAll("×", " × ").replaceAll("÷", " ÷ ").replaceAll("−", " − ").replaceAll("+", " + ").replaceAll("%", " % ");
  return normalized.trim().split(/\s+/).filter(Boolean);
}

export default function CalculatorPage() {
  const [expression, setExpression] = useState("");
  const [display, setDisplay] = useState("0");
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalAmount, setModalAmount] = useState("");
  const rootRef = useRef(null);

  useEffect(() => {
    setHistory(JSON.parse(localStorage.getItem("pc-calculator-history") || "[]"));
  }, []);

  useEffect(() => {
    function onKey(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^[0-9.]$/.test(event.key)) press(event.key);
      else if (["+", "-", "*", "/", "%"].includes(event.key)) press({ "-": "−", "*": "×", "/": "÷" }[event.key] || event.key);
      else if (event.key === "Enter") { event.preventDefault(); calculate(); }
      else if (event.key === "Backspace") backspace();
      else if (event.key === "Escape") clear();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function press(key) {
    setError("");
    if (/^[0-9.]$/.test(key)) {
      setExpression((current) => {
        const next = current + key;
        setDisplay(next || "0");
        return next;
      });
      return;
    }
    if (["+", "−", "×", "÷", "%"].includes(key)) {
      setExpression((current) => {
        const clean = current.trim();
        if (!clean) return key === "−" ? "−" : current;
        if (["+", "−", "×", "÷"].includes(clean.at(-1))) return `${clean.slice(0, -1)}${key}`;
        const next = `${clean}${key}`;
        setDisplay(next);
        return next;
      });
    }
  }

  function clear() { setExpression(""); setDisplay("0"); setError(""); }
  function backspace() { setExpression((current) => { const next = current.slice(0, -1); setDisplay(next || "0"); return next; }); }

  function calculate() {
    if (!expression) return;
    try {
      const result = evaluateExpression(tokenize(expression));
      const formatted = Number(result.toFixed(8)).toString();
      setDisplay(formatted);
      setExpression(formatted);
      const entry = { expression, result: formatted, id: `${Date.now()}` };
      const next = [entry, ...history].slice(0, 10);
      setHistory(next);
      localStorage.setItem("pc-calculator-history", JSON.stringify(next));
    } catch (calculationError) { setError(calculationError.message); }
  }

  function useResult() {
    if (!/^\d+(?:\.\d+)?$/.test(display) || Number(display) < 0) { setError("Calculate a positive result first."); return; }
    setModalAmount(display);
    setModalOpen(true);
  }

  function handleKey(key) {
    if (key === "C") clear(); else if (key === "back") backspace(); else if (key === "=") calculate(); else if (key === "±") setExpression((current) => current.startsWith("−") ? current.slice(1) : `−${current}`); else press(key);
  }

  return (
    <div className="page calculator-page">
      <section className="page-heading"><div><p className="eyebrow">Tools</p><h1>Calculator</h1></div></section>
      <div className="calculator-grid">
        <section className="calculator-panel" ref={rootRef}>
          <div className="calculator-screen"><div>{expression || "Ready"}</div><strong>{display}</strong></div>
          {error && <p className="calc-error" role="alert">{error}</p>}
          <div className="calculator-keys">{keys.map((key) => <button key={key} type="button" className={`${["÷", "×", "−", "+", "="].includes(key) ? "operator" : ""} ${key === "=" ? "equals" : ""}`} onClick={() => handleKey(key)} aria-label={key === "back" ? "Backspace" : key}>{key === "back" ? <Backspace size={19} /> : key === "C" ? <Delete size={19} /> : key}</button>)}</div>
          <button className="use-result-button" type="button" onClick={useResult}>Use result for money in/out</button>
        </section>
        <aside className="history-panel"><div className="panel-heading"><div><p className="eyebrow">Recent</p><h2>Calculation history</h2></div><History size={18} /></div>{history.length ? <div className="calc-history">{history.map((item) => <button type="button" key={item.id} onClick={() => { setExpression(item.result); setDisplay(item.result); }}><span>{item.expression} =</span><strong>{item.result}</strong></button>)}</div> : <div className="empty-history"><RotateCcw size={22} /><p>No calculations yet</p></div>}</aside>
      </div>
      <TransactionModal open={modalOpen} onClose={() => setModalOpen(false)} initialType="IN" initialAmount={modalAmount} onSuccess={() => setModalOpen(false)} />
    </div>
  );
}
