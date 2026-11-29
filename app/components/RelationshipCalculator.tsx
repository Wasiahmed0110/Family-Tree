'use client';

import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogHeader, DialogTitle, DialogClose } from './ui/dialog';
import { Select } from './ui/select';
import { Label } from './ui/label';
import { Person } from '@/lib/types';
import { describeRelationship } from '@/lib/treeUtils';
import { relationLabelFor } from '@/lib/relationEngine';
import { GitBranch } from 'lucide-react';

interface RelationshipCalculatorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  people: Record<string, Person>;
  initialFromId?: string | null;
}

export function RelationshipCalculator({ open, onOpenChange, people, initialFromId }: RelationshipCalculatorProps) {
  const sorted = useMemo(() => Object.values(people).sort((a, b) => a.name.localeCompare(b.name)), [people]);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');

  // (Re)initialise whenever the dialog opens
  useEffect(() => {
    if (!open) return;
    const a = initialFromId && people[initialFromId] ? initialFromId : sorted[0]?.id || '';
    const b = sorted.find((p) => p.id !== a)?.id || a;
    setFromId(a);
    setToId(b);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const result = useMemo(() => {
    if (!people[fromId] || !people[toId]) return null;
    if (fromId === toId) return describeRelationship(people, fromId, toId);
    const label = relationLabelFor(people, fromId, toId);
    return label ? `${people[toId].name} is ${people[fromId].name}'s ${label.toLowerCase()}` : describeRelationship(people, fromId, toId);
  }, [people, fromId, toId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <GitBranch className="h-4 w-4" /> Relationship calculator
        </DialogTitle>
        <DialogClose onClose={() => onOpenChange(false)} />
      </DialogHeader>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="rel-a">Person A</Label>
          <Select id="rel-a" value={fromId} onChange={(e) => setFromId(e.target.value)}>
            {sorted.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rel-b">Person B</Label>
          <Select id="rel-b" value={toId} onChange={(e) => setToId(e.target.value)}>
            {sorted.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        {result && (
          <div className="rounded-lg bg-muted p-4 text-center">
            <p className="text-sm text-muted-foreground">
              {people[toId]?.name} is {people[fromId]?.name}&apos;s
            </p>
            <p className="mt-1 text-lg font-semibold text-primary">{result}</p>
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          Calculated from the parent, child and spouse links recorded in your tree.
        </p>
      </div>
    </Dialog>
  );
}
