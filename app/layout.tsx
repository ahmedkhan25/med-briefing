import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Medical Briefing Agent",
  description: "RAG/API-grounded medical condition intelligence briefing prototype.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
