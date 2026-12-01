import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair" });
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Casa Española | Spanish Language Academy", template: "%s | Casa Española" },
  description: "Learn Spanish online or in class, from A1 to B2, with expert teachers at Casa Española.",
  openGraph: { title: "Casa Española", description: "Spanish courses A1–B2, online and offline.", type: "website" },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${inter.variable} ${playfair.variable}`}><body className="font-sans">{children}</body></html>;
}
