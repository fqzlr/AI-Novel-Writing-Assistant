import { useMemo, useState } from "react";
import { Network } from "lucide-react";
import type { WorldVisualizationPayload } from "@ai-novel/shared/types/world";
import type { ParseKeys } from "i18next";
import { useTranslation } from "@/i18n";
import {
  ROUTE_STYLES,
  RELATION_STYLES,
  getRelationStyle,
  type GraphEdge,
  getRelationTone,
  getRouteStyle,
  type RelationTone,
} from "@/pages/worlds/components/visualization/worldGraphLayout";
import { MobileEmpty } from "../../components/MobileEmpty";
import { MobileSkeleton } from "../../components/MobileSkeleton";
import { MobileBlock, MobileChoiceChip, MobileChoiceRow } from "./worldMobileUi";

type GraphMode = "faction" | "geography" | "power" | "timeline";

const MODE_KEYS: Array<{ value: GraphMode; labelKey: ParseKeys<"mobile"> }> = [
  { value: "faction", labelKey: "worldGraphFactions" },
  { value: "geography", labelKey: "worldGraphGeography" },
  { value: "power", labelKey: "worldGraphPower" },
  { value: "timeline", labelKey: "worldGraphTimeline" },
];

const FACTION_TYPE_COLORS: Record<string, string> = {
  state: "#2563eb",
  faction: "#0d9488",
  race: "#d97706",
  organization: "#7c3aed",
  other: "#64748b",
};

const NODE_TYPE_KEYS: Record<string, ParseKeys<"mobile">> = {
  state: "worldGraphTypeState",
  faction: "worldGraphTypeFaction",
  race: "worldGraphTypeRace",
  organization: "worldGraphTypeOrganization",
  other: "worldGraphTypeOther",
};

const DIRECTION_ANCHORS: Record<string, { x: number; y: number }> = {
  north: { x: 0.5, y: 0.06 },
  south: { x: 0.5, y: 0.94 },
  east: { x: 0.94, y: 0.5 },
  west: { x: 0.06, y: 0.5 },
  center: { x: 0.5, y: 0.5 },
  northeast: { x: 0.82, y: 0.16 },
  northwest: { x: 0.18, y: 0.16 },
  southeast: { x: 0.82, y: 0.84 },
  southwest: { x: 0.18, y: 0.84 },
};

const VIEW = { width: 360, height: 300 };
const NODE_RADIUS = 14;
const CHART = { left: 44, right: 316, top: 42, bottom: 258 };

interface PlotNode {
  id: string;
  label: string;
  color: string;
  x: number;
  y: number;
}

function monogram(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) {
    return "?";
  }
  return Array.from(trimmed).slice(0, 2).join("");
}

function nodeCaption(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) {
    return "?";
  }
  const chars = Array.from(trimmed);
  return chars.length <= 6 ? trimmed : `${chars.slice(0, 5).join("")}…`;
}

function clampToChart(point: { x: number; y: number }) {
  return {
    x: Math.min(CHART.right, Math.max(CHART.left, point.x)),
    y: Math.min(CHART.bottom, Math.max(CHART.top, point.y)),
  };
}

function ringPositions(count: number): Array<{ x: number; y: number }> {
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2 - 6;
  const rx = Math.min(132, Math.max(78, 46 + count * 15));
  const ry = Math.min(104, Math.max(66, 38 + count * 12));
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / Math.max(count, 1);
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
}

/** Groups nodes sharing a compass anchor and fans them out so labels stay apart. */
function compassPositions(
  nodes: Array<{ id: string; directionHint?: string }>,
): Array<{ x: number; y: number }> {
  const groups = new Map<string, number[]>();
  nodes.forEach((node, index) => {
    const key = node.directionHint && DIRECTION_ANCHORS[node.directionHint] ? node.directionHint : "center";
    const list = groups.get(key) ?? [];
    list.push(index);
    groups.set(key, list);
  });
  const result = new Array<{ x: number; y: number }>(nodes.length);
  for (const [direction, indexes] of groups.entries()) {
    const anchor = DIRECTION_ANCHORS[direction] ?? DIRECTION_ANCHORS.center;
    const baseX = CHART.left + anchor.x * (CHART.right - CHART.left);
    const baseY = CHART.top + anchor.y * (CHART.bottom - CHART.top);
    indexes.forEach((nodeIndex, position) => {
      if (indexes.length === 1) {
        result[nodeIndex] = clampToChart({ x: baseX, y: baseY });
        return;
      }
      const angle = (Math.PI * 2 * position) / indexes.length;
      const spread = Math.min(42, 18 + indexes.length * 7);
      result[nodeIndex] = clampToChart({
        x: baseX + Math.cos(angle) * spread,
        y: baseY + Math.sin(angle) * spread * 0.8,
      });
    });
  }
  return result;
}

function curvePath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const bend = Math.min(26, length * 0.12);
  const controlX = midX - (dy / length) * bend;
  const controlY = midY + (dx / length) * bend;
  return `M ${from.x} ${from.y} Q ${controlX} ${controlY} ${to.x} ${to.y}`;
}

export function WorldGraphView({
  payload,
  loading,
}: {
  payload?: WorldVisualizationPayload;
  loading: boolean;
}) {
  const { t } = useTranslation("mobile");
  const [mode, setMode] = useState<GraphMode>("faction");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const factionNodes = useMemo(() => {
    const nodes = payload?.factionGraph.nodes ?? [];
    const points = ringPositions(nodes.length);
    return nodes.map<PlotNode>((node, index) => ({
      id: node.id,
      label: node.label,
      color: FACTION_TYPE_COLORS[node.type] ?? FACTION_TYPE_COLORS.other,
      x: points[index]?.x ?? VIEW.width / 2,
      y: points[index]?.y ?? VIEW.height / 2,
    }));
  }, [payload?.factionGraph.nodes]);

  const geographyNodes = useMemo(() => {
    const nodes = payload?.geographyMap.nodes ?? [];
    const points = compassPositions(nodes);
    return nodes.map<PlotNode>((node, index) => {
      const riskLevel = node.riskLevel;
      const color = typeof riskLevel === "number"
        ? riskLevel >= 4
          ? "#dc2626"
          : riskLevel >= 3
            ? "#d97706"
            : "#0284c7"
        : "#0284c7";
      return {
        id: node.id,
        label: node.label,
        color,
        x: points[index]?.x ?? VIEW.width / 2,
        y: points[index]?.y ?? VIEW.height / 2,
      };
    });
  }, [payload?.geographyMap.nodes]);

  const activeNodes = mode === "geography" ? geographyNodes : factionNodes;
  const activeEdges: GraphEdge[] = mode === "geography"
    ? payload?.geographyMap.edges ?? []
    : payload?.factionGraph.edges ?? [];
  const nodeById = useMemo(() => new Map(activeNodes.map((node) => [node.id, node])), [activeNodes]);

  const relatedEdges = useMemo(() => {
    if (!selectedId) {
      return [];
    }
    return activeEdges.filter((edge) => edge.source === selectedId || edge.target === selectedId);
  }, [activeEdges, selectedId]);

  const selectedNode = selectedId ? nodeById.get(selectedId) ?? null : null;
  const sourceDetail = useMemo(() => {
    if (!selectedId || mode === "geography") {
      return null;
    }
    return (payload?.factionGraph.nodes ?? []).find((node) => node.id === selectedId) ?? null;
  }, [mode, payload?.factionGraph.nodes, selectedId]);
  const placeDetail = useMemo(() => {
    if (!selectedId || mode !== "geography") {
      return null;
    }
    return (payload?.geographyMap.nodes ?? []).find((node) => node.id === selectedId) ?? null;
  }, [mode, payload?.geographyMap.nodes, selectedId]);

  const relationLegend = useMemo(() => {
    if (mode === "geography") {
      const routeTypes = new Set<string>();
      for (const edge of payload?.geographyMap.edges ?? []) {
        const style = getRouteStyle(edge.routeType, edge.relation);
        const key = Object.keys(ROUTE_STYLES).find((item) => ROUTE_STYLES[item] === style);
        if (key) {
          routeTypes.add(key);
        }
      }
      return Array.from(routeTypes).map((key) => ({
        label: ROUTE_STYLES[key].label,
        color: ROUTE_STYLES[key].stroke,
        dash: ROUTE_STYLES[key].dash,
      }));
    }
    const tones = new Set<RelationTone>();
    for (const edge of payload?.factionGraph.edges ?? []) {
      tones.add(getRelationTone(edge));
    }
    const labels: Record<RelationTone, ParseKeys<"mobile">> = {
      affiliation: "worldGraphToneAffiliation",
      alliance: "worldGraphToneAlliance",
      hostile: "worldGraphToneHostile",
      tension: "worldGraphToneTension",
      neutral: "worldGraphToneNeutral",
    };
    return Array.from(tones).map((tone) => ({
      label: t(labels[tone], { defaultValue: "" }),
      color: RELATION_STYLES[tone].stroke,
      dash: RELATION_STYLES[tone].dash,
    }));
  }, [mode, payload?.factionGraph.edges, payload?.geographyMap.edges, t]);

  if (loading) {
    return <MobileSkeleton rows={3} />;
  }

  const powerTree = payload?.powerTree ?? [];
  const timeline = payload?.timeline ?? [];

  return (
    <div className="space-y-5">
      <MobileChoiceRow>
        {MODE_KEYS.map((item) => (
          <MobileChoiceChip
            key={item.value}
            active={mode === item.value}
            onClick={() => {
              setMode(item.value);
              setSelectedId(null);
            }}
          >
            {t(item.labelKey, { defaultValue: "" })}
          </MobileChoiceChip>
        ))}
      </MobileChoiceRow>

      {mode === "faction" || mode === "geography" ? (
        activeNodes.length === 0 ? (
          <MobileEmpty
            icon={<Network aria-hidden />}
            title={t("worldGraphEmptyTitle")}
            description={t("worldGraphEmptyDescription")}
          />
        ) : (
          <>
            <section className="rounded-2xl bg-muted/40 p-3">
              <svg
                viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
                role="img"
                aria-label={t(mode === "faction" ? "worldGraphFactions" : "worldGraphGeography")}
                className="w-full text-foreground"
              >
                {mode === "geography" ? (
                  <ellipse
                    cx={VIEW.width / 2}
                    cy={VIEW.height / 2}
                    rx={150}
                    ry={122}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity={0.1}
                    strokeDasharray="2 7"
                  />
                ) : null}

                {activeEdges.map((edge, index) => {
                  const from = nodeById.get(edge.source);
                  const to = nodeById.get(edge.target);
                  if (!from || !to) {
                    return null;
                  }
                  const style = mode === "geography"
                    ? getRouteStyle(edge.routeType, edge.relation)
                    : getRelationStyle(edge);
                  const highlighted = selectedId === edge.source || selectedId === edge.target;
                  return (
                    <path
                      key={`${edge.source}-${edge.target}-${index}`}
                      d={curvePath(from, to)}
                      fill="none"
                      stroke={style.stroke}
                      strokeWidth={highlighted ? 2 : 1.2}
                      strokeDasharray={style.dash}
                      strokeOpacity={selectedId && !highlighted ? 0.22 : 0.7}
                    />
                  );
                })}

                {activeNodes.map((node) => {
                  const active = selectedId === node.id;
                  const dimmed = selectedId !== null && !active && !relatedEdges.some(
                    (edge) => edge.source === node.id || edge.target === node.id,
                  );
                  return (
                    <g
                      key={node.id}
                      className="cursor-pointer"
                      opacity={dimmed ? 0.4 : 1}
                      onClick={() => setSelectedId(active ? null : node.id)}
                    >
                      {active ? (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={NODE_RADIUS + 5}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.5}
                          strokeOpacity={0.45}
                        />
                      ) : null}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={NODE_RADIUS}
                        style={{ fill: "hsl(var(--background))" }}
                        stroke={node.color}
                        strokeWidth={active ? 2.6 : 1.8}
                      />
                      <text
                        x={node.x}
                        y={node.y + 3.2}
                        textAnchor="middle"
                        style={{ fill: node.color }}
                        className="text-[9px] font-semibold"
                      >
                        {monogram(node.label)}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + NODE_RADIUS + 11}
                        textAnchor="middle"
                        paintOrder="stroke"
                        strokeWidth={3}
                        style={{ fill: "hsl(var(--foreground))", stroke: "hsl(var(--muted))" }}
                        className="text-[10px]"
                      >
                        {nodeCaption(node.label)}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {relationLegend.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 px-1">
                  {relationLegend.map((item) => (
                    <span key={item.label} className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <span
                        aria-hidden
                        className="inline-block h-[2px] w-4 rounded-full"
                        style={{
                          backgroundColor: item.color,
                          opacity: 0.85,
                          backgroundImage: item.dash ? `repeating-linear-gradient(to right, ${item.color} 0 3px, transparent 3px 5px)` : undefined,
                        }}
                      />
                      {item.label}
                    </span>
                  ))}
                </div>
              ) : null}
            </section>

            {selectedNode ? (
              <section className="mobile-sheet-in rounded-2xl bg-muted/40 p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 text-[15px] font-semibold leading-6 text-foreground">{selectedNode.label}</h3>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="shrink-0 text-[12px] text-muted-foreground active:text-foreground"
                  >
                    {t("worldGraphCloseDetail")}
                  </button>
                </div>

                {sourceDetail ? (
                  <dl className="mt-2 space-y-1.5">
                    {sourceDetail.type ? (
                      <div className="flex gap-2 text-[12.5px] leading-[1.65]">
                        <dt className="shrink-0 text-muted-foreground">{t("worldGraphNodeType")}</dt>
                        <dd className="min-w-0 text-foreground/85">
                          {NODE_TYPE_KEYS[sourceDetail.type.trim().toLowerCase()]
                            ? t(NODE_TYPE_KEYS[sourceDetail.type.trim().toLowerCase()], { defaultValue: "" })
                            : sourceDetail.type}
                        </dd>
                      </div>
                    ) : null}
                    {sourceDetail.objective ? (
                      <div className="flex gap-2 text-[12.5px] leading-[1.65]">
                        <dt className="shrink-0 text-muted-foreground">{t("worldGraphNodeGoal")}</dt>
                        <dd className="min-w-0 text-foreground/85">{sourceDetail.objective}</dd>
                      </div>
                    ) : null}
                    {sourceDetail.pressure ? (
                      <div className="flex gap-2 text-[12.5px] leading-[1.65]">
                        <dt className="shrink-0 text-muted-foreground">{t("worldGraphNodePressure")}</dt>
                        <dd className="min-w-0 text-foreground/85">{sourceDetail.pressure}</dd>
                      </div>
                    ) : null}
                    {sourceDetail.summary ? (
                      <p className="text-[12.5px] leading-[1.7] text-foreground/85">{sourceDetail.summary}</p>
                    ) : null}
                  </dl>
                ) : placeDetail ? (
                  <dl className="mt-2 space-y-1.5">
                    {placeDetail.terrain ? (
                      <div className="flex gap-2 text-[12.5px] leading-[1.65]">
                        <dt className="shrink-0 text-muted-foreground">{t("worldGraphNodeTerrain")}</dt>
                        <dd className="min-w-0 text-foreground/85">{placeDetail.terrain}</dd>
                      </div>
                    ) : null}
                    {placeDetail.risk ? (
                      <div className="flex gap-2 text-[12.5px] leading-[1.65]">
                        <dt className="shrink-0 text-muted-foreground">{t("worldGraphNodeRisk")}</dt>
                        <dd className="min-w-0 text-foreground/85">{placeDetail.risk}</dd>
                      </div>
                    ) : null}
                    {placeDetail.summary ? (
                      <p className="text-[12.5px] leading-[1.7] text-foreground/85">{placeDetail.summary}</p>
                    ) : null}
                  </dl>
                ) : null}

                <div className="mt-3">
                  <h4 className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground">
                    {t("worldGraphNodeRelations")}
                  </h4>
                  {relatedEdges.length > 0 ? (
                    <ul className="mt-1.5 space-y-1.5">
                      {relatedEdges.map((edge, index) => {
                        const outgoing = edge.source === selectedNode.id;
                        const other = nodeById.get(outgoing ? edge.target : edge.source);
                        return (
                          <li
                            key={`${edge.source}-${edge.target}-${index}`}
                            className="rounded-lg bg-background/70 px-3 py-2 text-[12.5px] leading-[1.6] text-foreground/85"
                          >
                            <span className="text-muted-foreground">
                              {outgoing ? t("worldGraphRelationOut") : t("worldGraphRelationIn")}
                            </span>
                            <span className="font-medium">{other?.label ?? "?"}</span>
                            <span className="text-muted-foreground"> · {edge.relation}</span>
                            {edge.tension ? (
                              <span className="block text-[11.5px] text-muted-foreground">{edge.tension}</span>
                            ) : null}
                            {edge.distanceHint ? (
                              <span className="block text-[11.5px] text-muted-foreground">{edge.distanceHint}</span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-[12px] text-muted-foreground">{t("worldGraphNoRelations")}</p>
                  )}
                </div>
              </section>
            ) : (
              <p className="px-1 text-[12px] text-muted-foreground">{t("worldGraphSelectHint")}</p>
            )}
          </>
        )
      ) : null}

      {mode === "power" ? (
        powerTree.length > 0 ? (
          <MobileBlock label={t("worldGraphPower")} description={t("worldGraphPowerHint")}>
            <ol className="space-y-2">
              {powerTree.map((item, index) => (
                <li key={`${item.level}-${index}`} className="rounded-xl bg-background/70 px-3.5 py-2.5">
                  <p className="text-[12.5px] font-semibold text-primary">{item.level}</p>
                  <p className="mt-0.5 text-[12.5px] leading-[1.7] text-foreground/85">{item.description}</p>
                </li>
              ))}
            </ol>
          </MobileBlock>
        ) : (
          <MobileEmpty icon={<Network aria-hidden />} title={t("worldGraphPowerEmpty")} />
        )
      ) : null}

      {mode === "timeline" ? (
        timeline.length > 0 ? (
          <MobileBlock label={t("worldGraphTimeline")} description={t("worldGraphTimelineHint")}>
            <ol className="relative space-y-3 pl-4">
              <span aria-hidden className="absolute bottom-1 left-[3px] top-1 w-px bg-border" />
              {timeline.map((item, index) => (
                <li key={`${item.year}-${index}`} className="relative">
                  <span aria-hidden className="absolute -left-4 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                  <p className="text-[11.5px] tabular-nums text-muted-foreground">{item.year}</p>
                  <p className="mt-0.5 text-[12.5px] leading-[1.7] text-foreground/85">{item.event}</p>
                </li>
              ))}
            </ol>
          </MobileBlock>
        ) : (
          <MobileEmpty icon={<Network aria-hidden />} title={t("worldGraphTimelineEmpty")} />
        )
      ) : null}
    </div>
  );
}
