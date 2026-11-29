'use client';

import { useEffect, useState } from 'react';
import { TreePine } from 'lucide-react';
import { useSupabase } from './SupabaseProvider';
import { useTreeAccess } from '@/lib/access';
import { FamilyApp } from './FamilyApp';
import { Button } from './ui/button';

/** Decides whose tree to open: your own (Creator) or one you were made Admin of. */
export function AccessGate() {
  const { supabase, user } = useSupabase();
  const { loading, options, defaultOwner, error, reload } = useTreeAccess(supabase, user);
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => setChosen(null), [user.id]);

  if (loading) {
    return (
      <main className="flex h-[100dvh] w-screen items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-muted-foreground">
          <TreePine className="h-5 w-5 animate-pulse" /> Opening your family tree...
        </div>
      </main>
    );
  }
  if (error) {
    return (
      <main className="flex h-[100dvh] w-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <p className="text-sm text-destructive">{error}</p>
        <Button onClick={reload}>Try again</Button>
      </main>
    );
  }

  const ownerId = options.some((o) => o.ownerId === chosen) ? chosen! : defaultOwner;
  const current = options.find((o) => o.ownerId === ownerId) ?? options[0];
  return <FamilyApp key={ownerId} ownerId={current.ownerId} role={current.role} options={options} onSwitch={setChosen} onRefreshAccess={reload} />;
}
