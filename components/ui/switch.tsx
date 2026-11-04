"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"

/**
 * Flat toggle switch built on Base UI's `Switch` primitive. Off is a tonal
 * track with a near-white thumb; on is a solid ink track with the same thumb.
 */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-6 w-10 shrink-0 items-center rounded-full bg-accent p-0.5 transition-colors duration-150 focus-ring disabled:cursor-not-allowed disabled:opacity-40 data-[checked]:bg-primary",
        className
      )}
      data-slot="switch"
      {...props}
    >
      <SwitchPrimitive.Thumb
        className="block size-5 rounded-full bg-raised transition-transform duration-150 data-[checked]:translate-x-4"
        data-slot="switch-thumb"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
