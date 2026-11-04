import type { Metadata } from "next"
import { DotGothic16, Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { STUDIO_MAIN_CONTENT_ID } from "@/components/casting/studio-shell"
import { QueryProvider } from "@/components/query-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

const fontDot = DotGothic16({
  subsets: ["latin"],
  variable: "--font-dot",
  weight: "400",
})

/** Application metadata for the Casting & Burst Shooting Studio. */
export const metadata: Metadata = {
  description:
    "Casting and burst shooting studio built with Next.js 16, AI SDK v7, @ai-sdk/fal, Nano Banana Pro, GPT Image 2.5 Sunburst, and Seedance 2.5.",
  title: "Casting Director",
}

/**
 * Root HTML layout with dark-first studio theme, bold Geist grotesque, and Nothing-style dot-matrix typography.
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
        fontDot.variable,
        "font-sans",
        geist.variable
      )}
      lang="en"
      suppressHydrationWarning
    >
      <body>
        <a
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded-full focus-visible:bg-foreground focus-visible:px-4 focus-visible:py-2 focus-visible:text-sm focus-visible:font-medium focus-visible:text-background"
          href={`#${STUDIO_MAIN_CONTENT_ID}`}
        >
          Skip to main content
        </a>
        <ThemeProvider defaultTheme="dark">
          <QueryProvider>
            <TooltipProvider>{children}</TooltipProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
