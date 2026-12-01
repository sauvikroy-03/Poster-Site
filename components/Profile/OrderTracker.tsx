"use client";

import React, { useEffect, useState } from "react";
import { ClipboardCheck, Package, PackageCheck, Printer, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Edit the `statuses` arrays so they match your `order_status` enum.
 * `timeStatuses` (optional) picks which history row supplies the date shown.
 */
const STEPS: {
  key: string;
  label: string;
  icon: typeof Package;
  statuses: string[];
  timeStatuses?: string[];
}[] = [
  { key: "placed", label: "Placed", icon: ClipboardCheck, statuses: ["confirmed"], timeStatuses: ["confirmed"] },
  { key: "printed", label: "Printed", icon: Printer, statuses: ["printed"] },
  { key: "packed", label: "Packed", icon: Package, statuses: ["packed"] },
  { key: "delivered", label: "Delivered", icon: PackageCheck, statuses: ["delivered"] },
];

const CANCELLED = ["cancelled", "canceled"];

export interface StatusHistoryRow {
  status: string;
  changed_at: string;
}

interface OrderTrackerProps {
  /** Current value of orders.status */
  status: string;
  /** Rows from order_status_history for this order */
  history?: StatusHistoryRow[];
}

// Fixed timezone so server and browser always render the same text
const TZ = "Asia/Kolkata";

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: TZ });

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ });

const formatStamp = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

/** Earliest time any of these statuses was recorded */
function firstTime(history: StatusHistoryRow[], statuses: string[]) {
  return history
    .filter((h) => statuses.includes(h.status))
    .map((h) => h.changed_at)
    .sort()[0];
}

export default function OrderTracker({ status, history = [] }: OrderTrackerProps) {
  // Lets the lines draw in once on load
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  if (CANCELLED.includes(status)) {
    const when = firstTime(history, CANCELLED);
    return (
      <div className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive sm:text-sm">
        <XCircle size={15} className="shrink-0" />
        <span>Order cancelled</span>
        {when && <span className="font-normal text-destructive/80">on {formatStamp(when)}</span>}
      </div>
    );
  }

  const found = STEPS.findIndex((s) => s.statuses.includes(status));
  const currentIndex = found === -1 ? 0 : found;
  const isDelivered = status === "delivered";
  const accent = isDelivered ? "bg-primary text-primary-foreground" : "bg-primary text-primary-foreground";

  const stepData = STEPS.map((step, i) => {
    const isDone = i < currentIndex || isDelivered;
    const isCurrent = i === currentIndex && !isDelivered;
    const isReached = isDone || isCurrent;
    const when = isReached ? firstTime(history, step.timeStatuses ?? step.statuses) : undefined;
    return { step, isDone, isCurrent, isReached, when };
  });

  const hasDates = stepData.some((s) => s.when);

  return (
    <div className="w-full">
      {/* Compact stepper: capped width, left-aligned */}
      <ol className="grid w-full max-w-[26rem] grid-cols-4 sm:max-w-[30rem]" aria-label="Order progress">
        {stepData.map(({ step, isDone, isCurrent, isReached, when }, i) => {
          const Icon = step.icon;
          const isLast = i === STEPS.length - 1;

          return (
            <li
              key={step.key}
              aria-current={isCurrent ? "step" : undefined}
              className="flex min-w-0 flex-col items-center gap-2 text-center"
            >
              <span
                className={cn(
                  "flex min-h-[26px] items-end px-0.5 text-[11px] leading-[13px] sm:min-h-0 sm:text-[13px] sm:leading-4",
                  isCurrent ? "font-bold text-foreground" : isReached ? "font-medium text-foreground/80" : "font-medium text-muted-foreground"
                )}
              >
                {step.label}
              </span>

              <div className="relative flex w-full justify-center">
                {/* Line to the next step, drawn in one after another */}
                {!isLast && (
                  <span
                    aria-hidden
                    className="absolute left-1/2 top-1/2 h-0.5 w-full -translate-y-1/2 bg-muted"
                  >
                    <span
                      className={cn(
                        "block h-full transition-[width] duration-500 ease-out motion-reduce:transition-none",
                        accent
                      )}
                      style={{
                        width: mounted && isDone ? "100%" : "0%",
                        transitionDelay: `${i * 200}ms`,
                      }}
                    />
                  </span>
                )}

                <span
                  className={cn(
                    "relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 bg-card sm:h-8 sm:w-8",
                    isDone && cn("border-transparent", accent),
                    isCurrent && "border-border text-foreground ring-4 ring-border/10",
                    !isReached && "border-border/40 text-muted-foreground/40"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2.25} />
                </span>
              </div>

              {/* Date only, no time */}
              <span
                className={cn(
                  "text-[11px] font-medium leading-[14px] text-muted-foreground sm:text-xs",
                  hasDates && "min-h-[14px]"
                )}
              >
                {when ? formatDay(when) : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}