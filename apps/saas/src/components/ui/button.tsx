import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "#/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary" | "outline" | "ghost" | "destructive";
  size?: "default" | "sm" | "lg" | "icon";
  asChild?: boolean;
}

/**
 * Tactile pill button aligned with Sextant's Alabaster Ceramic & Obsidian Glass
 * design system. Uses explicit compositor-safe property transitions.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const variants: Record<string, string> = {
      default:
        "bg-ink-1 text-page shadow-xs hover:-translate-y-px hover:opacity-90 hover:shadow-sm active:translate-y-0 active:scale-[0.98]",
      primary:
        "bg-ink-1 text-page shadow-xs hover:-translate-y-px hover:opacity-90 hover:shadow-sm active:translate-y-0 active:scale-[0.98]",
      outline:
        "border border-border-strong bg-panel/85 text-ink-1 shadow-xs backdrop-blur-xs hover:border-ink-3/60 hover:bg-panel-2 active:scale-[0.98]",
      ghost: "text-ink-2 hover:bg-panel-2 hover:text-ink-1",
      destructive:
        "bg-down text-white shadow-xs hover:opacity-90 active:scale-[0.98] dark:text-zinc-950",
    };
    const sizes: Record<string, string> = {
      default: "h-10 px-4.5 py-2 text-sm",
      sm: "h-8 px-3.5 text-xs",
      lg: "h-12 px-7 text-[15px]",
      icon: "h-9 w-9 p-0 text-sm",
    };
    return (
      <Comp
        ref={ref}
        className={cn(
          "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-200 focus-visible:ring-2 focus-visible:ring-coral-500/35 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50",
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
