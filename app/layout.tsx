import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Poppins } from "next/font/google";
import "./globals.css";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import { Toaster } from "@/components/ui/toast";

import  { ThemeProvider } from "@/components/Themes/ThemeProvider";
import OfferBar from "@/components/Others/OfferBar";
import { WishlistProvider } from "@/components/Wishlist/WishlistProvider";
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"], // pick the weights you actually use
  variable: "--font-poppins",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://posterly.co.in"
).replace(/\/+$/, "");

const SITE_DESCRIPTION =
  "Discover a world of captivating posters at Posterly India. Explore our curated collection of high-quality posters, perfect for adding personality and style to any space. From iconic movie prints to stunning artwork, find the perfect poster to express yourself and transform your walls.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Posterly India",
  title: "Posterly India - Posters for Every Wall",
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Posterly India",
    title: "Posterly India - Posters for Every Wall",
    description: SITE_DESCRIPTION,
  },
  keywords: [
    "posters",
    "wall art",
    "home decor",
    "art prints",
    "movie posters",
    "music posters",
    "vintage posters",
    "modern art",
    "graphic design",
    "poster collection",
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${poppins.variable} ${geistMono.variable} h-full antialiased`}
    >
      
      <body className="min-h-full flex flex-col">
<ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <WishlistProvider>
          <OfferBar />
<Navbar/>
 <Toaster />
{children}
        <Footer />
        </WishlistProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
