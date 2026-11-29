import type { SupabaseClient } from '@supabase/supabase-js';
import { EXTRA_FIELDS, Person, PersonFormValues } from './types';
import { findReciprocal, ReciprocalMatch } from './reciprocal';

export interface FoundProfile {
  values: Partial<PersonFormValues>;
  /** Where it came from, shown to the user. */
  source: string;
  /** How this person's own tree already links to the signed-in user (same fact, ready to reuse here). */
  relation?: ReciprocalMatch;
}

const FIELDS = ['name', 'gender', 'phone', 'birthDate', 'photo', ...EXTRA_FIELDS] as const;

function pick(p: Partial<Person>): Partial<PersonFormValues> {
  const out: Record<string, string> = {};
  for (const k of FIELDS) {
    const v = (p as Record<string, unknown>)[k];
    if (typeof v === 'string' && v.trim()) out[k] = v;
  }
  return out as Partial<PersonFormValues>;
}

/**
 * Find profile details for an email: (1) a member of this tree, (2) a registered user's own
 * profile (database function), (3) a member of any other tree this account can open.
 */
export async function lookupProfileByEmail(
  supabase: SupabaseClient,
  rawEmail: string,
  people: Record<string, Person>,
  excludeId: string | null,
  otherTreeIds: string[],
  myEmail = ''
): Promise<FoundProfile | null> {
  const found = await findProfile(supabase, rawEmail, people, excludeId, otherTreeIds);
  if (!found || !myEmail || rawEmail.trim().toLowerCase() === myEmail.toLowerCase()) return found;
  const relation = await findReciprocal(supabase, rawEmail, myEmail);
  return relation ? { ...found, relation } : found;
}

async function findProfile(
  supabase: SupabaseClient,
  rawEmail: string,
  people: Record<string, Person>,
  excludeId: string | null,
  otherTreeIds: string[]
): Promise<FoundProfile | null> {
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;

  const local = Object.values(people).find((p) => p.email === email && p.id !== excludeId);
  if (local) return { values: pick(local), source: `${local.name}'s profile in this tree` };

  try {
    const rpc = await supabase.rpc('lookup_profile', { p_email: email });
    if (!rpc.error && rpc.data && typeof rpc.data === 'object') {
      const v = pick(rpc.data as Partial<Person>);
      if (Object.keys(v).length) return { values: v, source: `${v.name ?? email}'s account` };
    }
    if (otherTreeIds.length) {
      const { data } = await supabase.from('family_trees').select('data').in('user_id', otherTreeIds);
      for (const row of data ?? []) {
        const found = Object.values((row.data?.people ?? {}) as Record<string, Person>).find((p) => p.email === email);
        if (found) return { values: pick(found), source: `${found.name}'s profile in a shared tree` };
      }
    }
  } catch {
    /* offline: simply nothing to fill */
  }
  return null;
}
