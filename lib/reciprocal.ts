import type { SupabaseClient } from '@supabase/supabase-js';
import { Person, FamilyTreeData } from './types';
import { RELATION_CATALOG, RelationSpec, StepKind, normalizeTree } from './relationEngine';

export interface ReciprocalMatch {
  specKey: string;
  category: RelationSpec['category'];
  /** e.g. "Parent" */
  label: string;
  /** The other user's name, for the note shown to the user. */
  fromName: string;
}

const STEP_FIELD: Record<StepKind, 'parents' | 'children' | 'siblings' | 'spouses'> = {
  parent: 'parents',
  child: 'children',
  sibling: 'siblings',
  spouse: 'spouses',
};

function walk(people: Record<string, Person>, start: string, path: StepKind[]): Set<string> {
  let frontier = new Set([start]);
  for (const step of path) {
    const next = new Set<string>();
    frontier.forEach((id) => (people[id]?.[STEP_FIELD[step]] ?? []).forEach((n) => people[n] && next.add(n)));
    frontier = next;
  }
  return frontier;
}

/** The catalog relationship "`otherId` is `subjectId`'s ___" that the stored links already imply, if any. */
export function relationSpecBetween(people: Record<string, Person>, subjectId: string, otherId: string): RelationSpec | null {
  const other = people[otherId];
  if (!other || !people[subjectId] || subjectId === otherId) return null;
  for (const spec of RELATION_CATALOG) {
    if (spec.gender && other.gender !== spec.gender) continue;
    if (spec.paths.some((path) => walk(people, subjectId, path).has(otherId))) return spec;
  }
  return null;
}

/** Pure part: in the other user's tree, how is `myEmail`'s person related to that tree's Creator? */
export function reciprocalFromTree(tree: FamilyTreeData, myEmail: string): ReciprocalMatch | null {
  const me = myEmail.trim().toLowerCase();
  const normalized = normalizeTree(tree);
  const subjectId = normalized.creatorId;
  if (!subjectId || !normalized.people[subjectId]) return null;
  const mine = Object.values(normalized.people).find((p) => p.email === me && p.id !== subjectId);
  if (!mine) return null;
  const spec = relationSpecBetween(normalized.people, subjectId, mine.id);
  if (!spec) return null;
  // "mine is subject's <spec>"  ==>  in my tree, "mine is the new member's <spec>" (same fact, same direction)
  return { specKey: spec.key, category: spec.category, label: spec.label, fromName: normalized.people[subjectId].name };
}

/** Reads the other user's own tree (allowed only if they shared it with this account) and infers the link. */
export async function findReciprocal(supabase: SupabaseClient, otherEmail: string, myEmail: string): Promise<ReciprocalMatch | null> {
  try {
    const { data, error } = await supabase.from('family_trees').select('data').eq('owner_email', otherEmail.trim().toLowerCase()).limit(1);
    if (error || !data?.[0]?.data?.people) return null;
    return reciprocalFromTree(data[0].data as FamilyTreeData, myEmail);
  } catch {
    return null;
  }
}
