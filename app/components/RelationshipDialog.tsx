'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogHeader, DialogTitle, DialogClose, DialogFooter } from './ui/dialog';
import { Button } from './ui/button';
import { RelationPicker, firstRowError } from './RelationPicker';
import { RelationRow, emptyRow } from '@/lib/relationEngine';
import { FamilyTreeData } from '@/lib/types';

interface RelationshipDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tree: FamilyTreeData;
  currentPersonId: string;
  onLink: (rows: RelationRow[]) => void;
}

export function RelationshipDialog({ open, onOpenChange, tree, currentPersonId, onLink }: RelationshipDialogProps) {
  const [rows, setRows] = useState<RelationRow[]>([emptyRow()]);
  const [error, setError] = useState('');
  const current = tree.people[currentPersonId];

  useEffect(() => {
    if (open) {
      setRows([emptyRow()]);
      setError('');
    }
  }, [open]);

  if (!current) return null;
  const valid = rows.filter((r) => r.relation && r.personId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>Relationships for {current.name}</DialogTitle>
        <DialogClose onClose={() => onOpenChange(false)} />
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid.length === 0) return;
          const err = firstRowError(tree, currentPersonId, rows);
          if (err) return setError(err);
          onLink(valid);
          onOpenChange(false);
        }}
        className="space-y-4"
      >
        <p className="text-sm text-muted-foreground">
          Pick a group, then the exact relationship, then the person. Other relatives (in-laws, uncles, cousins…) are worked out automatically.
        </p>
        <RelationPicker tree={tree} subjectId={currentPersonId} rows={rows} onChange={(r) => { setRows(r); setError(''); }} />
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={valid.length === 0}>
            Link {valid.length > 1 ? `${valid.length} relationships` : 'relationship'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
