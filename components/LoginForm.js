"use client";

import { useState } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";

export default function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to sign in. Please try again.");
      router.replace("/");
      router.refresh();
    } catch (submitError) {
      setError(submitError.message || "Unable to sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <label className="login-field" htmlFor="login-username">
        <span>Username</span>
        <span className="login-input-wrap">
          <UserRound size={18} aria-hidden="true" />
          <input
            id="login-username"
            name="username"
            type="text"
            autoComplete="username"
            placeholder="Enter your username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            maxLength={128}
            required
          />
        </span>
      </label>

      <label className="login-field" htmlFor="login-password">
        <span>Password</span>
        <span className="login-input-wrap">
          <KeyRound size={18} aria-hidden="true" />
          <input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            maxLength={256}
            required
          />
          <button
            className="password-visibility"
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </span>
      </label>

      {error && <p className="login-error" role="alert">{error}</p>}

      <button className="login-submit" type="submit" disabled={submitting}>
        {submitting ? <><LoaderCircle size={18} className="login-spinner" /> Verifying access...</> : <>Sign in securely <ArrowRight size={17} aria-hidden="true" /></>}
      </button>
      <p className="login-no-register">Access is limited to the account owner.</p>
    </form>
  );
}
