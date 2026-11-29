'use client';

import { MemberFormDialog } from './MemberFormDialog';
import type { FoundProfile } from '@/lib/profileLookup';
import { Person, PersonFormValues, EXTRA_FIELDS } from '@/lib/types';

interface EditMemberFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person | null;
  onSave: (values: PersonFormValues) => void;
  requireEmail?: boolean;
  emailLocked?: boolean;
  onLookupEmail?: (email: string) => Promise<FoundProfile | null>;
}

export function EditMemberForm({ open, onOpenChange, person, onSave, requireEmail, emailLocked, onLookupEmail }: EditMemberFormProps) {
  if (!person) return null;
  return (
    <MemberFormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit ${person.name}`}
      submitLabel="Save changes"
      onLookupEmail={onLookupEmail}
      requireEmail={requireEmail}
      emailLocked={emailLocked}
      initialValues={{
        name: person.name,
        gender: person.gender,
        birthDate: person.birthDate || '',
        deathDate: person.deathDate || '',
        photo: person.photo || '',
        notes: person.notes || '',
        phone: person.phone || '',
        email: person.email || '',
        ...Object.fromEntries(EXTRA_FIELDS.map((k) => [k, person[k] || ''])),
      }}
      onSubmit={(v) => onSave(v)}
    />
  );
}
