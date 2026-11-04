import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/** Multi-line field. Same near-white tone and focus halo as {@link Input}, with the field radius. */
function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "w-full resize-none rounded-field bg-raised px-3.5 py-2.5 text-xs leading-relaxed text-foreground transition-colors placeholder:text-muted-foreground focus-ring disabled:pointer-events-none disabled:opacity-40 aria-invalid:bg-destructive/10",
        className
      )}
      data-slot="textarea"
      {...props}
    />
  )
}

export { Textarea }
