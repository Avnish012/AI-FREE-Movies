import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI FREE Movies",
  description: "Votre bibliothèque de films et séries, réunie au même endroit."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
