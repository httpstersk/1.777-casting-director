import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { STUDIO_MAIN_CONTENT_ID } from "@/components/casting/studio-shell"
import { IconProvider } from "@/components/icon-provider"
import { QueryProvider } from "@/components/query-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

/** Application metadata for the Casting & Burst Shooting Studio. */
export const metadata: Metadata = {
  description:
    "Casting and burst shooting studio built with Next.js 16, AI SDK v7, @ai-sdk/fal, Nano Banana Pro, GPT Image 2.5 Sunburst, and Seedance 2.5.",
  title: "Casting Director",
}

/**
 * Root HTML layout with the fixed dark studio theme: a near-black frame carrying
 * light grey tiles. Geist carries text; Geist Mono carries prompts. Phosphor
 * icons default to the hairline "light" weight everywhere.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      className={cn(
        "antialiased",
        fontMono.variable,
        "font-sans",
        geist.variable
      )}
      lang="en"
      suppressHydrationWarning
    >
      <body>
        <a
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded-full focus-visible:bg-primary focus-visible:px-4 focus-visible:py-2 focus-visible:text-xs focus-visible:font-medium focus-visible:text-primary-foreground"
          href={`#${STUDIO_MAIN_CONTENT_ID}`}
        >
          Skip to main content
        </a>
        <ThemeProvider defaultTheme="dark" forcedTheme="dark">
          <QueryProvider>
            <TooltipProvider>
              <IconProvider>{children}</IconProvider>
            </TooltipProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
