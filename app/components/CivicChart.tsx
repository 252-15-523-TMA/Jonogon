"use client";

import { useEffect, useRef } from "react";
import {
  Chart,
  type ChartConfiguration,
  type ChartData,
  type ChartOptions,
  type ChartType,
  registerables,
} from "chart.js";

let registered = false;
function ensureRegistered() {
  if (!registered) {
    Chart.register(...registerables);
    registered = true;
  }
}

export default function CivicChart<TType extends ChartType = ChartType>({
  type,
  data,
  options,
  darkMode,
  height = 240,
  ariaLabel,
}: {
  type: TType;
  data: ChartData<TType>;
  options?: ChartOptions<TType>;
  darkMode: boolean;
  height?: number;
  ariaLabel: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<TType> | null>(null);

  useEffect(() => {
    ensureRegistered();
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const textColor = darkMode ? "#CBD5E1" : "#334155";
    const gridColor = darkMode ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)";

    const baseScales =
      type === "doughnut" || type === "pie"
        ? undefined
        : {
            x: {
              ticks: { color: textColor, font: { size: 11 } },
              grid: { color: gridColor },
            },
            y: {
              ticks: { color: textColor, font: { size: 11 } },
              grid: { color: gridColor },
            },
          };

    const config: ChartConfiguration<TType> = {
      type,
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: {
              color: textColor,
              boxWidth: 12,
              font: { size: 11, weight: 600 },
            },
          },
          tooltip: {
            backgroundColor: darkMode ? "#0F172A" : "#18332A",
            titleColor: "#FFFFFF",
            bodyColor: "#F1F5F9",
            padding: 10,
            cornerRadius: 8,
          },
        },
        ...(baseScales ? { scales: baseScales } : {}),
        ...options,
      } as ChartOptions<TType>,
    };

    chartRef.current = new Chart(canvas, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, data, options, darkMode]);

  return (
    <div className="relative w-full" style={{ height: `${height}px` }}>
      <canvas ref={canvasRef} aria-label={ariaLabel} role="img" />
    </div>
  );
}
