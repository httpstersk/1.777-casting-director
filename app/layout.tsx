import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"
import { QueryProvider } from "@/components/query-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

/** Application metadata for the 1.777 Casting & Burst Shooting Studio. */
export const metadata: Metadata = {
  description:
    "Agentic casting and burst shooting studio built with Next.js 16, AI SDK v7, @ai-sdk/fal, Nano Banana Pro, GPT Image 2.5 Sunburst, and Seedance 2.5 Draft.",
  title: "1.777 Casting Director · AI SDK v7 Studio",
}

/**
 * Root HTML layout with dark-first studio theme and Geist typography.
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
        <ThemeProvider defaultTheme="dark">
          <QueryProvider>
            <TooltipProvider>{children}</TooltipProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
