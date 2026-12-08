import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata = {
  title: "Personal Casher",
  description: "A calm, clear personal wallet and cash manager.",
  applicationName: "Personal Casher",
  icons: {
    icon: "/Personal_Casher_Logo.svg",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body><AppShell>{children}</AppShell></body>
    </html>
  );
}
