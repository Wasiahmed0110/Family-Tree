'use client';

import { SetStateAction, useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { FamilyTreeData } from './types';
import { emptyTree } from './treeUtils';
import { normalizeTree } from './relationEngine';

export type SyncStatus = 'loading' | 'saved' | 'saving' | 'error';

const TABLE = 'family_trees';
const SAVE_DELAY_MS = 700;
const RETRY_DELAY_MS = 5000;

function isTree(x: unknown): x is FamilyTreeData {
  return Boolean(x) && typeof x === 'object' && typeof (x as FamilyTreeData).people === 'object' && (x as FamilyTreeData).people !== null;
}

/**
 * Keeps the family tree in Supabase and in sync across devices.
 *  - loads the signed-in user's tree
 *  - saves local edits (debounced) with last-write-wins
 *  - picks up edits from other devices via Realtime, and by re-fetching whenever
 *    the tab becomes visible or the network comes back (phones sleep sockets)
 */
export type TreeRole = 'creator' | 'admin' | 'viewer';

export function useTreeSync(supabase: SupabaseClient, ownerId: string, role: TreeRole) {
  const userId = ownerId;
  const [rejected, setRejected] = useState('');
  const [tree, setTreeState] = useState<FamilyTreeData>(() => emptyTree());
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<SyncStatus>('loading');
  const [rev, setRev] = useState(0);

  const treeRef = useRef(tree);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Server-side `updated_at` of the row version this device last loaded or wrote. */
  const stampRef = useRef<string | null>(null);

  useEffect(() => {
    treeRef.current = tree;
  }, [tree]);

  const fetchRemote = useCallback(async (): Promise<{ tree: FamilyTreeData; stamp: string } | null> => {
    const { data, error } = await supabase.from(TABLE).select('data, updated_at').eq('user_id', userId).limit(1);
    if (error) throw error;
    const row = data?.[0];
    return row && isTree(row.data) ? { tree: normalizeTree(row.data), stamp: String(row.updated_at) } : null;
  }, [supabase, userId]);

  const scheduleSave = useCallback((delay: number, run: () => void) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(run, delay);
  }, []);

  const flush = useCallback(async () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (role === 'viewer' || !dirtyRef.current || savingRef.current) return;
    savingRef.current = true;
    dirtyRef.current = false; // edits made while saving mark it dirty again
    const snapshot = treeRef.current;
    let failed = false;
    try {
      // `updated_at` is set by a database trigger, so ordering never depends on device clocks
      // Admins may only UPDATE the Creator's row (an upsert would need INSERT rights)
      const q = supabase.from(TABLE);
      const { data, error } =
        role === 'creator'
          ? await q.upsert({ user_id: userId, data: snapshot }, { onConflict: 'user_id' }).select('updated_at')
          : await q.update({ data: snapshot }).eq('user_id', userId).select('updated_at');
      if (error && /Admins cannot|Only the Creator/i.test(error.message ?? '')) {
        // The server refused this change for good: drop it, show why, and reload the real tree
        setRejected(error.message);
        savingRef.current = false;
        dirtyRef.current = false;
        stampRef.current = null;
        setStatus('saved');
        await refresh();
        return;
      }
      failed = Boolean(error) || !data?.[0];
      if (!failed && data?.[0]) stampRef.current = String(data[0].updated_at);
    } catch {
      failed = true;
    }
    savingRef.current = false;
    if (failed) {
      dirtyRef.current = true;
      setStatus('error');
      scheduleSave(RETRY_DELAY_MS, flush);
    } else if (dirtyRef.current) {
      scheduleSave(SAVE_DELAY_MS, flush);
    } else {
      setStatus('saved');
    }
  }, [supabase, userId, role, scheduleSave]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Apply a tree fetched from the server, unless we have newer unsaved edits. */
  const applyRemote = useCallback((remote: { tree: FamilyTreeData; stamp: string } | null) => {
    if (!remote) return;
    if (dirtyRef.current || savingRef.current) return;
    if (remote.stamp === stampRef.current) return; // nothing new (also our own echo)
    stampRef.current = remote.stamp;
    setTreeState(remote.tree);
  }, []);

  const refresh = useCallback(async () => {
    try {
      applyRemote(await fetchRemote());
    } catch {
      /* offline: keep what we have */
    }
  }, [applyRemote, fetchRemote]);

  // Initial load
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const remote = await fetchRemote();
        if (!active) return;
        if (remote) {
          stampRef.current = remote.stamp;
          setTreeState(remote.tree);
          treeRef.current = remote.tree;
        }
        setStatus('saved');
      } catch {
        if (active) setStatus('error');
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchRemote]);

  // Local edits -> debounced save
  useEffect(() => {
    if (rev === 0) return;
    setStatus('saving');
    scheduleSave(SAVE_DELAY_MS, flush);
  }, [rev, flush, scheduleSave]);

  // Realtime + refetch on focus / reconnect
  useEffect(() => {
    if (!loaded) return;
    const channel = supabase
      .channel(`tree-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `user_id=eq.${userId}` }, () => {
        void refresh(); // re-fetch instead of trusting the payload (large rows can be truncated)
      })
      .subscribe();

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void flush();
      else void refresh();
    };
    const onOnline = () => {
      void flush();
      void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('pagehide', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pagehide', onVisibility);
      void supabase.removeChannel(channel);
    };
  }, [loaded, supabase, userId, refresh, flush]);

  // Don't lose the last edit if the component unmounts (e.g. sign out)
  useEffect(() => {
    return () => {
      void flush();
    };
  }, [flush]);

  /** Same signature as React's setState; every call is saved to Supabase. */
  const setTree = useCallback((action: SetStateAction<FamilyTreeData>) => {
    if (role === 'viewer') return; // view-only: never edit or save
    dirtyRef.current = true;
    setTreeState(action);
    setRev((r) => r + 1);
  }, [role]);

  return { tree, setTree, loaded, status, retry: flush, rejected, clearRejected: () => setRejected('') };
}
