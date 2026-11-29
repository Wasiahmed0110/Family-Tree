'use client';

import { createContext, useContext } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';

interface SupabaseContextValue {
  supabase: SupabaseClient;
  user: User;
  signOut: () => Promise<void>;
}

export const SupabaseContext = createContext<SupabaseContextValue | null>(null);

export function useSupabase(): SupabaseContextValue {
  const ctx = useContext(SupabaseContext);
  if (!ctx) throw new Error('useSupabase must be used inside <AuthGate>');
  return ctx;
}
