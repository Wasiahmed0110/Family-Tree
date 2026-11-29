'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { select } from 'd3-selection';
import 'd3-transition';
import { zoom, zoomIdentity, ZoomBehavior, ZoomTransform } from 'd3-zoom';
import { Person } from '@/lib/types';
import { computeLayout, LAYOUT_CONSTANTS } from '@/lib/treeUtils';
import { MemberCard } from './MemberCard';
import { TreeControls } from './TreeControls';
import { RelationLegend } from './RelationLegend';
import { relationLabelFor } from '@/lib/relationEngine';
import { classifyAll, edgeCategory, RELATION_STYLES, RelationCategory } from '@/lib/relations';
import { Users } from 'lucide-react';

interface FamilyTreeProps {
  people: Record<string, Person>;
  selectedId: string | null;
  /** When non-null, only these ids are "matches"; others are dimmed. */
  highlightedIds: Set<string> | null;
  onSelectPerson: (id: string) => void;
  onAddFirstPerson: () => void;
  /** Person whose relatives the line colours are based on (the selected member). */
  focusId: string | null;
  onClearFocus: () => void;
  creatorId?: string;
  adminPersonIds?: Set<string>;
}

const { NODE_WIDTH } = LAYOUT_CONSTANTS;
const NODE_HEIGHT = 64;

export function FamilyTree({
  people,
  selectedId,
  highlightedIds,
  onSelectPerson,
  onAddFirstPerson,
  focusId,
  onClearFocus,
  creatorId,
  adminPersonIds,
}: FamilyTreeProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const hasFitted = useRef(false);

  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [size, setSize] = useState({ width: 0, height: 0 });

  // Descendants of collapsed nodes are hidden
  const hiddenIds = useMemo(() => {
    const hidden = new Set<string>();
    const queue: string[] = [];
    collapsed.forEach((id) => {
      if (people[id]) queue.push(...people[id].children);
    });
    while (queue.length) {
      const id = queue.shift()!;
      if (hidden.has(id) || !people[id]) continue;
      hidden.add(id);
      queue.push(...people[id].children);
    }
    // A person who is also a descendant through someone not collapsed stays visible
    hidden.forEach((id) => {
      const parentsVisible = people[id].parents.some((pid) => people[pid] && !hidden.has(pid));
      if (parentsVisible) hidden.delete(id);
    });
    return hidden;
  }, [collapsed, people]);

  const visiblePeople = useMemo(() => {
    if (hiddenIds.size === 0) return people;
    const out: Record<string, Person> = {};
    for (const id of Object.keys(people)) if (!hiddenIds.has(id)) out[id] = people[id];
    return out;
  }, [people, hiddenIds]);

  const layout = useMemo(() => computeLayout(visiblePeople), [visiblePeople]);
  // Relation of everyone to the focus person (uses the full tree so collapsing branches doesn't change colours)
  const relInfo = useMemo(
    () => (focusId && people[focusId] ? classifyAll(people, focusId) : null),
    [people, focusId]
  );
  const relCounts = useMemo(() => {
    const counts: Partial<Record<RelationCategory, number>> = {};
    if (relInfo) for (const id of Object.keys(relInfo)) counts[relInfo[id].category] = (counts[relInfo[id].category] ?? 0) + 1;
    return counts;
  }, [relInfo]);

  const nodeById = useMemo(() => new Map(layout.nodes.map((n) => [n.id, n])), [layout]);

  // Track container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Zoom/pan behaviour (mouse wheel, drag, pinch and touch-drag all handled by d3-zoom)
  const hasData = Object.keys(people).length > 0;
  useEffect(() => {
    if (!svgRef.current) return;
    const svgSel = select(svgRef.current);
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 2.5])
      .on('zoom', (event) => setTransform(event.transform));
    svgSel.call(behavior);
    svgSel.on('dblclick.zoom', null);
    zoomRef.current = behavior;
    return () => {
      svgSel.on('.zoom', null);
    };
  }, [hasData]);

  const fitToView = useCallback(
    (animate = true) => {
      if (!svgRef.current || !zoomRef.current || layout.nodes.length === 0 || size.width === 0) return;
      const pad = 60;
      const contentW = layout.width || 1;
      const contentH = layout.height || 1;
      const k = Math.max(
        0.15,
        Math.min((size.width - pad) / contentW, (size.height - pad) / contentH, 1.1)
      );
      const t = zoomIdentity
        .translate((size.width - contentW * k) / 2, Math.max(24, (size.height - contentH * k) / 2))
        .scale(k);
      const sel = select(svgRef.current);
      if (animate) sel.transition().duration(400).call(zoomRef.current.transform, t);
      else sel.call(zoomRef.current.transform, t);
    },
    [layout, size]
  );

  // Fit once when first rendered with data
  useEffect(() => {
    if (!hasFitted.current && layout.nodes.length > 0 && size.width > 0 && zoomRef.current) {
      hasFitted.current = true;
      fitToView(false);
    }
  }, [layout, size, fitToView, hasData]);

  const zoomBy = (factor: number) => {
    if (!svgRef.current || !zoomRef.current) return;
    select(svgRef.current).transition().duration(200).call(zoomRef.current.scaleBy, factor);
  };

  const panBy = (dx: number, dy: number) => {
    if (!svgRef.current || !zoomRef.current) return;
    select(svgRef.current).transition().duration(200).call(zoomRef.current.translateBy, dx / transform.k, dy / transform.k);
  };

  const centerOnSelected = () => {
    if (!svgRef.current || !zoomRef.current) return;
    const node = selectedId ? nodeById.get(selectedId) : undefined;
    if (!node) {
      fitToView(true);
      return;
    }
    const t = zoomIdentity
      .translate(
        size.width / 2 - (node.x + NODE_WIDTH / 2) * transform.k,
        size.height / 2 - (node.y + NODE_HEIGHT / 2) * transform.k
      )
      .scale(transform.k);
    select(svgRef.current).transition().duration(400).call(zoomRef.current.transform, t);
  };

  const toggleCollapse = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!hasData) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
          <Users className="h-8 w-8 text-muted-foreground" />
        </div>
        <div>
          <p className="text-lg font-semibold text-foreground">Your family tree is empty</p>
          <p className="mt-1 text-sm text-muted-foreground">Add your first family member to get started.</p>
        </div>
        <button
          onClick={onAddFirstPerson}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Add first member
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-muted/30">
      <svg ref={svgRef} className="tree-canvas h-full w-full touch-none" data-tree-svg>
        <g transform={`translate(${transform.x},${transform.y}) scale(${transform.k})`}>
          {/* Links first so cards sit on top */}
          {layout.links.map((link) => {
            const from = nodeById.get(link.fromId);
            const to = nodeById.get(link.toId);
            if (!from || !to) return null;

            if (link.type === 'spouse') {
              const y1 = from.y + NODE_HEIGHT / 2;
              const y2 = to.y + NODE_HEIGHT / 2;
              const left = from.x <= to.x ? from : to;
              const right = from.x <= to.x ? to : from;
              return (
                <line
                  key={link.id}
                  x1={left.x + NODE_WIDTH}
                  y1={left === from ? y1 : y2}
                  x2={right.x}
                  y2={right === to ? y2 : y1}
                  data-rel={relInfo ? edgeCategory(relInfo, link.fromId, link.toId, 'spouse') : 'none'}
                  stroke={
                    relInfo
                      ? RELATION_STYLES[edgeCategory(relInfo, link.fromId, link.toId, 'spouse')].color
                      : 'hsl(var(--primary))'
                  }
                  strokeWidth={relInfo ? 3 : 2.5}
                  strokeDasharray={relInfo ? RELATION_STYLES[edgeCategory(relInfo, link.fromId, link.toId, 'spouse')].dash : undefined}
                  style={{ transition: 'stroke 0.3s' }}
                />
              );
            }

            const sx = from.x + NODE_WIDTH / 2;
            const sy = from.y + NODE_HEIGHT;
            const ex = to.x + NODE_WIDTH / 2;
            const ey = to.y;
            const my = (sy + ey) / 2;
            return (
              <path
                key={link.id}
                d={`M ${sx} ${sy} C ${sx} ${my}, ${ex} ${my}, ${ex} ${ey}`}
                fill="none"
                data-rel={relInfo ? edgeCategory(relInfo, link.fromId, link.toId, 'parent-child') : 'none'}
                stroke={
                  relInfo
                    ? RELATION_STYLES[edgeCategory(relInfo, link.fromId, link.toId, 'parent-child')].color
                    : 'hsl(var(--muted-foreground) / 0.5)'
                }
                strokeWidth={relInfo ? 3 : 2}
                strokeDasharray={relInfo ? RELATION_STYLES[edgeCategory(relInfo, link.fromId, link.toId, 'parent-child')].dash : undefined}
                style={{ transition: 'stroke 0.3s' }}
              />
            );
          })}

          {layout.nodes.map((node) => {
            const person = people[node.id];
            if (!person) return null;
            const matches = highlightedIds ? highlightedIds.has(node.id) : false;
            return (
              <foreignObject
                key={node.id}
                x={node.x}
                y={node.y}
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                style={{ overflow: 'visible', transition: 'x 0.3s, y 0.3s' }}
              >
                <MemberCard
                  person={person}
                  width={NODE_WIDTH}
                  isSelected={selectedId === node.id}
                  isHighlighted={matches}
                  isDimmed={highlightedIds !== null && !matches}
                  hasChildren={person.children.length > 0}
                  isCollapsed={collapsed.has(node.id)}
                  role={node.id === creatorId ? 'creator' : adminPersonIds?.has(node.id) ? 'admin' : undefined}
                  relationLabel={focusId && node.id !== focusId && relInfo ? relationLabelFor(people, focusId, node.id) || undefined : undefined}
                  relationColor={focusId && relInfo?.[node.id] ? RELATION_STYLES[relInfo[node.id].category].color : undefined}
                  onSelect={() => onSelectPerson(node.id)}
                  onToggleCollapse={(e) => {
                    e.stopPropagation();
                    toggleCollapse(node.id);
                  }}
                />
              </foreignObject>
            );
          })}
        </g>
      </svg>
      <RelationLegend
        focusName={focusId && people[focusId] ? people[focusId].name : null}
        counts={relCounts}
        onClearFocus={onClearFocus}
      />
      <TreeControls
        onZoomIn={() => zoomBy(1.3)}
        onZoomOut={() => zoomBy(0.75)}
        onFit={() => fitToView(true)}
        onCenterSelected={centerOnSelected}
        onPan={panBy}
      />
    </div>
  );
}
