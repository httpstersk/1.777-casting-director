"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"

/**
 * Flat toggle switch built on Base UI's `Switch` primitive. Off is a tonal
 * track with a solid thumb; on inverts to a solid track with a counter thumb.
 */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-6 w-10 shrink-0 items-center rounded-full bg-accent p-0.5 transition-colors duration-150 motion-reduce:transition-none focus-ring disabled:cursor-not-allowed disabled:opacity-40 data-[checked]:bg-primary",
        className
      )}
      data-slot="switch"
      {...props}
    >
      <SwitchPrimitive.Thumb
        className="block size-5 rounded-full bg-primary transition-transform duration-150 motion-reduce:transition-none data-[checked]:translate-x-4 data-[checked]:bg-primary-foreground"
        data-slot="switch-thumb"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
