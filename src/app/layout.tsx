import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "High Noon — 1v1 duel",
  description: "A first-person western mind-game duel. Load, fire or take cover — at the same time.",
};

export const viewport: Viewport = {
  themeColor: "#1c1420",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
