import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ThemeProvider } from "@/components/theme-preference";
import { parseThemePreference, themeCookie } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "SyncUp",
  description: "Find your people. Not just profiles.",
  icons: {
    icon: [
      { url: "/brand/favicon.ico", sizes: "any" },
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/brand/app-icon.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const preference = parseThemePreference((await cookies()).get(themeCookie)?.value);

  return (
    <html lang="en" data-scroll-behavior="smooth" data-theme={preference}>
      <body><ThemeProvider initialPreference={preference}>{children}</ThemeProvider></body>
    </html>
  );
}
