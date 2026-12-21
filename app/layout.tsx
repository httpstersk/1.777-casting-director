import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { IconProvider } from "@/components/icon-provider"
import { QueryProvider } from "@/components/query-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { STUDIO_MAIN_CONTENT_ID } from "@/lib/studio/constants"
import { cn } from "@/lib/utils"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

/** Application metadata for the Casting & Burst Shooting Studio. */
export const metadata: Metadata = {
  applicationName: "1.777 Casting Director",
  authors: [{ name: "1.777 Studio", url: "https://1777.studio" }],
  creator: "1.777 Studio",
  description:
    "11-step AI casting, voice design, character video sheets, 3D previz, multi-camera burst shooting, and video direction studio on an infinite canvas.",
  keywords: [
    "casting director",
    "AI filmmaking",
    "storyboard",
    "3D previz",
    "Nano Banana 3",
    "Seedream",
    "Seedance",
    "Seed Audio 1.5",
    "fal.ai",
    "Replicate",
    "Pika API",
    "Sunra",
    "Next.js",
  ],
  metadataBase: new URL("https://1777.studio"),
  openGraph: {
    description:
      "Turn a reference portrait and a location still into character sheets, voiced video sheets, 3D previz, multi-camera burst clips, a storyboard, and directed 1080p video drafts.",
    siteName: "1.777 Casting Director",
    title: "1.777 Casting Director",
    type: "website",
  },
  title: "1.777 Casting Director",
  twitter: {
    card: "summary_large_image",
    description:
      "11-step AI casting, voice design, character video sheets, 3D previz, multi-camera burst shooting, and video direction studio.",
    title: "1.777 Casting Director",
  },
}

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");var d=t==="light"||t==="dark"?t:"dark";var r=document.documentElement;r.classList.remove("light","dark");r.classList.add(d);r.style.colorScheme=d;}catch(e){}})();`

/**
 * Root HTML layout with the dark-first studio theme (toggle with "D"). Geist
 * carries text; Geist Mono carries prompts. Phosphor icons default to the
 * hairline "light" weight everywhere.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      className={cn(
        "dark antialiased",
        fontMono.variable,
        "font-sans",
        geist.variable
      )}
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <a
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded-full focus-visible:bg-primary focus-visible:px-4 focus-visible:py-2 focus-visible:text-xs focus-visible:font-medium focus-visible:text-primary-foreground"
          href={`#${STUDIO_MAIN_CONTENT_ID}`}
        >
          Skip to main content
        </a>
        <ThemeProvider>
          <QueryProvider>
            <TooltipProvider delay={280}>
              <IconProvider>{children}</IconProvider>
            </TooltipProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
