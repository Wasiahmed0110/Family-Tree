import { useEffect, useState } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { TreeRole } from './useTreeSync';

export interface TreeOption {
  ownerId: string;
  role: TreeRole;
  label: string;
  ownerEmail: string;
}

/**
 * Which trees can this account open?
 *  - their own (they are the Creator)
 *  - any tree whose Creator made them an Admin (matched by their verified email)
 * Default: their own tree if it already has members, otherwise the first tree they administer.
 */
export function useTreeAccess(supabase: SupabaseClient, user: User) {
  const [state, setState] = useState<{ loading: boolean; options: TreeOption[]; defaultOwner: string; error: string }>({
    loading: true,
    options: [],
    defaultOwner: user.id,
    error: '',
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const email = (user.email ?? '').toLowerCase();
        const own = await supabase.from('family_trees').select('user_id, creator_name, member_count').eq('user_id', user.id).limit(1);
        if (own.error) throw own.error;
        const adminRows = email ? await supabase.from('tree_admins').select('tree_owner, role').eq('email', email) : { data: [], error: null };
        if (adminRows.error) throw adminRows.error;

        const rows = ((adminRows.data ?? []) as { tree_owner: string; role: string }[]).filter((r) => r.tree_owner !== user.id);
        rows.sort((a, b) => Number(b.role === 'admin') - Number(a.role === 'admin')); // Admin trees first
        const roleOf = new Map(rows.map((r) => [r.tree_owner, r.role === 'admin' ? 'admin' : 'viewer'] as const));
        const ids = Array.from(roleOf.keys());
        const labels = new Map<string, { name: string; email: string }>();
        if (ids.length) {
          const t = await supabase.from('family_trees').select('user_id, creator_name, owner_email').in('user_id', ids);
          if (t.error) throw t.error;
          for (const r of t.data ?? []) labels.set(r.user_id, { name: r.creator_name || '', email: r.owner_email || '' });
        }

        const options: TreeOption[] = [{ ownerId: user.id, role: 'creator', label: 'My tree', ownerEmail: email }];
        for (const id of ids) {
          const l = labels.get(id);
          const role = roleOf.get(id)!;
          options.push({
            ownerId: id,
            role,
            ownerEmail: l?.email ?? '',
            label: `${l?.name ? `${l.name}'s tree` : 'Shared tree'}${role === 'viewer' ? ' (view only)' : ''}`,
          });
        }
        const ownHasMembers = Number(own.data?.[0]?.member_count ?? 0) > 0;
        const firstAdmin = options.find((o) => o.role === 'admin');
        const defaultOwner = ownHasMembers || ids.length === 0 ? user.id : (firstAdmin ?? options[1]).ownerId;
        if (active) setState({ loading: false, options, defaultOwner, error: '' });
      } catch (e) {
        if (active)
          setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : 'Could not load your trees' }));
      }
    })();
    return () => {
      active = false;
    };
  }, [supabase, user.id, user.email, tick]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}
