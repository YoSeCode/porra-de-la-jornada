import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default:    "bg-surface-hover border border-surface-border text-gray-300",
        brand:      "bg-brand-500/20 text-brand-400 border border-brand-500/30",
        active:     "badge-active",
        eliminated: "badge-eliminated",
        pending:    "badge-pending",
        postponed:  "bg-blue-500/20 text-blue-400 border border-blue-500/30",
        premium:    "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30",
        new:        "bg-purple-500/20 text-purple-400 border border-purple-500/30",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
