import { v4 as uuidv4 } from 'uuid';
import { FamilyTreeData, Person, PersonFormValues, PendingLink, EXTRA_FIELDS } from './types';

export function emptyTree(): FamilyTreeData {
  return { people: {}, updatedAt: new Date().toISOString() };
}

function touch(tree: FamilyTreeData): FamilyTreeData {
  return { ...tree, updatedAt: new Date().toISOString() };
}

// ---------- CRUD ----------


/** Trimmed optional profile fields from the form (empty -> undefined). */
function extras(values: PersonFormValues): Partial<Person> {
  const out: Record<string, string | undefined> = {};
  for (const k of EXTRA_FIELDS) out[k] = values[k]?.trim() || undefined;
  return out;
}

export function addPerson(
  tree: FamilyTreeData,
  values: PersonFormValues
): { tree: FamilyTreeData; id: string } {
  const id = uuidv4();
  const person: Person = {
    id,
    name: values.name.trim(),
    gender: values.gender,
    birthDate: values.birthDate || undefined,
    deathDate: values.deathDate || undefined,
    photo: values.photo || undefined,
    notes: values.notes || undefined,
    phone: values.phone?.trim() || undefined,
    email: values.email?.trim().toLowerCase() || undefined,
    ...extras(values),
    parents: [],
    spouses: [],
    children: [],
    siblings: [],
  };
  return { tree: touch({ ...tree, people: { ...tree.people, [id]: person } }), id };
}

export function updatePerson(
  tree: FamilyTreeData,
  id: string,
  values: PersonFormValues
): FamilyTreeData {
  const existing = tree.people[id];
  if (!existing) return tree;
  const updated: Person = {
    ...existing,
    name: values.name.trim(),
    gender: values.gender,
    birthDate: values.birthDate || undefined,
    deathDate: values.deathDate || undefined,
    photo: values.photo || undefined,
    notes: values.notes || undefined,
    phone: values.phone?.trim() || undefined,
    email: values.email?.trim().toLowerCase() || undefined,
    ...extras(values),
  };
  return touch({ ...tree, people: { ...tree.people, [id]: updated } });
}

export function deletePerson(tree: FamilyTreeData, id: string): FamilyTreeData {
  const people = { ...tree.people };
  if (!people[id]) return tree;
  for (const key of Object.keys(people)) {
    if (key === id) continue;
    const p = people[key];
    people[key] = {
      ...p,
      parents: p.parents.filter((x) => x !== id),
      spouses: p.spouses.filter((x) => x !== id),
      children: p.children.filter((x) => x !== id),
      siblings: p.siblings.filter((x) => x !== id),
    };
  }
  delete people[id];
  return touch({ ...tree, people });
}

// ---------- Relationships ----------

function addUnique(arr: string[], val: string): string[] {
  return arr.includes(val) ? arr : [...arr, val];
}

/** True if `ancestorId` is `id` or one of its ancestors (used to prevent cycles). */
function isAncestorOrSelf(people: Record<string, Person>, ancestorId: string, id: string): boolean {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === ancestorId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const p = people[cur];
    if (p) stack.push(...p.parents);
  }
  return false;
}

export function linkParentChild(
  tree: FamilyTreeData,
  parentId: string,
  childId: string
): FamilyTreeData {
  if (parentId === childId) return tree;
  const people = { ...tree.people };
  const parent = people[parentId];
  const child = people[childId];
  if (!parent || !child) return tree;
  // Refuse to make someone their own ancestor
  if (isAncestorOrSelf(people, childId, parentId)) return tree;

  people[parentId] = { ...parent, children: addUnique(parent.children, childId) };
  people[childId] = { ...child, parents: addUnique(child.parents, parentId) };

  // Derive siblings: other children of this parent become siblings of the child
  for (const siblingId of people[parentId].children) {
    if (siblingId === childId || !people[siblingId]) continue;
    people[siblingId] = {
      ...people[siblingId],
      siblings: addUnique(people[siblingId].siblings, childId),
    };
    people[childId] = {
      ...people[childId],
      siblings: addUnique(people[childId].siblings, siblingId),
    };
  }
  return touch({ ...tree, people });
}

export function linkSpouses(tree: FamilyTreeData, id1: string, id2: string): FamilyTreeData {
  if (id1 === id2) return tree;
  const people = { ...tree.people };
  const p1 = people[id1];
  const p2 = people[id2];
  if (!p1 || !p2) return tree;
  people[id1] = { ...p1, spouses: addUnique(p1.spouses, id2) };
  people[id2] = { ...p2, spouses: addUnique(p2.spouses, id1) };
  return touch({ ...tree, people });
}

export function linkSiblings(tree: FamilyTreeData, id1: string, id2: string): FamilyTreeData {
  if (id1 === id2) return tree;
  let next: FamilyTreeData = tree;
  const people = { ...tree.people };
  const p1 = people[id1];
  const p2 = people[id2];
  if (!p1 || !p2) return tree;
  people[id1] = { ...p1, siblings: addUnique(p1.siblings, id2) };
  people[id2] = { ...p2, siblings: addUnique(p2.siblings, id1) };
  next = { ...tree, people };

  // Share parents so the tree draws them as siblings (and the calculator agrees)
  const parentIds = Array.from(new Set([...p1.parents, ...p2.parents]));
  for (const pid of parentIds) {
    next = linkParentChild(next, pid, id1);
    next = linkParentChild(next, pid, id2);
  }
  return touch(next);
}

// ---------- Generations ----------

export function computeGenerations(people: Record<string, Person>): Record<string, number> {
  const ids = Object.keys(people);
  const gen: Record<string, number> = {};
  for (const id of ids) gen[id] = 0;

  // child >= parent + 1, spouses share a generation. Bounded to survive bad/cyclic data.
  const maxIterations = ids.length * 3 + 10;
  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;
    for (const id of ids) {
      const p = people[id];
      for (const parentId of p.parents) {
        if (!people[parentId]) continue;
        const expected = gen[parentId] + 1;
        if (gen[id] < expected) {
          gen[id] = expected;
          changed = true;
        }
      }
      for (const spouseId of p.spouses) {
        if (!people[spouseId]) continue;
        const target = Math.max(gen[spouseId], gen[id]);
        if (gen[spouseId] !== target) {
          gen[spouseId] = target;
          changed = true;
        }
        if (gen[id] !== target) {
          gen[id] = target;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  return gen;
}

// ---------- Layout ----------

export interface LayoutNode {
  id: string;
  x: number;
  y: number;
  generation: number;
}

export interface LayoutLink {
  id: string;
  type: 'parent-child' | 'spouse';
  fromId: string;
  toId: string;
}

const NODE_WIDTH = 200;
const NODE_HSPACING = 40;
const NODE_VSPACING = 160;

export function computeLayout(people: Record<string, Person>): {
  nodes: LayoutNode[];
  links: LayoutLink[];
  width: number;
  height: number;
} {
  const ids = Object.keys(people);
  if (ids.length === 0) return { nodes: [], links: [], width: 0, height: 0 };

  const gen = computeGenerations(people);
  const maxGen = Math.max(...Object.values(gen));
  const rows: string[][] = Array.from({ length: maxGen + 1 }, () => []);
  const visited = new Set<string>();

  function placeFamily(id: string) {
    if (visited.has(id) || !people[id]) return;
    visited.add(id);
    rows[gen[id]].push(id);

    const spouses = people[id].spouses.filter(
      (sid) => people[sid] && !visited.has(sid) && gen[sid] === gen[id]
    );
    for (const sid of spouses) {
      visited.add(sid);
      rows[gen[sid]].push(sid);
    }

    const childIds = new Set<string>();
    [id, ...spouses].forEach((pid) => people[pid]?.children.forEach((cid) => childIds.add(cid)));
    const sorted = Array.from(childIds)
      .filter((cid) => people[cid])
      .sort((a, b) => {
        const da = people[a].birthDate || '';
        const db = people[b].birthDate || '';
        if (da && db && da !== db) return da.localeCompare(db);
        return people[a].name.localeCompare(people[b].name);
      });
    for (const cid of sorted) placeFamily(cid);
  }

  const roots = ids.filter((id) => people[id].parents.length === 0);
  roots.sort((a, b) => gen[a] - gen[b]);
  for (const id of roots) placeFamily(id);
  for (const id of ids) placeFamily(id);

  const xById: Record<string, number> = {};
  rows.forEach((row) => {
    row.forEach((id, idx) => {
      xById[id] = idx * (NODE_WIDTH + NODE_HSPACING);
    });
  });

  // Bottom-up: center parents over their children, then resolve overlaps
  for (let g = maxGen - 1; g >= 0; g--) {
    for (const id of rows[g]) {
      const children = people[id].children.filter((cid) => xById[cid] !== undefined);
      if (children.length > 0) {
        xById[id] = children.reduce((s, cid) => s + xById[cid], 0) / children.length;
      }
    }
    const row = [...rows[g]].sort((a, b) => xById[a] - xById[b]);
    for (let i = 1; i < row.length; i++) {
      const minX = xById[row[i - 1]] + NODE_WIDTH + NODE_HSPACING;
      if (xById[row[i]] < minX) xById[row[i]] = minX;
    }
  }

  const nodes: LayoutNode[] = ids
    .filter((id) => xById[id] !== undefined)
    .map((id) => ({ id, x: xById[id], y: gen[id] * NODE_VSPACING, generation: gen[id] }));

  const links: LayoutLink[] = [];
  const seenSpousePairs = new Set<string>();
  for (const id of ids) {
    const p = people[id];
    for (const cid of p.children) {
      if (people[cid]) {
        links.push({ id: `pc-${id}-${cid}`, type: 'parent-child', fromId: id, toId: cid });
      }
    }
    for (const sid of p.spouses) {
      if (!people[sid]) continue;
      const key = [id, sid].sort().join('|');
      if (seenSpousePairs.has(key)) continue;
      seenSpousePairs.add(key);
      links.push({ id: `sp-${key}`, type: 'spouse', fromId: id, toId: sid });
    }
  }

  const maxX = Math.max(0, ...nodes.map((n) => n.x)) + NODE_WIDTH;
  const maxY = Math.max(0, ...nodes.map((n) => n.y)) + NODE_VSPACING;
  return { nodes, links, width: maxX, height: maxY };
}

export const LAYOUT_CONSTANTS = { NODE_WIDTH, NODE_HSPACING, NODE_VSPACING };

// ---------- Relationship calculator ----------

type EdgeDir = 'up' | 'down' | 'spouse';

interface PathStep {
  id: string;
  dir: EdgeDir;
}

export function findRelationshipPath(
  people: Record<string, Person>,
  fromId: string,
  toId: string
): PathStep[] | null {
  if (fromId === toId) return [];
  const visited = new Set<string>([fromId]);
  const queue: { id: string; path: PathStep[] }[] = [{ id: fromId, path: [] }];

  while (queue.length > 0) {
    const { id, path } = queue.shift()!;
    const person = people[id];
    if (!person) continue;

    const neighbors: { id: string; dir: EdgeDir }[] = [
      ...person.parents.map((pid) => ({ id: pid, dir: 'up' as EdgeDir })),
      ...person.children.map((cid) => ({ id: cid, dir: 'down' as EdgeDir })),
      ...person.spouses.map((sid) => ({ id: sid, dir: 'spouse' as EdgeDir })),
    ];

    for (const n of neighbors) {
      if (visited.has(n.id) || !people[n.id]) continue;
      const newPath = [...path, { id: n.id, dir: n.dir }];
      if (n.id === toId) return newPath;
      visited.add(n.id);
      queue.push({ id: n.id, path: newPath });
    }
  }
  return null;
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/**
 * Describes what `toId` is to `fromId` (e.g. "Parent" means toId is fromId's parent).
 */
export function describeRelationship(
  people: Record<string, Person>,
  fromId: string,
  toId: string
): string {
  if (fromId === toId) return 'Same person';
  const path = findRelationshipPath(people, fromId, toId);
  if (!path || path.length === 0) return 'No known relationship';

  const spouseSegments = path.filter((s) => s.dir === 'spouse').length;
  if (spouseSegments > 1) return 'Related by marriage (distant)';

  if (spouseSegments === 1) {
    const idx = path.findIndex((s) => s.dir === 'spouse');
    const before = path.slice(0, idx);
    const after = path.slice(idx + 1);

    if (before.length === 0 && after.length === 0) return 'Spouse';

    if (before.length === 0) {
      // from's spouse -> blood relative: e.g. spouse's parent
      const label = describeUpDown(after);
      return label ? `Spouse's ${label.toLowerCase()} (in-law)` : 'In-law';
    }
    if (after.length === 0) {
      // from's blood relative -> that relative's spouse: e.g. sibling's spouse
      const label = describeUpDown(before);
      return label ? `${label}'s spouse (in-law)` : 'In-law';
    }
    const b = describeUpDown(before);
    const a = describeUpDown(after);
    return `In-law (${b ?? '?'} → spouse → ${a ?? '?'})`;
  }

  return describeUpDown(path) || 'Distant relative';
}

function describeUpDown(path: PathStep[]): string | null {
  const ups = path.filter((s) => s.dir === 'up').length;
  const downs = path.filter((s) => s.dir === 'down').length;
  const firstDown = path.findIndex((s) => s.dir === 'down');
  const monotonic = firstDown === -1 || path.slice(firstDown).every((s) => s.dir === 'down');
  if (!monotonic) return null;

  if (ups === 1 && downs === 0) return 'Parent';
  if (ups === 0 && downs === 1) return 'Child';
  if (ups === 1 && downs === 1) return 'Sibling';
  if (ups === 2 && downs === 0) return 'Grandparent';
  if (ups === 0 && downs === 2) return 'Grandchild';
  if (ups >= 3 && downs === 0) return `${'Great-'.repeat(ups - 2)}Grandparent`;
  if (ups === 0 && downs >= 3) return `${'Great-'.repeat(downs - 2)}Grandchild`;
  if (ups === 2 && downs === 1) return 'Aunt/Uncle';
  if (ups === 1 && downs === 2) return 'Niece/Nephew';
  if (ups >= 3 && downs === 1) return `${'Great-'.repeat(ups - 2)}Aunt/Uncle`;
  if (ups === 1 && downs >= 3) return `${'Great-'.repeat(downs - 2)}Niece/Nephew`;

  if (ups >= 2 && downs >= 2) {
    const degree = Math.min(ups, downs) - 1;
    const removed = Math.abs(ups - downs);
    const label = `${ordinal(degree)} cousin`;
    return removed === 0 ? label : `${label}, ${removed} time${removed > 1 ? 's' : ''} removed`;
  }
  return null;
}

/**
 * Applies several relationship links at once between `personId` and other people.
 * "parent" means the other person becomes personId's parent, "child" their child, etc.
 */
export function applyLinks(tree: FamilyTreeData, personId: string, links: PendingLink[]): FamilyTreeData {
  let next = tree;
  for (const { relation, personId: otherId } of links) {
    if (!otherId || otherId === personId) continue;
    switch (relation) {
      case 'parent':
        next = linkParentChild(next, otherId, personId);
        break;
      case 'child':
        next = linkParentChild(next, personId, otherId);
        break;
      case 'spouse':
        next = linkSpouses(next, personId, otherId);
        break;
      case 'sibling':
        next = linkSiblings(next, personId, otherId);
        break;
    }
  }
  return next;
}
