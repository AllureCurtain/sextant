import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "#/lib/utils";

export type ButtonVariant = "default" | "primary" | "outline" | "ghost" | "destructive";
export type ButtonSize = "xs" | "sm" | "default" | "lg" | "icon";
export type ButtonShape = "default" | "pill";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  asChild?: boolean;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  default:
    "bg-ink-1 text-page shadow-xs hover:-translate-y-px hover:opacity-90 hover:shadow-sm active:translate-y-0 active:scale-[0.98]",
  primary:
    "bg-ink-1 text-page shadow-xs hover:-translate-y-px hover:opacity-90 hover:shadow-sm active:translate-y-0 active:scale-[0.98]",
  outline:
    "border border-border-strong bg-panel text-ink-1 hover:border-ink-3/60 hover:bg-panel-2 active:scale-[0.98]",
  ghost: "text-ink-2 hover:bg-panel-2 hover:text-ink-1",
  destructive:
    "bg-down text-white shadow-xs hover:opacity-90 active:scale-[0.98] dark:text-zinc-950",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-xs rounded-md",
  sm: "h-8 px-3 text-xs rounded-lg",
  default: "h-9 px-3.5 text-sm rounded-lg",
  lg: "h-11 px-6 text-sm rounded-lg",
  icon: "h-8 w-8 p-0 text-sm rounded-lg",
};

/**
 * Compact console & marketing button aligned with Sextant's Alabaster Ceramic & Smoked Charcoal
 * design system. Uses explicit compositor-safe property transitions.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "default",
      size = "default",
      shape = "default",
      asChild = false,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(
          "inline-flex cursor-pointer items-center justify-center gap-2 font-semibold select-none transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-200 focus-visible:ring-2 focus-visible:ring-coral-500/35 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50",
          BUTTON_VARIANTS[variant],
          BUTTON_SIZES[size],
          shape === "pill" && "rounded-full",
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
