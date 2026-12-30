import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface SummaryStat {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
  iconClass?: string;
  valueClass?: string;
}

/**
 * Ringkasan angka dalam satu kartu agar tidak repetitif.
 * Mobile: 2x2 (atau 3 kolom untuk 3 statistik); desktop: sejajar.
 */
export function StatSummary({
  stats,
  className,
}: {
  stats: SummaryStat[];
  className?: string;
}) {
  const cols =
    stats.length >= 4
      ? "grid-cols-2 sm:grid-cols-4"
      : stats.length === 3
        ? "grid-cols-3"
        : "grid-cols-2";

  return (
    <Card className={cn("gap-0 overflow-hidden py-0", className)}>
      <div className={cn("grid gap-px bg-border/70", cols)}>
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="flex min-w-0 flex-col gap-1 bg-card p-3 sm:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] leading-tight text-muted-foreground sm:text-xs">
                  {stat.label}
                </p>
                {Icon && (
                  <span
                    className={cn(
                      "hidden size-8 shrink-0 items-center justify-center rounded-lg sm:flex",
                      stat.iconClass,
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                )}
              </div>
              <p
                className={cn(
                  "text-lg leading-tight font-semibold tracking-tight tabular-nums sm:text-2xl",
                  stat.valueClass,
                )}
              >
                {stat.value}
              </p>
              {stat.hint && (
                <p className="text-[10px] leading-snug text-muted-foreground sm:text-[11px]">
                  {stat.hint}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
