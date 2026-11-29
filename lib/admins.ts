import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface AdminRow {
  email: string;
  person_id: string;
  role: 'admin' | 'viewer';
}

/** The Creator's list of Admins (stored in `tree_admins`). Only the Creator can change it. */
export function useAdmins(supabase: SupabaseClient, ownerId: string, enabled: boolean) {
  const [admins, setAdmins] = useState<AdminRow[]>([]);

  const reload = useCallback(async () => {
    const { data, error } = await supabase.from('tree_admins').select('email, person_id, role').eq('tree_owner', ownerId);
    if (!error && data) setAdmins(data as AdminRow[]);
  }, [supabase, ownerId]);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  const makeAdmin = useCallback(
    async (email: string, personId: string): Promise<string | null> => {
      const { error } = await supabase
        .from('tree_admins')
        .upsert({ tree_owner: ownerId, email: email.trim().toLowerCase(), person_id: personId, role: 'admin' }, { onConflict: 'tree_owner,email' });
      if (error) return error.message;
      await reload();
      return null;
    },
    [supabase, ownerId, reload]
  );

  /** Demote to view-only: they keep seeing the tree but can no longer edit. */
  const demoteAdmin = useCallback(
    async (email: string): Promise<string | null> => {
      const { error } = await supabase.from('tree_admins').update({ role: 'viewer' }).eq('tree_owner', ownerId).eq('email', email.toLowerCase());
      if (error) return error.message;
      await reload();
      return null;
    },
    [supabase, ownerId, reload]
  );

  /** Share the tree view-only with every member who has an email (existing rows, e.g. Admins, are kept). */
  const shareWithMembers = useCallback(
    async (people: { id: string; email?: string }[], ownEmail: string) => {
      const known = new Set(admins.map((a) => a.email));
      const rows = people
        .filter((p) => p.email && p.email !== ownEmail && !known.has(p.email))
        .map((p) => ({ tree_owner: ownerId, email: p.email!, person_id: p.id, role: 'viewer' }));
      if (!rows.length) return;
      const { error } = await supabase.from('tree_admins').upsert(rows, { onConflict: 'tree_owner,email', ignoreDuplicates: true });
      if (!error) await reload();
    },
    [supabase, ownerId, admins, reload]
  );

  const removeAdmin = useCallback(
    async (email: string): Promise<string | null> => {
      const { error } = await supabase.from('tree_admins').delete().eq('tree_owner', ownerId).eq('email', email.toLowerCase());
      if (error) return error.message;
      await reload();
      return null;
    },
    [supabase, ownerId, reload]
  );

  const updateEmail = useCallback(
    async (personId: string, oldEmail: string, newEmail: string): Promise<string | null> => {
      const { error } = await supabase
        .from('tree_admins')
        .update({ email: newEmail.trim().toLowerCase() })
        .eq('tree_owner', ownerId)
        .eq('email', oldEmail.toLowerCase())
        .eq('person_id', personId);
      if (error) return error.message;
      await reload();
      return null;
    },
    [supabase, ownerId, reload]
  );

  return { admins, makeAdmin, demoteAdmin, shareWithMembers, removeAdmin, updateEmail, reload };
}
