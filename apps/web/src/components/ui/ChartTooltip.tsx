import { type ReactNode, useCallback, useRef, useState } from "react";

export interface TooltipState {
  x: number;
  y: number;
  content: ReactNode;
}

export const useChartTooltip = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const show = useCallback((target: HTMLElement, content: ReactNode, anchor: "center" | "end" = "center") => {
    const container = containerRef.current;
    if (!container) return;
    const box = container.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const x = anchor === "end" ? rect.right - box.left : rect.left - box.left + rect.width / 2;
    setTooltip({ x, y: rect.top - box.top, content });
  }, []);

  const hide = useCallback(() => setTooltip(null), []);

  return { containerRef, tooltip, show, hide };
};

export const ChartTooltip = ({ tooltip }: { tooltip: TooltipState | null }) =>
  tooltip ? (
    <div className="chart-tooltip" role="tooltip" style={{ left: tooltip.x, top: tooltip.y }}>
      {tooltip.content}
    </div>
  ) : null;
