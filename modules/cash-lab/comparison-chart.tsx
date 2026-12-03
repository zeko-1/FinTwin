"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PlanResult } from "@/modules/schemas";

const COLORS = {
  grid: "var(--lab-stage-grid)",
  axis: "var(--lab-stage-muted)",
  reserve: "var(--lab-reserve)",
  tested: "var(--lab-stage-tested-line)",
  alternative: "var(--lab-stage-alternative-line)",
  dotEdge: "var(--lab-stage-fill)",
};

type Props = {
  tested: PlanResult;
  alternative?: PlanResult;
  reserve: number;
  month: number | null;
  rtl: boolean;
  chartLabel: string;
  formatAxis: (halalas: number) => string;
  chooseMonth: (month: number) => void;
};

export function ComparisonChart({
  tested,
  alternative,
  reserve,
  month,
  rtl,
  chartLabel,
  formatAxis,
  chooseMonth,
}: Props) {
  const data = tested.months.map((row, index) => ({
    month: row.month,
    tested: row.closing,
    alternative: alternative?.months[index].closing,
  }));
  const selected = data.find((row) => row.month === month);
  return (
    <div className="lab-plot" role="group" aria-label={chartLabel}>
      <ResponsiveContainer
        width="100%"
        height="100%"
        initialDimension={{ width: 280, height: 220 }}
      >
        <LineChart
          data={data}
          accessibilityLayer={false}
          margin={{
            top: 14,
            right: rtl ? 3 : 13,
            left: rtl ? 13 : 3,
            bottom: 0,
          }}
          onClick={({ activeLabel }) => {
            if (data.some(({ month }) => month === Number(activeLabel)))
              chooseMonth(Number(activeLabel));
          }}
        >
          <Tooltip trigger="click" content={() => null} cursor={false} />
          <CartesianGrid
            vertical={false}
            stroke={COLORS.grid}
            strokeOpacity={0.55}
          />
          <XAxis
            dataKey="month"
            interval={0}
            reversed={rtl}
            axisLine={false}
            tickLine={false}
            tickMargin={6}
            tick={{ fill: COLORS.axis, fontSize: 12 }}
          />
          <YAxis
            orientation={rtl ? "right" : "left"}
            width={rtl ? 54 : 46}
            allowDecimals={false}
            domain={["auto", "auto"]}
            axisLine={false}
            tickLine={false}
            tick={{ fill: COLORS.axis, fontSize: 11 }}
            tickFormatter={formatAxis}
          />
          <ReferenceLine
            y={reserve}
            stroke={COLORS.reserve}
            strokeWidth={2}
            strokeDasharray="6 5"
            ifOverflow="extendDomain"
          />
          {selected && (
            <ReferenceLine
              x={selected.month}
              stroke={COLORS.axis}
              strokeOpacity={0.38}
            />
          )}
          <Line
            dataKey="tested"
            type="linear"
            stroke={COLORS.tested}
            strokeWidth={2.5}
            strokeDasharray="7 3"
            dot={{
              r: 3,
              fill: COLORS.dotEdge,
              stroke: COLORS.tested,
              strokeWidth: 2,
            }}
            isAnimationActive="auto"
            animationBegin={180}
            animationDuration={1100}
            animationEasing="ease-in-out"
          />
          {alternative && (
            <Line
              dataKey="alternative"
              type="linear"
              stroke={COLORS.alternative}
              strokeWidth={3}
              dot={{
                r: 4,
                fill: COLORS.alternative,
                stroke: COLORS.dotEdge,
                strokeWidth: 1.5,
              }}
              isAnimationActive="auto"
              animationBegin={300}
              animationDuration={1100}
              animationEasing="ease-in-out"
            />
          )}
          {selected?.alternative !== undefined && (
            <ReferenceDot
              x={selected.month}
              y={selected.alternative}
              r={7}
              stroke={COLORS.dotEdge}
              strokeWidth={2}
              fill={COLORS.alternative}
            />
          )}
          {selected && (
            <ReferenceDot
              x={selected.month}
              y={selected.tested}
              r={6}
              stroke={COLORS.tested}
              strokeWidth={2}
              fill={COLORS.dotEdge}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
