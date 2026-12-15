"use client";

import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { PillarView } from "@/lib/rmi/respondent-dashboard";

/**
 * The four pillars as a shape: how you rate yourself, and how your stakeholders
 * rate you once any have answered. Colours follow the dashboard's chart palette.
 */
export function PillarRadar({ pillars }: { pillars: PillarView[] }) {
  const hasStakeholders = pillars.some((p) => p.stakeholder);
  const data = pillars.map((p) => ({
    pillar: p.short,
    self: Math.round(p.self.score),
    stakeholders: p.stakeholder ? Math.round(p.stakeholder.score) : 0,
  }));

  const summary = pillars
    .map(
      (p) =>
        `${p.short} ${Math.round(p.self.score)}${
          p.stakeholder ? `, stakeholders ${Math.round(p.stakeholder.score)}` : ""
        }`,
    )
    .join("; ");

  return (
    <div role="img" aria-label={`Score by pillar out of 100. ${summary}.`} className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="rgba(13,36,24,0.12)" />
          <PolarAngleAxis dataKey="pillar" tick={{ fill: "rgba(13,36,24,0.7)", fontSize: 12 }} />
          <PolarRadiusAxis
            angle={90}
            domain={[0, 100]}
            tickCount={5}
            tick={{ fill: "rgba(13,36,24,0.4)", fontSize: 10 }}
            axisLine={false}
          />
          <Radar
            name="You"
            dataKey="self"
            stroke="#1a8656"
            fill="#1a8656"
            fillOpacity={0.28}
            strokeWidth={2}
            isAnimationActive={false}
          />
          {hasStakeholders && (
            <Radar
              name="Stakeholders"
              dataKey="stakeholders"
              stroke="#7cb100"
              fill="#97d700"
              fillOpacity={0.22}
              strokeWidth={2}
              isAnimationActive={false}
            />
          )}
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid rgba(13,36,24,0.12)",
              background: "#fbfaf6",
              fontSize: 12,
            }}
          />
          {hasStakeholders && <Legend wrapperStyle={{ fontSize: 12 }} />}
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
