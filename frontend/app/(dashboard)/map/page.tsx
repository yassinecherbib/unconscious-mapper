"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import Icon from "@/app/components/Icon";
import { Badge, Button, EmptyState, IconButton, Loader, Notice, PageHeader } from "@/app/components/ui";
import { api, type GraphData, type GraphEdge, type GraphNode } from "@/lib/api";

interface SimNode extends GraphNode, d3.SimulationNodeDatum {
  orbitX?: number;
  orbitY?: number;
}

interface SimEdge extends d3.SimulationLinkDatum<SimNode> {
  value: number;
  type: "cooccurrence" | "attribution";
  decayed_value?: number;
  recency_weight?: number;
  confidence?: number;
}

interface TooltipState {
  x: number;
  y: number;
  visible: boolean;
  node: SimNode | null;
  containerWidth: number;
}

const ARCHETYPE_COLORS: Record<string, string> = {
  Self: "#B49A62",
  Shadow: "#716D66",
  Anima: "#5F817A",
  Animus: "#6D8086",
  Hero: "#A86D58",
  Trickster: "#7E8664",
  Persona: "#89757E",
  Child: "#B5A677",
  "Great Mother": "#6D8975",
  "Terrible Mother": "#8A625E",
  "Wise Old Man": "#879198",
  "Threshold Guardian": "#8C7B5A",
  Death: "#767671",
  Rebirth: "#A57A57",
};

const FALLBACK_COLOR = "#918C82";

function archetypeColor(name?: string | null) {
  return name ? ARCHETYPE_COLORS[name] ?? FALLBACK_COLOR : FALLBACK_COLOR;
}

function nodeId(value: string | SimNode | undefined) {
  return typeof value === "string" ? value : value?.id ?? "";
}

function nodeLabel(node: GraphNode) {
  return node.label ?? node.id.replace(/^archetype:/, "");
}

function MapLegend({ archetypes }: { archetypes: string[] }) {
  return (
    <div className="map-legend" aria-label="Archetype color legend">
      <span className="mono">Archetype field</span>
      <div>{archetypes.slice(0, 7).map((name) => <span key={name}><i style={{ "--node-color": archetypeColor(name) } as React.CSSProperties} />{name}</span>)}</div>
    </div>
  );
}

export default function MapPage() {
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<d3.Simulation<SimNode, SimEdge> | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showUnattributed, setShowUnattributed] = useState(true);
  const [requestVersion, setRequestVersion] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tooltip, setTooltip] = useState<TooltipState>({ x: 0, y: 0, visible: false, node: null, containerWidth: 320 });

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let active = true;
    api.graph.get()
      .then((data) => { if (active) setGraph(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Failed to load graph"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestVersion]);

  const buildGraph = useCallback(() => {
    if (!svgRef.current || !wrapRef.current || !graph?.nodes.length) return;
    const width = Math.max(wrapRef.current.clientWidth, 320);
    const height = Math.max(wrapRef.current.clientHeight, 420);
    const centerX = width / 2;
    const centerY = height / 2;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    simRef.current?.stop();
    svg.attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
    svg.append("title").text("Living psyche map");
    svg.append("desc").text("An interactive symbolic topology. Use Tab to reach nodes and Enter or Space to select one.");

    const root = svg.append("g").attr("class", "mandala-root");
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.35, 3.5])
      .on("zoom", ({ transform }) => root.attr("transform", transform.toString()));
    zoomRef.current = zoom;
    svg.call(zoom).on("dblclick.zoom", null);

    const hiddenNodeIds = new Set(graph.nodes
      .filter((node) => (node.type ?? "symbol") === "symbol" && !node.dominant_archetype)
      .map((node) => node.id));
    const visibleNodes = showUnattributed ? graph.nodes : graph.nodes.filter((node) => !hiddenNodeIds.has(node.id));
    const nodes = visibleNodes.map((node, index) => ({
      ...node,
      type: node.type ?? "symbol",
      label: nodeLabel(node),
      x: centerX + Math.cos(index * 2.399) * Math.min(width, height) * 0.18,
      y: centerY + Math.sin(index * 2.399) * Math.min(width, height) * 0.18,
    })) as SimNode[];
    const archetypeNodes = nodes.filter((node) => node.type === "archetype");
    const symbolNodes = nodes.filter((node) => node.type !== "archetype");
    const orbitRadiusX = Math.max(145, Math.min(width * 0.39, width / 2 - 70));
    const orbitRadiusY = Math.max(120, Math.min(height * 0.34, height / 2 - 64));

    archetypeNodes.forEach((node, index) => {
      const angle = -Math.PI / 2 + (index / Math.max(archetypeNodes.length, 1)) * Math.PI * 2;
      node.orbitX = centerX + Math.cos(angle) * orbitRadiusX;
      node.orbitY = centerY + Math.sin(angle) * orbitRadiusY;
      node.fx = node.orbitX;
      node.fy = node.orbitY;
    });

    const nodeMap = new Map(nodes.map((node) => [node.id, node]));
    const edges: SimEdge[] = graph.edges
      .filter((edge: GraphEdge) => nodeMap.has(edge.source) && nodeMap.has(edge.target))
      .map((edge: GraphEdge) => ({ ...edge, type: edge.type ?? "cooccurrence", source: nodeMap.get(edge.source)!, target: nodeMap.get(edge.target)! }));
    const coEdges = edges.filter((edge) => edge.type === "cooccurrence");
    const attributionEdges = edges.filter((edge) => edge.type === "attribution");
    const maxSymbolValue = Math.max(...symbolNodes.map((node) => node.value), 1);
    const maxArchetypeValue = Math.max(...archetypeNodes.map((node) => node.value), 1);
    const maxRecentValue = Math.max(...coEdges.map((edge) => edge.decayed_value ?? edge.value), 1);
    const symbolRadius = d3.scaleSqrt().domain([0, maxSymbolValue]).range([8, 27]);
    const archetypeRadius = d3.scaleSqrt().domain([0, maxArchetypeValue]).range([20, 39]);
    const symbolNodeRadius = (node: SimNode) => node.dominant_archetype ? symbolRadius(node.value) : symbolRadius(node.value) * 0.72;

    const guides = root.append("g").attr("class", "mandala-guides");
    guides.append("ellipse").attr("cx", centerX).attr("cy", centerY).attr("rx", orbitRadiusX).attr("ry", orbitRadiusY);
    guides.append("ellipse").attr("cx", centerX).attr("cy", centerY).attr("rx", orbitRadiusX * 0.62).attr("ry", orbitRadiusY * 0.62);
    guides.append("circle").attr("cx", centerX).attr("cy", centerY).attr("r", Math.min(width, height) * 0.13);
    guides.append("line").attr("x1", centerX).attr("x2", centerX).attr("y1", centerY - orbitRadiusY).attr("y2", centerY + orbitRadiusY);
    guides.append("line").attr("x1", centerX - orbitRadiusX).attr("x2", centerX + orbitRadiusX).attr("y1", centerY).attr("y2", centerY);

    const simulation = d3.forceSimulation<SimNode>(nodes)
      .force("link", d3.forceLink<SimNode, SimEdge>(edges)
        .id((node) => node.id)
        .distance((edge) => edge.type === "attribution" ? 105 - (edge.confidence ?? 0.5) * 27 : 88 + (1 - (edge.decayed_value ?? edge.value) / maxRecentValue) * 92)
        .strength((edge) => edge.type === "attribution" ? 0.08 + (edge.confidence ?? 0.5) * 0.2 : 0.18))
      .force("charge", d3.forceManyBody<SimNode>().strength((node) => node.type === "archetype" ? -510 : -245))
      .force("center", d3.forceCenter(centerX, centerY))
      .force("x", d3.forceX<SimNode>((node) => {
        if (node.type === "archetype") return node.orbitX ?? centerX;
        const hub = node.dominant_archetype ? nodeMap.get(`archetype:${node.dominant_archetype}`) : null;
        return hub?.orbitX ?? centerX;
      }).strength((node) => node.type === "archetype" ? 0.65 : node.dominant_archetype ? 0.05 : 0.02))
      .force("y", d3.forceY<SimNode>((node) => {
        if (node.type === "archetype") return node.orbitY ?? centerY;
        const hub = node.dominant_archetype ? nodeMap.get(`archetype:${node.dominant_archetype}`) : null;
        return hub?.orbitY ?? centerY;
      }).strength((node) => node.type === "archetype" ? 0.65 : node.dominant_archetype ? 0.055 : 0.025))
      .force("collision", d3.forceCollide<SimNode>().radius((node) => node.type === "archetype" ? archetypeRadius(node.value) + 20 : symbolNodeRadius(node) + 11));
    simRef.current = simulation as d3.Simulation<SimNode, SimEdge>;

    const coLink = root.append("g").attr("class", "co-links").selectAll<SVGLineElement, SimEdge>("line").data(coEdges).join("line")
      .attr("class", "graph-link co-link")
      .attr("stroke", "#918C82")
      .attr("stroke-linecap", "round")
      .attr("stroke-opacity", (edge) => 0.14 + Math.min(0.5, (edge.recency_weight ?? 1) * 0.5))
      .attr("stroke-width", (edge) => 0.7 + ((edge.decayed_value ?? edge.value) / maxRecentValue) * 3.6);

    const attrLink = root.append("g").attr("class", "attribution-links").selectAll<SVGLineElement, SimEdge>("line").data(attributionEdges).join("line")
      .attr("class", "graph-link attr-link")
      .attr("stroke", (edge) => archetypeColor((edge.target as SimNode).label))
      .attr("stroke-opacity", (edge) => 0.25 + (edge.confidence ?? 0.5) * 0.34)
      .attr("stroke-width", (edge) => 0.8 + (edge.confidence ?? 0.5) * 1.6)
      .attr("stroke-dasharray", "2 6");

    const node = root.append("g").attr("class", "nodes").selectAll<SVGGElement, SimNode>("g").data(nodes).join("g")
      .attr("class", "graph-node")
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("aria-label", (item) => `${item.type === "archetype" ? "Archetype" : "Symbol"}: ${item.label}. Press Enter or Space to select.`)
      .on("mouseover", function (event: MouseEvent, item) {
        const rect = svgRef.current!.getBoundingClientRect();
        if (!reducedMotion) d3.select(this).select<SVGCircleElement>("circle.core").transition().duration(140).attr("r", item.type === "archetype" ? archetypeRadius(item.value) * 1.08 : symbolNodeRadius(item) * 1.14);
        setTooltip({ x: event.clientX - rect.left, y: event.clientY - rect.top, visible: true, node: item, containerWidth: rect.width });
      })
      .on("mousemove", (event: MouseEvent) => {
        const rect = svgRef.current!.getBoundingClientRect();
        setTooltip((current) => ({ ...current, x: event.clientX - rect.left, y: event.clientY - rect.top, containerWidth: rect.width }));
      })
      .on("mouseout", function (_event, item) {
        if (!reducedMotion) d3.select(this).select<SVGCircleElement>("circle.core").transition().duration(140).attr("r", item.type === "archetype" ? archetypeRadius(item.value) : symbolNodeRadius(item));
        setTooltip((current) => ({ ...current, visible: false, node: null }));
      })
      .on("click", (_event, item) => setSelected((current) => current === item.id ? null : item.id))
      .on("keydown", (event: KeyboardEvent, item) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setSelected((current) => current === item.id ? null : item.id);
        } else if (event.key === "Escape") {
          event.preventDefault();
          setSelected(null);
        }
      });

    if (!reducedMotion) {
      node.call(d3.drag<SVGGElement, SimNode>()
        .on("start", (event, item) => { if (!event.active) simulation.alphaTarget(0.24).restart(); item.fx = item.x; item.fy = item.y; })
        .on("drag", (event, item) => { item.fx = event.x; item.fy = event.y; })
        .on("end", (event, item) => { if (!event.active) simulation.alphaTarget(0); if (item.type !== "archetype") { item.fx = null; item.fy = null; } }));
    }

    node.append("circle").attr("class", "selection-halo")
      .attr("r", (item) => (item.type === "archetype" ? archetypeRadius(item.value) : symbolNodeRadius(item)) + 8)
      .attr("fill", "none").attr("stroke", "#B49A62").attr("stroke-width", 2).attr("stroke-opacity", 0);

    node.filter((item) => Boolean(item.is_bridge)).append("circle").attr("class", "bridge-halo")
      .attr("r", (item) => symbolNodeRadius(item) + 5).attr("fill", "none").attr("stroke", "#E7E0D2").attr("stroke-width", 1)
      .attr("stroke-opacity", 0.72).attr("stroke-dasharray", "3 4");

    node.append("circle").attr("class", "core")
      .attr("r", (item) => item.type === "archetype" ? archetypeRadius(item.value) : symbolNodeRadius(item))
      .attr("fill", (item) => item.type === "archetype" ? archetypeColor(item.label) : "#121512")
      .attr("fill-opacity", (item) => item.type === "archetype" ? 0.25 : 1)
      .attr("stroke", (item) => item.type === "archetype" ? archetypeColor(item.label) : archetypeColor(item.dominant_archetype))
      .attr("stroke-width", (item) => item.type === "archetype" ? 2 : item.is_bridge ? 2.5 : 1.3)
      .attr("stroke-opacity", 0.95);

    node.append("text").text((item) => {
      const label = item.label ?? item.id;
      return label.length > 15 ? `${label.slice(0, 13)}…` : label;
    }).attr("text-anchor", "middle").attr("dy", "0.34em")
      .attr("font-size", (item) => item.type === "archetype" ? 10 : Math.min(10, Math.max(7, symbolNodeRadius(item) * 0.48)))
      .attr("fill", "#E7E0D2").attr("fill-opacity", 0.94).attr("pointer-events", "none")
      .attr("font-family", "var(--font-manrope), sans-serif").attr("font-weight", (item) => item.type === "archetype" ? 700 : 600);

    function renderPositions() {
      coLink.attr("x1", (edge) => (edge.source as SimNode).x!).attr("y1", (edge) => (edge.source as SimNode).y!).attr("x2", (edge) => (edge.target as SimNode).x!).attr("y2", (edge) => (edge.target as SimNode).y!);
      attrLink.attr("x1", (edge) => (edge.source as SimNode).x!).attr("y1", (edge) => (edge.source as SimNode).y!).attr("x2", (edge) => (edge.target as SimNode).x!).attr("y2", (edge) => (edge.target as SimNode).y!);
      node.attr("transform", (item) => `translate(${item.x},${item.y})`);
    }

    if (reducedMotion) {
      simulation.stop();
      for (let tick = 0; tick < 260; tick += 1) simulation.tick();
      renderPositions();
    } else {
      simulation.on("tick", renderPositions);
    }
  }, [graph, reducedMotion, showUnattributed]);

  useEffect(() => {
    buildGraph();
    const container = wrapRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => buildGraph());
    observer.observe(container);
    return () => { observer.disconnect(); simRef.current?.stop(); };
  }, [buildGraph]);

  useEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    if (!selected) {
      svg.selectAll<SVGGElement, SimNode>(".graph-node").attr("opacity", 1);
      svg.selectAll<SVGLineElement, SimEdge>(".graph-link").attr("opacity", 1);
      svg.selectAll<SVGCircleElement, SimNode>(".selection-halo").attr("stroke-opacity", 0);
      return;
    }
    const connected = new Set<string>([selected]);
    svg.selectAll<SVGLineElement, SimEdge>(".graph-link").each((edge) => {
      const source = nodeId(edge.source as string | SimNode);
      const target = nodeId(edge.target as string | SimNode);
      if (source === selected || target === selected) { connected.add(source); connected.add(target); }
    });
    svg.selectAll<SVGGElement, SimNode>(".graph-node").attr("opacity", (item) => connected.has(item.id) ? 1 : 0.16);
    svg.selectAll<SVGCircleElement, SimNode>(".selection-halo").attr("stroke-opacity", (item) => item.id === selected ? 1 : 0);
    svg.selectAll<SVGLineElement, SimEdge>(".graph-link").attr("opacity", (edge) => {
      const source = nodeId(edge.source as string | SimNode);
      const target = nodeId(edge.target as string | SimNode);
      return source === selected || target === selected ? 1 : 0.06;
    });
  }, [selected]);

  const totalUnattributed = graph?.nodes.filter((node) => (node.type ?? "symbol") === "symbol" && !node.dominant_archetype).length ?? 0;
  const symbolCount = graph?.nodes.filter((node) => (node.type ?? "symbol") === "symbol" && (showUnattributed || Boolean(node.dominant_archetype))).length ?? 0;
  const archetypes = graph?.nodes.filter((node) => node.type === "archetype").map((node) => nodeLabel(node)) ?? [];
  const coEdgeCount = graph?.edges.filter((edge) => (edge.type ?? "cooccurrence") === "cooccurrence").length ?? 0;
  const hasData = symbolCount > 0;
  const selectedNode = graph?.nodes.find((node) => node.id === selected) ?? null;
  const connectedNodes = useMemo(() => {
    if (!graph || !selected) return [];
    const ids = new Set<string>();
    graph.edges.forEach((edge) => {
      if (edge.source === selected) ids.add(edge.target);
      if (edge.target === selected) ids.add(edge.source);
    });
    return graph.nodes.filter((node) => ids.has(node.id));
  }, [graph, selected]);

  function toggleUnattributed() {
    const next = !showUnattributed;
    if (!next && selectedNode && (selectedNode.type ?? "symbol") === "symbol" && !selectedNode.dominant_archetype) setSelected(null);
    setShowUnattributed(next);
  }

  function zoomBy(factor: number) {
    if (!svgRef.current || !zoomRef.current) return;
    d3.select(svgRef.current).call(zoomRef.current.scaleBy, factor);
  }

  function resetView() {
    if (!svgRef.current || !zoomRef.current) return;
    d3.select(svgRef.current).call(zoomRef.current.transform, d3.zoomIdentity);
  }

  function retryLoad() {
    setLoading(true);
    setError(null);
    setRequestVersion((value) => value + 1);
  }

  return (
    <div className="map-page">
      <PageHeader
        eyebrow="Living psyche map"
        title="Symbol topology"
        description={hasData ? `${symbolCount} symbols · ${archetypes.length} archetypes · ${coEdgeCount} co-occurrences` : "Your symbol co-occurrence network will gather here."}
        actions={totalUnattributed > 0 ? <Button type="button" size="sm" emphasis="outline" aria-pressed={showUnattributed} onClick={toggleUnattributed}>{showUnattributed ? "Hide" : "Show"} unattributed ({totalUnattributed})</Button> : undefined}
      />

      <div className="map-workspace">
        <section className="map-canvas" aria-label="Interactive symbol topology">
          <div className="map-canvas__surface" ref={wrapRef}>
            {loading ? <Loader label="Arranging the symbolic field…" /> : null}
            {!loading && error ? <div className="map-canvas__state"><Notice tone="danger" title="Map unavailable" action={<Button type="button" size="sm" onClick={retryLoad}>Try again</Button>}><p>{error}</p></Notice></div> : null}
            {!loading && !error && !hasData ? <EmptyState icon="network" title="The topology has not emerged"><p>Record a few journal entries to begin revealing recurring symbols and relationships.</p></EmptyState> : null}
            {!loading && !error && hasData ? <svg ref={svgRef} className="map-svg" role="region" aria-label="Living psyche map. Tab to focus individual nodes." /> : null}

            {hasData ? (
              <div className="map-zoom" aria-label="Map view controls">
                <IconButton label="Zoom in" icon="plus" onClick={() => zoomBy(1.28)} />
                <IconButton label="Zoom out" icon="minus" onClick={() => zoomBy(0.78)} />
                <IconButton label="Reset map view" icon="reset" onClick={resetView} />
              </div>
            ) : null}

            {tooltip.visible && tooltip.node ? (
              <div className="map-tooltip" style={{ "--tooltip-x": `${Math.min(tooltip.x + 14, Math.max(12, tooltip.containerWidth - 250))}px`, "--tooltip-y": `${Math.max(12, tooltip.y - 42)}px` } as React.CSSProperties}>
                <strong>{tooltip.node.label ?? tooltip.node.id}</strong>
                <span className="mono">{tooltip.node.type === "archetype" ? `archetype hub · strength ${Number(tooltip.node.value).toFixed(2)}` : `symbol weight · ${Number(tooltip.node.value).toFixed(2)}`}</span>
              </div>
            ) : null}

            {hasData ? <MapLegend archetypes={archetypes} /> : null}
          </div>
        </section>

        <aside className="map-inspector" aria-live="polite" aria-labelledby="inspector-title">
          <header className="map-inspector__header"><p className="eyebrow">Selection inspector</p><h2 id="inspector-title">{selectedNode ? nodeLabel(selectedNode) : "No node selected"}</h2></header>
          {selectedNode ? (
            <div className="map-inspector__body">
              <div className="map-inspector__badges">
                <Badge tone={selectedNode.type === "archetype" ? "brass" : "verdigris"}>{selectedNode.type ?? "symbol"}</Badge>
                {selectedNode.is_bridge ? <Badge tone="neutral">bridge node</Badge> : null}
              </div>
              <dl className="map-inspector__metrics">
                <div><dt>Weight</dt><dd>{Number(selectedNode.value).toFixed(2)}</dd></div>
                {selectedNode.dominant_archetype ? <div><dt>Dominant archetype</dt><dd>{selectedNode.dominant_archetype}</dd></div> : selectedNode.type !== "archetype" ? <div><dt>Attribution</dt><dd>Unattributed</dd></div> : null}
                {selectedNode.dominant_confidence !== undefined ? <div><dt>Confidence</dt><dd>{Math.round(selectedNode.dominant_confidence * 100)}%</dd></div> : null}
                {selectedNode.is_bridge ? <div><dt>Bridge score</dt><dd>{Number(selectedNode.bridge_score ?? 0).toFixed(2)}</dd></div> : null}
              </dl>
              <section className="map-inspector__connections">
                <h3>Connected nodes <span className="mono">{connectedNodes.length}</span></h3>
                {connectedNodes.length ? <div>{connectedNodes.map((node) => <button type="button" key={node.id} onClick={() => setSelected(node.id)}><span>{nodeLabel(node)}</span><Icon name="arrow-right" size={15} /></button>)}</div> : <p>No connected nodes in the current graph.</p>}
              </section>
              <Button type="button" size="sm" emphasis="quiet" icon="close" onClick={() => setSelected(null)}>Clear selection</Button>
            </div>
          ) : (
            <div className="map-inspector__empty">
              <Icon name="network" size={28} />
              <p>Select a symbol or archetype to inspect its weight, attribution, bridge status, and connected nodes.</p>
              <span className="mono">Keyboard: Tab → Enter / Space</span>
            </div>
          )}
          {graph?.meta ? <footer className="map-inspector__meta mono"><span>half-life {graph.meta.half_life_days ?? "—"}d</span><span>legacy multiplier {graph.meta.legacy_inference_multiplier ?? "—"}</span></footer> : null}
        </aside>
      </div>
    </div>
  );
}
