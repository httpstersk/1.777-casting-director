"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"

/**
 * Flat matte toggle switch built on Base UI's `Switch` primitive.
 * Track and thumb invert between `bg-secondary`/`bg-foreground` (off) and
 * `bg-foreground`/`bg-background` (on), matching the zero-shadow selection
 * language used across the studio canvas tiles.
 */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-6 w-10 shrink-0 items-center rounded-full bg-secondary p-0.5 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[checked]:bg-foreground",
        className
      )}
      data-slot="switch"
      {...props}
    >
      <SwitchPrimitive.Thumb
        className="block size-5 rounded-full bg-foreground transition-transform duration-150 data-[checked]:translate-x-4 data-[checked]:bg-background"
        data-slot="switch-thumb"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
