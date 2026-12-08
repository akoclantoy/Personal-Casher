import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata = {
  title: "Personal Casher",
  description: "A calm, clear personal wallet and cash manager.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body><AppShell>{children}</AppShell></body>
    </html>
  );
}
