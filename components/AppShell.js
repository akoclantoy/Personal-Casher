"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Calculator, LayoutDashboard, LogOut, Moon, ReceiptText, Settings, ShieldCheck, Sun } from "lucide-react";

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ReceiptText },
  { href: "/calculator", label: "Calculator", icon: Calculator },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState("light");
  const [time, setTime] = useState(null);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("pc-theme");
    const resolved = saved || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setTheme(resolved);
    document.documentElement.dataset.theme = resolved;
  }, []);

  useEffect(() => {
    const update = () => setTime(new Date());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("pc-theme", next);
  }

  async function signOut() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
      if (!response.ok) throw new Error("Sign out could not be completed.");
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setLogoutError(error.message || "Sign out could not be completed. Try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  if (pathname === "/login") return children;

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <Link className="brand" href="/" aria-label="Personal Casher dashboard">
          <Image
            className="brand-logo"
            src="/Personal_Casher_Logo.svg"
            alt="Personal Casher — Money Management System"
            width={1536}
            height={1024}
            unoptimized
          />
        </Link>
        <nav className="side-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} className={active ? "nav-link active" : "nav-link"} aria-current={active ? "page" : undefined}>
                <Icon size={18} strokeWidth={2} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}>
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
        </button>
        <div className="sidebar-footer"><ShieldCheck size={15} /><span>Your money, organized.</span></div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <Link className="mobile-brand" href="/" aria-label="Personal Casher dashboard">
            <Image src="/Personal_Casher_Logo.svg" alt="" width={1536} height={1024} unoptimized />
          </Link>
          <time className="mobile-live-clock" dateTime={time?.toISOString()} aria-label="Local time">
            {time ? new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(time) : "Loading..."}
          </time>
          <div>
            <p className="eyebrow">Personal wallet</p>
            <time className="live-clock" dateTime={time?.toISOString()} aria-label="Local date and time">
              {time ? new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(time) : "Loading time..."}
            </time>
          </div>
          {logoutError && <span className="logout-error" role="alert">{logoutError}</span>}
          <button className="shell-signout" type="button" onClick={signOut} disabled={loggingOut} aria-label="Sign out" title="Sign out">
            <LogOut size={17} />
            <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
          </button>
          <button className="icon-button mobile-theme" type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title="Toggle color theme">
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </header>
        {children}
      </main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} className={active ? "bottom-link active" : "bottom-link"} aria-current={active ? "page" : undefined}>
              <Icon size={20} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
