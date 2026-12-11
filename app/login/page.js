import Image from "next/image";
import { ArrowUpRight, Download, ShieldCheck, Sparkles } from "lucide-react";
import LoginForm from "@/components/LoginForm";

export const metadata = {
  title: "Sign in | Personal Casher",
  description: "Sign in to your Personal Casher wallet and private transaction history.",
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
            <span className="login-kicker"><span /> YOUR PERSONAL FINANCE SPACE</span>
            <h1>Your money,<br />your <em>wallet.</em></h1>
            <p>Create an account to manage your own wallet and transaction history.</p>
          </div>

          <div className="login-preview" aria-hidden="true">
            <div className="preview-topline">
              <span><i /> YOUR WALLET</span>
              <span className="preview-dots"><i /><i /><i /></span>
            </div>
            <small>Available balance</small>
            <strong>PHP ••••••</strong>
            <div className="preview-chart">
              <span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span />
            </div>
            <div className="preview-bottomline"><span>INCOME</span><span>SPENDING</span></div>
          </div>

          <p className="login-privacy"><Sparkles size={15} aria-hidden="true" /> Your wallet and transaction history are private to your account.</p>
        </section>

        <section className="login-panel">
          <div className="login-panel-brand">
            <Image src="/Personal_Casher_Logo.svg" alt="Personal Casher" width={240} height={160} unoptimized />
          </div>
          <LoginForm />
          <a
            className="install-app-link"
            href="https://web2apkpro.com/download/5FB6C51/Personal-Casher"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Download size={18} aria-hidden="true" />
            <span><strong>Install the Android app</strong><small>Continue to the app download</small></span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </a>
          <div className="login-panel-footer">
            <ShieldCheck className="login-lock" size={16} aria-hidden="true" />
            <span>Your sign-in is private · Wallet data is shared</span>
          </div>
        </section>
      </div>
      <footer className="login-footer"><span>PERSONAL CASHER</span><span>Thoughtful money management</span></footer>
    </main>
  );
}
