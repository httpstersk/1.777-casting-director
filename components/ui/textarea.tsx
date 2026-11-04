import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/** Multi-line field. Same tone and focus halo as {@link Input}, with the field radius. */
function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "w-full resize-none rounded-field bg-secondary px-3.5 py-3 text-xs leading-relaxed font-medium text-foreground transition-colors placeholder:text-muted-foreground focus-ring disabled:pointer-events-none disabled:opacity-40 aria-invalid:bg-destructive/10",
        className
      )}
      data-slot="textarea"
      {...props}
    />
  )
}

export { Textarea }
