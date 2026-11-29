'use client';

import { History } from 'lucide-react';
import { Dialog, DialogHeader, DialogTitle, DialogClose } from './ui/dialog';
import { ActivityEntry } from '@/lib/types';

const DOT: Record<ActivityEntry['action'], string> = {
  added: 'bg-emerald-500',
  edited: 'bg-sky-500',
  deleted: 'bg-red-500',
  linked: 'bg-violet-500',
  'made admin': 'bg-amber-500',
  'removed admin': 'bg-orange-500',
};

export function ActivityBoard({ open, onOpenChange, entries }: { open: boolean; onOpenChange: (o: boolean) => void; entries: ActivityEntry[] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <History className="h-4 w-4" /> Activity history
        </DialogTitle>
        <DialogClose onClose={() => onOpenChange(false)} />
      </DialogHeader>
      {entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No activity yet. Changes will appear here.</p>
      ) : (
        <ol className="max-h-[60vh] space-y-3 overflow-y-auto pr-1" data-testid="activity-list">
          {entries.map((e) => {
            const d = new Date(e.at);
            return (
              <li key={e.id} className="flex gap-3 text-sm">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[e.action]}`} />
                <div className="min-w-0 flex-1">
                  <p>
                    <strong>{e.by}</strong> {e.action} <strong>{e.target}</strong>
                    {e.detail ? <span className="text-muted-foreground"> ({e.detail})</span> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })} ·{' '}
                    {d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Dialog>
  );
}
