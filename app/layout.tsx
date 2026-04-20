import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://pdfglint.mdtuhinhasnat.online'),
  title: {
    template: '%s | PdfGlint',
    default: 'PdfGlint - Open Source PDF Editor',
  },
  description: "A lightning fast, offline capable web-based PDF Editor. Insert pictures, replace images, and edit PDF text securely inside your browser.",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://pdfglint.mdtuhinhasnat.online",
    title: "PdfGlint - Replace & Insert PDF Images Online",
    description: "Free and open-source PDF Editor. Redesign, insert, and edit your PDFs securely without uploading files to random servers.",
    siteName: "PdfGlint",
    images: [{ url: "/pdfglint.png", width: 512, height: 512, alt: "PdfGlint Editor GUI Snapshot" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "PdfGlint Output Quality",
    description: "Open-source PDF editor handling advanced image insertions.",
    images: ["/pdfglint.png"],
  },
  alternates: {
    canonical: '/',
  },
  manifest: "/manifest.json",
  icons: {
    icon: "/pdfglint.png",
    apple: "/AppIcons/appstore.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#27272a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <link rel="apple-touch-icon" href="/AppIcons/appstore.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/AppIcons/playstore.png" />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `if ('serviceWorker' in navigator) { window.addEventListener('load', function() { navigator.serviceWorker.register('/sw.js'); }); }`,
          }}
        />
      </body>
    </html>
  );
}
