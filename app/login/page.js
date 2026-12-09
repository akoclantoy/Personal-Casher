import Image from "next/image";
import { ShieldCheck, Sparkles } from "lucide-react";
import LoginForm from "@/components/LoginForm";

export const metadata = {
  title: "Sign in | Personal Casher",
  description: "Sign in to your private Personal Casher workspace.",
};

export default function LoginPage() {
  return (
    <main className="login-page">
      <div className="login-glow login-glow-one" aria-hidden="true" />
      <div className="login-glow login-glow-two" aria-hidden="true" />
      <div className="login-layout">
        <section className="login-story" aria-label="Personal Casher">
          <div className="login-brand">
            <Image src="/Personal_Casher_Logo.svg" alt="Personal Casher" width={240} height={160} unoptimized />
          </div>

          <div className="login-story-copy">
            <span className="login-kicker"><span /> YOUR PRIVATE FINANCE SPACE</span>
            <h1>Feel good<br />about your <em>money.</em></h1>
            <p>A clearer view of your finances starts with a calmer place to manage them.</p>
          </div>

          <div className="login-preview" aria-hidden="true">
            <div className="preview-topline">
              <span><i /> PRIVATE WALLET</span>
              <span className="preview-dots"><i /><i /><i /></span>
            </div>
            <small>Available balance</small>
            <strong>PHP ••••••</strong>
            <div className="preview-chart">
              <span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span />
            </div>
            <div className="preview-bottomline"><span>INCOME</span><span>SPENDING</span></div>
          </div>

          <p className="login-privacy"><Sparkles size={15} aria-hidden="true" /> A focused space for your finances, and yours alone.</p>
        </section>

        <section className="login-panel">
          <div className="login-panel-brand">
            <Image src="/Personal_Casher_Logo.svg" alt="Personal Casher" width={240} height={160} unoptimized />
          </div>
          <div className="login-form-heading">
            <span className="login-secure"><span /> SECURE SIGN IN</span>
            <h2>Welcome back</h2>
            <p>Sign in to continue to your personal wallet.</p>
          </div>
          <LoginForm />
          <div className="login-panel-footer">
            <ShieldCheck className="login-lock" size={16} aria-hidden="true" />
            <span>Protected sign-in · Your credentials stay private</span>
          </div>
        </section>
      </div>
      <footer className="login-footer"><span>PERSONAL CASHER</span><span>Thoughtful money management</span></footer>
    </main>
  );
}
