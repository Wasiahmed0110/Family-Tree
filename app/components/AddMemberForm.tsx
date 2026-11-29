'use client';

import { MemberFormDialog } from './MemberFormDialog';
import type { FoundProfile } from '@/lib/profileLookup';
import { FamilyTreeData, PersonFormValues } from '@/lib/types';
import { RelationRow } from '@/lib/relationEngine';

interface AddMemberFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tree: FamilyTreeData;
  onCreate: (values: PersonFormValues, rows: RelationRow[]) => void;
  title?: string;
  description?: string;
  initialValues?: Partial<PersonFormValues>;
  /** Hide relationship linking (e.g. when adding the very first member). */
  hideRelations?: boolean;
  onLookupEmail?: (email: string) => Promise<FoundProfile | null>;
  selfId?: string;
}

/** Form for adding a new person, optionally linking them to any number of existing people. */
export function AddMemberForm({ open, onOpenChange, tree, onCreate, title, description, initialValues, hideRelations, onLookupEmail, selfId }: AddMemberFormProps) {
  return (
    <MemberFormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title ?? 'Add family member'}
      description={description}
      submitLabel="Add member"
      initialValues={initialValues}
      tree={hideRelations ? undefined : tree}
      onLookupEmail={onLookupEmail}
      selfId={selfId}
      onSubmit={onCreate}
    />
  );
}
