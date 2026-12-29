import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const styles = {
  primary: "bg-primary text-primary-fg hover:brightness-110",
  ghost: "border border-line bg-surface-2 text-fg hover:border-primary",
  ice: "bg-ice text-ice-fg hover:brightness-110",
  amber: "bg-amber text-amber-fg hover:brightness-110",
  danger: "bg-danger text-danger-fg hover:brightness-110",
  quiet: "bg-transparent text-fg hover:bg-surface-2",
} as const;

export function Btn({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof styles }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-40",
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}
