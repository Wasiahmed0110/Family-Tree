import { Person } from './types';

/**
 * How someone relates to the "focus" person (the member currently selected).
 * Used to colour the tree's connection lines.
 */
export type RelationCategory =
  | 'self'
  | 'immediate' // parents, siblings, spouse, children
  | 'extended' // grandparents, grandchildren, uncles/aunts, nieces/nephews
  | 'cousin' // 1st cousins
  | 'distant' // 2nd cousins and beyond, cousins once removed, great-grandparents...
  | 'inlaw' // related only through marriage
  | 'unrelated';

export interface RelationInfo {
  category: RelationCategory;
  /** True for the focus person and anyone related to them by blood. */
  blood: boolean;
}

interface RelationStyle {
  label: string;
  description: string;
  /** CSS colour (variables are defined in globals.css for light and dark). */
  color: string;
  dash?: string;
  /** Higher = further from the focus person. */
  rank: number;
}

export const RELATION_STYLES: Record<RelationCategory, RelationStyle> = {
  self: { label: 'Selected person', description: '', color: 'hsl(var(--primary))', rank: 0 },
  immediate: {
    label: 'Immediate family',
    description: 'Parents, siblings, spouse, children',
    color: 'hsl(var(--rel-immediate))',
    rank: 1,
  },
  extended: {
    label: 'Close relatives',
    description: 'Grandparents, grandchildren, uncles, aunts, nieces, nephews',
    color: 'hsl(var(--rel-extended))',
    rank: 2,
  },
  cousin: {
    label: '1st cousins',
    description: 'Children of uncles and aunts',
    color: 'hsl(var(--rel-cousin))',
    rank: 3,
  },
  distant: {
    label: 'Distant relatives',
    description: '2nd cousins and beyond, great-grandparents',
    color: 'hsl(var(--rel-distant))',
    rank: 4,
  },
  inlaw: {
    label: 'In-laws',
    description: 'Related through marriage',
    color: 'hsl(var(--rel-inlaw))',
    dash: '7 5',
    rank: 5,
  },
  unrelated: {
    label: 'Not connected',
    description: 'No link to the selected person',
    color: 'hsl(var(--rel-unrelated))',
    rank: 6,
  },
};

/** Order shown in the legend. */
export const LEGEND_ORDER: RelationCategory[] = ['immediate', 'extended', 'cousin', 'distant', 'inlaw', 'unrelated'];

/**
 * Distance (in generations) from `id` up to each of its ancestors; `id` itself is 0.
 * Two people linked as siblings who have no recorded shared parent get a "virtual" shared
 * parent (`~sib:a|b`), so a sibling link alone is enough to work out uncles, cousins and so on.
 */
export function ancestorDistances(people: Record<string, Person>, id: string): Map<string, number> {
  const dist = new Map<string, number>([[id, 0]]);
  const queue = [id];
  while (queue.length) {
    const cur = queue.shift()!;
    const d = dist.get(cur)!;
    for (const pid of people[cur]?.parents ?? []) {
      if (!people[pid] || dist.has(pid)) continue;
      dist.set(pid, d + 1);
      queue.push(pid);
    }
    for (const sid of people[cur]?.siblings ?? []) {
      if (!people[sid]) continue;
      const virtual = `~sib:${[cur, sid].sort().join('|')}`;
      if (!dist.has(virtual)) dist.set(virtual, d + 1);
    }
  }
  return dist;
}

/**
 * Closest shared ancestor: `ups` generations from the focus person up to it,
 * `downs` generations from it down to the other person.
 */
export function bloodDistance(
  focusAnc: Map<string, number>,
  otherAnc: Map<string, number>
): { ups: number; downs: number } | null {
  let best: { ups: number; downs: number } | null = null;
  focusAnc.forEach((ups, ancestor) => {
    const downs = otherAnc.get(ancestor);
    if (downs === undefined) return;
    if (!best || ups + downs < best.ups + best.downs) best = { ups, downs };
  });
  return best;
}

function categoryFromDistance(ups: number, downs: number): RelationCategory {
  if (ups === 0 && downs === 0) return 'self';
  if (ups + downs === 1) return 'immediate'; // parent or child
  if (ups === 1 && downs === 1) return 'immediate'; // sibling
  if ((ups === 2 && downs === 0) || (ups === 0 && downs === 2)) return 'extended'; // grandparent / grandchild
  if ((ups === 2 && downs === 1) || (ups === 1 && downs === 2)) return 'extended'; // uncle, aunt / niece, nephew
  if (ups === 2 && downs === 2) return 'cousin';
  return 'distant';
}

/** Classify every person in the tree relative to `focusId`. */
export function classifyAll(people: Record<string, Person>, focusId: string): Record<string, RelationInfo> {
  const out: Record<string, RelationInfo> = {};
  const focus = people[focusId];
  if (!focus) return out;

  const focusAnc = ancestorDistances(people, focusId);

  // Everyone reachable through any kind of link (used to tell "in-law" from "not connected")
  const reachable = new Set<string>([focusId]);
  const queue = [focusId];
  while (queue.length) {
    const p = people[queue.shift()!];
    if (!p) continue;
    for (const nid of [...p.parents, ...p.children, ...p.spouses, ...p.siblings]) {
      if (people[nid] && !reachable.has(nid)) {
        reachable.add(nid);
        queue.push(nid);
      }
    }
  }

  for (const id of Object.keys(people)) {
    if (id === focusId) {
      out[id] = { category: 'self', blood: true };
    } else if (focus.siblings.includes(id)) {
      out[id] = { category: 'immediate', blood: true };
    } else {
      const d = bloodDistance(focusAnc, ancestorDistances(people, id));
      if (d) out[id] = { category: categoryFromDistance(d.ups, d.downs), blood: true };
      else if (focus.spouses.includes(id)) out[id] = { category: 'immediate', blood: false };
      else if (reachable.has(id)) out[id] = { category: 'inlaw', blood: false };
      else out[id] = { category: 'unrelated', blood: false };
    }
  }
  return out;
}

/**
 * Colour category for the line joining two people.
 *  - Spouse line: the further-away of the two.
 *  - Parent-child line: if only one end is a blood relative, that end decides
 *    (so an in-law parent's line to a blood-related child takes the child's colour);
 *    otherwise the further-away of the two.
 */
export function edgeCategory(
  info: Record<string, RelationInfo>,
  aId: string,
  bId: string,
  type: 'parent-child' | 'spouse'
): RelationCategory {
  const a = info[aId];
  const b = info[bId];
  if (!a || !b) return 'unrelated';

  if (type === 'parent-child' && a.blood !== b.blood) {
    const blood = a.blood ? a : b;
    if (blood.category !== 'self') return blood.category;
    return (a.blood ? b : a).category;
  }
  return RELATION_STYLES[a.category].rank >= RELATION_STYLES[b.category].rank ? a.category : b.category;
}
