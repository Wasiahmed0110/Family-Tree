import { FamilyTreeData, Gender, Person } from './types';
import { linkParentChild, linkSiblings, linkSpouses } from './treeUtils';
import { ancestorDistances, bloodDistance, RelationCategory } from './relations';

/* ------------------------------------------------------------------------------------------
 * 1. Catalog: every relationship the picker offers, grouped by the line-colour categories.
 *
 * The tree only STORES four direct links: parent, child, sibling, spouse. Every other
 * relationship is described as a PATH of those links from the person being edited (the
 * "subject") to the person being linked. All but the last step must already exist; the last
 * step is the one new link the engine creates. Example: "Father-in-law" = [spouse, parent]:
 * the new person becomes a parent of the subject's spouse.
 * ---------------------------------------------------------------------------------------- */

export type StepKind = 'parent' | 'child' | 'sibling' | 'spouse';
export type PickerCategory = Exclude<RelationCategory, 'self' | 'unrelated'>;

export interface RelationSpec {
  key: string;
  label: string;
  category: PickerCategory;
  /** One or more alternative paths from the subject to the new person. */
  paths: StepKind[][];
  /** Required gender of the person being linked (for gendered names). */
  gender?: Gender;
}

export const PICKER_CATEGORIES: PickerCategory[] = ['immediate', 'extended', 'cousin', 'distant', 'inlaw'];

const R = (key: string, label: string, category: PickerCategory, paths: StepKind[][], gender?: Gender): RelationSpec => ({
  key,
  label,
  category,
  paths,
  gender,
});

export const RELATION_CATALOG: RelationSpec[] = [
  // Immediate family
  R('parent', 'Parent', 'immediate', [['parent']]),
  R('child', 'Child', 'immediate', [['child']]),
  R('spouse', 'Spouse', 'immediate', [['spouse']]),
  R('sibling', 'Sibling', 'immediate', [['sibling']]),
  // Close relatives
  R('grandparent', 'Grandparent', 'extended', [['parent', 'parent']]),
  R('grandchild', 'Grandchild', 'extended', [['child', 'child']]),
  R('uncle', 'Uncle', 'extended', [['parent', 'sibling']], 'male'),
  R('aunt', 'Aunt', 'extended', [['parent', 'sibling']], 'female'),
  R('nephew', 'Nephew', 'extended', [['sibling', 'child']], 'male'),
  R('niece', 'Niece', 'extended', [['sibling', 'child']], 'female'),
  // 1st cousins
  R('cousin', '1st Cousin', 'cousin', [['parent', 'sibling', 'child']]),
  // Distant relatives
  R('great-grandparent', 'Great-grandparent', 'distant', [['parent', 'parent', 'parent']]),
  R('great-grandchild', 'Great-grandchild', 'distant', [['child', 'child', 'child']]),
  R('great-uncle', 'Great-uncle', 'distant', [['parent', 'parent', 'sibling']], 'male'),
  R('great-aunt', 'Great-aunt', 'distant', [['parent', 'parent', 'sibling']], 'female'),
  R('great-nephew', 'Great-nephew', 'distant', [['sibling', 'child', 'child']], 'male'),
  R('great-niece', 'Great-niece', 'distant', [['sibling', 'child', 'child']], 'female'),
  R('cousin-removed', '1st Cousin once removed', 'distant', [['parent', 'sibling', 'child', 'child']]),
  R('cousin-2nd', '2nd Cousin', 'distant', [['parent', 'parent', 'sibling', 'child', 'child']]),
  // In-laws
  R('father-in-law', 'Father-in-law', 'inlaw', [['spouse', 'parent']], 'male'),
  R('mother-in-law', 'Mother-in-law', 'inlaw', [['spouse', 'parent']], 'female'),
  R('brother-in-law', 'Brother-in-law', 'inlaw', [['spouse', 'sibling'], ['sibling', 'spouse']], 'male'),
  R('sister-in-law', 'Sister-in-law', 'inlaw', [['spouse', 'sibling'], ['sibling', 'spouse']], 'female'),
  R('son-in-law', 'Son-in-law', 'inlaw', [['child', 'spouse']], 'male'),
  R('daughter-in-law', 'Daughter-in-law', 'inlaw', [['child', 'spouse']], 'female'),
  R('spouse-grandparent', "Spouse's grandparent", 'inlaw', [['spouse', 'parent', 'parent']]),
  R('spouse-uncle-aunt', "Spouse's uncle / aunt", 'inlaw', [['spouse', 'parent', 'sibling']]),
];

export function specByKey(key: string): RelationSpec | undefined {
  return RELATION_CATALOG.find((s) => s.key === key);
}

export function specsInCategory(category: PickerCategory): RelationSpec[] {
  return RELATION_CATALOG.filter((s) => s.category === category);
}

/* ------------------------------------------------------------------------------------------
 * 2. Planner: turn "X is the subject's <relationship>" into the direct links to store.
 * ---------------------------------------------------------------------------------------- */

/** One filled-in row of the relationship picker. */
export interface RelationRow {
  category: PickerCategory | '';
  relation: string; // RelationSpec.key
  personId: string;
  /** Which anchor to go through when there is more than one (see findAnchors). */
  anchorKey: string;
}

export const emptyRow = (): RelationRow => ({ category: '', relation: '', personId: '', anchorKey: '' });

/** The existing person the new person will be directly linked to. */
export interface Anchor {
  key: string; // `${id}:${lastStep}`
  id: string;
  /** How the new person will be linked to the anchor. */
  step: StepKind;
}

function neighbours(people: Record<string, Person>, id: string, step: StepKind): string[] {
  const p = people[id];
  if (!p) return [];
  const list = step === 'parent' ? p.parents : step === 'child' ? p.children : step === 'sibling' ? p.siblings : p.spouses;
  return list.filter((x) => people[x]);
}

export function findAnchors(people: Record<string, Person>, subjectId: string, spec: RelationSpec): Anchor[] {
  const out = new Map<string, Anchor>();
  for (const path of spec.paths) {
    let frontier = [subjectId];
    for (const step of path.slice(0, -1)) {
      const next = new Set<string>();
      frontier.forEach((id) => neighbours(people, id, step).forEach((n) => next.add(n)));
      frontier = Array.from(next);
    }
    const last = path[path.length - 1];
    for (const id of frontier) out.set(`${id}:${last}`, { key: `${id}:${last}`, id, step: last });
  }
  return Array.from(out.values());
}

const STEP_NOUN: Record<StepKind, string> = { parent: 'a parent', child: 'a child', sibling: 'a sibling', spouse: 'a spouse' };

function missingMessage(people: Record<string, Person>, subjectId: string, spec: RelationSpec): string {
  const name = people[subjectId]?.name ?? 'This person';
  const missing = new Set<string>();
  for (const path of spec.paths) {
    let frontier = [subjectId];
    for (const step of path.slice(0, -1)) {
      const next = new Set<string>();
      frontier.forEach((id) => neighbours(people, id, step).forEach((n) => next.add(n)));
      if (next.size === 0) {
        missing.add(STEP_NOUN[step]);
        break;
      }
      frontier = Array.from(next);
    }
  }
  const what = Array.from(missing).join(' or ') || 'a link';
  return `${name} has no ${what.replace(/^a /, '')} yet. Add ${what} for ${name} first, then choose ${spec.label}.`;
}

type Direct = 'parent' | 'child' | 'sibling' | 'spouse';

/** What `b` is to `a` by a direct stored link, if anything. */
function directRelation(people: Record<string, Person>, a: string, b: string): Direct | null {
  const p = people[a];
  if (!p) return null;
  if (p.parents.includes(b)) return 'parent';
  if (p.children.includes(b)) return 'child';
  if (p.spouses.includes(b)) return 'spouse';
  if (p.siblings.includes(b)) return 'sibling';
  return null;
}

export interface ApplyResult {
  tree: FamilyTreeData;
  error?: string;
  /** True when more than one anchor fits and the user must choose one. */
  needsAnchor?: boolean;
}

/** Link `otherId` to `subjectId` as `spec` (e.g. "Father-in-law"), creating the direct link(s) needed. */
export function applyRelation(
  tree: FamilyTreeData,
  subjectId: string,
  otherId: string,
  specKey: string,
  anchorKey = ''
): ApplyResult {
  const people = tree.people;
  const spec = specByKey(specKey);
  const subject = people[subjectId];
  const other = people[otherId];
  if (!spec || !subject || !other) return { tree, error: 'Choose a relationship and a person.' };
  if (subjectId === otherId) return { tree, error: 'A person cannot be related to themselves.' };
  if (spec.gender && other.gender !== spec.gender) {
    return { tree, error: `${other.name} is ${other.gender}, but ${spec.label} must be ${spec.gender}.` };
  }

  const anchors = findAnchors(people, subjectId, spec).filter((a) => a.id !== otherId);
  if (anchors.length === 0) return { tree, error: missingMessage(people, subjectId, spec) };

  const anchor: Anchor | undefined = anchors.length === 1 ? anchors[0] : anchors.find((a) => a.key === anchorKey);
  if (!anchor) return { tree, error: 'Choose who this relationship goes through.', needsAnchor: true };

  const existing = directRelation(people, anchor.id, otherId);
  const anchorName = people[anchor.id].name;
  if (existing === anchor.step) return { tree, error: `${other.name} is already linked as ${anchor.step} of ${anchorName}.` };
  if (existing) return { tree, error: `${other.name} is already ${anchorName}'s ${existing}, which does not fit ${spec.label}.` };

  let next: FamilyTreeData;
  switch (anchor.step) {
    case 'parent':
      next = linkParentChild(tree, otherId, anchor.id);
      break;
    case 'child':
      next = linkParentChild(tree, anchor.id, otherId);
      break;
    case 'sibling':
      next = linkSiblings(tree, anchor.id, otherId);
      break;
    default:
      next = linkSpouses(tree, anchor.id, otherId);
  }
  if (next === tree) return { tree, error: 'That would make someone their own ancestor, which is not possible.' };
  return { tree: normalizeTree(next) };
}

/** Apply picker rows in order. Incomplete rows are skipped. `errors[i]` is the message for row i, or null. */
export function applyRelationRows(
  tree: FamilyTreeData,
  subjectId: string,
  rows: RelationRow[]
): { tree: FamilyTreeData; errors: (string | null)[]; needsAnchor: boolean[] } {
  let current = tree;
  const errors: (string | null)[] = [];
  const needsAnchor: boolean[] = [];
  for (const row of rows) {
    if (!row.relation || !row.personId) {
      errors.push(null);
      needsAnchor.push(false);
      continue;
    }
    const res = applyRelation(current, subjectId, row.personId, row.relation, row.anchorKey);
    errors.push(res.error ?? null);
    needsAnchor.push(Boolean(res.needsAnchor));
    if (!res.error) current = res.tree;
  }
  return { tree: current, errors, needsAnchor };
}

/* ------------------------------------------------------------------------------------------
 * 3. Auto-derive: fill in what the stored links already imply.
 *    - links are made two-way (parent<->child, spouse<->spouse, sibling<->sibling)
 *    - people who share a parent become siblings
 *    - links to people that no longer exist are dropped
 * ---------------------------------------------------------------------------------------- */

export function normalizeTree(tree: FamilyTreeData): FamilyTreeData {
  const src = tree.people;
  const people: Record<string, Person> = {};
  let changed = false;
  const keys = ['parents', 'children', 'spouses', 'siblings'] as const;

  for (const id of Object.keys(src)) {
    const p = src[id];
    const copy: Person = { ...p };
    for (const k of keys) {
      const arr = Array.isArray(p[k]) ? p[k] : [];
      const clean = Array.from(new Set(arr.filter((x) => x !== id && src[x])));
      if (clean.length !== arr.length || !Array.isArray(p[k])) changed = true;
      copy[k] = clean;
    }
    people[id] = copy;
  }

  const add = (arr: string[], v: string) => {
    if (!arr.includes(v)) {
      arr.push(v);
      changed = true;
    }
  };
  for (const p of Object.values(people)) {
    p.children.forEach((c) => add(people[c].parents, p.id));
    p.parents.forEach((par) => add(people[par].children, p.id));
    p.spouses.forEach((s) => add(people[s].spouses, p.id));
    p.siblings.forEach((s) => add(people[s].siblings, p.id));
  }
  for (const p of Object.values(people)) {
    for (const a of p.children) for (const b of p.children) if (a !== b) add(people[a].siblings, b);
  }
  return changed ? { ...tree, people, updatedAt: new Date().toISOString() } : tree;
}

/* ------------------------------------------------------------------------------------------
 * 4. Labels: what is `other` to `focus`? ("Father", "Mother-in-law", "2nd Cousin" ...)
 *    Worked out from the stored links only, so adding a spouse instantly labels the whole
 *    partner's family.
 * ---------------------------------------------------------------------------------------- */

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** great(0,'uncle') = "Uncle", great(1,'uncle') = "Great-uncle", great(2,'uncle') = "Great-great-uncle" */
const great = (n: number, word: string) => (n <= 0 ? cap(word) : 'Great-' + 'great-'.repeat(n - 1) + word);

export function bloodLabel(ups: number, downs: number, gender: Gender | undefined): string {
  const g = (m: string, f: string, n: string) => (gender === 'male' ? m : gender === 'female' ? f : n);
  if (ups === 1 && downs === 0) return g('Father', 'Mother', 'Parent');
  if (ups === 0 && downs === 1) return g('Son', 'Daughter', 'Child');
  if (ups === 1 && downs === 1) return g('Brother', 'Sister', 'Sibling');
  if (ups >= 2 && downs === 0) return great(ups - 2, g('grandfather', 'grandmother', 'grandparent'));
  if (ups === 0 && downs >= 2) return great(downs - 2, g('grandson', 'granddaughter', 'grandchild'));
  if (ups >= 2 && downs === 1) return great(ups - 2, g('uncle', 'aunt', 'uncle/aunt'));
  if (ups === 1 && downs >= 2) return great(downs - 2, g('nephew', 'niece', 'nephew/niece'));
  if (ups >= 2 && downs >= 2) {
    const degree = Math.min(ups, downs) - 1;
    const removed = Math.abs(ups - downs);
    const base = `${ordinal(degree)} Cousin`;
    if (removed === 0) return base;
    return `${base}, ${removed === 1 ? 'once' : removed === 2 ? 'twice' : removed + ' times'} removed`;
  }
  return '';
}

function inLawOfSpouse(ups: number, downs: number, gender: Gender | undefined): string {
  const g = (m: string, f: string, n: string) => (gender === 'male' ? m : gender === 'female' ? f : n);
  if (ups === 1 && downs === 0) return g('Father-in-law', 'Mother-in-law', 'Parent-in-law');
  if (ups === 1 && downs === 1) return g('Brother-in-law', 'Sister-in-law', 'Sibling-in-law');
  if (ups === 0 && downs === 1) return g('Stepson', 'Stepdaughter', 'Stepchild');
  const base = bloodLabel(ups, downs, gender);
  return base ? `Spouse's ${base.charAt(0).toLowerCase()}${base.slice(1)}` : '';
}

function spouseOfRelative(rel: { ups: number; downs: number }, relGender: Gender | undefined, gender: Gender | undefined): string {
  const g = (m: string, f: string, n: string) => (gender === 'male' ? m : gender === 'female' ? f : n);
  const { ups, downs } = rel;
  if (ups === 1 && downs === 0) return g('Stepfather', 'Stepmother', 'Step-parent');
  if (ups === 0 && downs === 1) return g('Son-in-law', 'Daughter-in-law', 'Child-in-law');
  if (ups === 1 && downs === 1) return g('Brother-in-law', 'Sister-in-law', 'Sibling-in-law');
  if (ups === 2 && downs === 1) return g('Uncle (by marriage)', 'Aunt (by marriage)', 'Uncle/Aunt (by marriage)');
  const base = bloodLabel(ups, downs, relGender);
  return base ? `${base}'s ${g('husband', 'wife', 'spouse')}` : '';
}

function reachable(people: Record<string, Person>, from: string, to: string): boolean {
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const p = people[queue.shift()!];
    if (!p) continue;
    for (const n of [...p.parents, ...p.children, ...p.spouses, ...p.siblings]) {
      if (n === to) return true;
      if (people[n] && !seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return false;
}

/** What `otherId` is to `focusId`, e.g. "Mother-in-law". Empty string if unrelated or the same person. */
export function relationLabelFor(people: Record<string, Person>, focusId: string, otherId: string): string {
  const focus = people[focusId];
  const other = people[otherId];
  if (!focus || !other || focusId === otherId) return '';

  const focusAnc = ancestorDistances(people, focusId);
  if (focus.siblings.includes(otherId)) return bloodLabel(1, 1, other.gender);
  const blood = bloodDistance(focusAnc, ancestorDistances(people, otherId));
  if (blood) return bloodLabel(blood.ups, blood.downs, other.gender);

  if (focus.spouses.includes(otherId)) return other.gender === 'male' ? 'Husband' : 'Wife';

  // The spouse's own family
  for (const sid of focus.spouses) {
    const sp = people[sid];
    if (!sp) continue;
    const d = sp.siblings.includes(otherId) ? { ups: 1, downs: 1 } : bloodDistance(ancestorDistances(people, sid), ancestorDistances(people, otherId));
    if (d) {
      const label = inLawOfSpouse(d.ups, d.downs, other.gender);
      if (label) return label;
    }
  }
  // A blood relative's spouse
  for (const rid of other.spouses) {
    const rel = people[rid];
    if (!rel) continue;
    const d = focus.siblings.includes(rid) ? { ups: 1, downs: 1 } : bloodDistance(focusAnc, ancestorDistances(people, rid));
    if (d && !(d.ups === 0 && d.downs === 0)) {
      const label = spouseOfRelative(d, rel.gender, other.gender);
      if (label) return label;
    }
  }
  return reachable(people, focusId, otherId) ? 'Related by marriage' : '';
}
