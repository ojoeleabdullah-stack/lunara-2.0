import type { Metadata, Viewport } from "next";
import { Archivo, Anton } from "next/font/google";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  display: "swap",
});

const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LUNARA — One record for grassroots football",
  description:
    "Fixtures in one tap, results from the pitch, a public page that stays correct. LUNARA is the operating system for Nigerian grassroots football.",
  applicationName: "LUNARA",
  openGraph: {
    title: "LUNARA — One record for grassroots football",
    description:
      "Run the tournament. Publish the results. Engage the fans. Discover the talent.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#07100b",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${archivo.variable} ${anton.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
