import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quadratic Polypad",
  description:
    "An interactive visual math studio for solving quadratic equations with graphs, roots, and completing the square.",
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
