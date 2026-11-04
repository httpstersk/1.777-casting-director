import { Input as InputPrimitive } from "@base-ui/react/input"
import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/** Single-line field: a near-white pill on the grey tile, no outline. Focus draws the shared halo. */
function Input({ className, type, ...props }: ComponentProps<"input">) {
  return (
    <InputPrimitive
      className={cn(
        "h-9 w-full min-w-0 rounded-full bg-raised px-3.5 text-xs text-foreground transition-colors placeholder:text-muted-foreground focus-ring disabled:pointer-events-none disabled:opacity-40 aria-invalid:bg-destructive/10 aria-invalid:text-destructive",
        className
      )}
      data-slot="input"
      type={type}
      {...props}
    />
  )
}

export { Input }
