import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Trip Idea Agent",
  description: "Single-turn travel suggestion agent powered by the Claude Agent SDK.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
