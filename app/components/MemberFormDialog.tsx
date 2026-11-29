'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogHeader, DialogTitle, DialogClose, DialogFooter } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select } from './ui/select';
import { Textarea } from './ui/textarea';
import { PhotoUpload } from './PhotoUpload';
import { RelationPicker, firstRowError } from './RelationPicker';
import { RelationRow, applyRelationRows, specByKey } from '@/lib/relationEngine';
import type { FoundProfile } from '@/lib/profileLookup';
import { FamilyTreeData, PersonFormValues, MARITAL_STATUSES, BLOOD_GROUPS } from '@/lib/types';

const emptyValues: PersonFormValues = {
  name: '',
  gender: 'male',
  birthDate: '',
  deathDate: '',
  photo: '',
  notes: '',
  phone: '',
  email: '',
  whatsapp: '',
  maritalStatus: '',
  education: '',
  occupation: '',
  country: '',
  city: '',
  bloodGroup: '',
};

const DRAFT_ID = '__draft__';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface MemberFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  initialValues?: Partial<PersonFormValues>;
  onSubmit: (values: PersonFormValues, rows: RelationRow[]) => void;
  submitLabel?: string;
  /** When provided, the form lets the user link the new member to several existing people. */
  tree?: FamilyTreeData;
  /** Email becomes mandatory (used when editing someone who is an Admin). */
  requireEmail?: boolean;
  /** Email cannot be changed (an Admin editing another Admin). */
  emailLocked?: boolean;
  description?: string;
  /** Looks up an existing profile for an email (used to pre-fill the form). */
  onLookupEmail?: (email: string) => Promise<FoundProfile | null>;
  /** The existing member in this tree who is the signed-in user (target of a reciprocal link). */
  selfId?: string;
}

export function MemberFormDialog({
  open,
  onOpenChange,
  title,
  initialValues,
  onSubmit,
  submitLabel = 'Save',
  tree,
  requireEmail,
  emailLocked,
  description,
  onLookupEmail,
  selfId,
}: MemberFormDialogProps) {
  const [values, setValues] = useState<PersonFormValues>({ ...emptyValues, ...initialValues });
  const [rows, setRows] = useState<RelationRow[]>([]);
  const [error, setError] = useState('');
  const [fetched, setFetched] = useState('');
  const [relNote, setRelNote] = useState('');
  const [looking, setLooking] = useState(false);
  const lastLookup = useRef('');

  useEffect(() => {
    if (open) {
      setValues({ ...emptyValues, ...initialValues });
      setRows([]);
      setError('');
      setFetched('');
      setRelNote('');
      lastLookup.current = '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // A stand-in for the new member so the picker can preview relationships before saving
  const draftTree = useMemo<FamilyTreeData | null>(() => {
    if (!tree) return null;
    return {
      ...tree,
      people: {
        ...tree.people,
        [DRAFT_ID]: { id: DRAFT_ID, name: values.name.trim() || 'New member', gender: values.gender, parents: [], spouses: [], children: [], siblings: [] },
      },
    };
  }, [tree, values.name, values.gender]);

  /** When a known email is entered, fill every field the user has not typed yet. */
  async function fetchProfile() {
    const email = values.email.trim().toLowerCase();
    if (!onLookupEmail || emailLocked || !email || lastLookup.current === email) return;
    lastLookup.current = email;
    setLooking(true);
    const found = await onLookupEmail(email);
    setLooking(false);
    if (!found) return setFetched('');
    setValues((prev) => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(found.values)) {
        const key = k as keyof PersonFormValues;
        if (!String(prev[key] ?? '').trim() || (key === 'gender' && !prev.name.trim())) (next as Record<string, string>)[key] = v as string;
      }
      return next;
    });
    setFetched(found.source);
    setRelNote('');
    // Their own tree already links to me: create the matching link here and let the engine derive the rest
    const rel = found.relation;
    if (rel && tree && draftTree && selfId && tree.people[selfId]) {
      const row: RelationRow = { category: rel.category, relation: rel.specKey, personId: selfId, anchorKey: '' };
      const draft = { ...draftTree, people: { ...draftTree.people, [DRAFT_ID]: { ...draftTree.people[DRAFT_ID], gender: found.values.gender ?? draftTree.people[DRAFT_ID].gender } } };
      const res = applyRelationRows(draft, DRAFT_ID, [row]);
      const me = tree.people[selfId].name;
      if (!res.errors[0] || res.needsAnchor[0]) {
        setRows((prev) => (prev.some((r) => r.personId === selfId && r.relation === rel.specKey) ? prev : [...prev.filter((r) => r.relation || r.personId), row]));
        setRelNote(`${rel.fromName}'s tree lists ${me} as their ${rel.label.toLowerCase()}, so that link is added for you.`);
      } else {
        setRelNote(`${rel.fromName}'s tree lists ${me} as their ${rel.label.toLowerCase()}. ${res.errors[0]} Add it manually below.`);
      }
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) {
      setError('Name is required.');
      return;
    }
    if (values.birthDate && values.deathDate && values.deathDate < values.birthDate) {
      setError('Death date cannot be before the birth date.');
      return;
    }
    const phoneDigits = values.phone.replace(/\D/g, '');
    if (phoneDigits.length < 7 || !/^[+\d\s()-]+$/.test(values.phone.trim())) {
      setError('Enter a valid phone number (at least 7 digits).');
      return;
    }
    if (values.whatsapp.trim() && values.whatsapp.replace(/\D/g, '').length < 7) {
      setError('Enter a valid WhatsApp number (at least 7 digits).');
      return;
    }
    const email = values.email.trim();
    if (requireEmail && !email) {
      setError('This member is an Admin, so an email is required.');
      return;
    }
    if (email && !EMAIL_RE.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (tree) {
      const relErr = firstRowError(draftTree!, DRAFT_ID, rows);
      if (relErr) {
        setError(relErr);
        return;
      }
    }
    onSubmit(values, rows.filter((r) => r.relation && r.personId));
    onOpenChange(false);
  }

  const set = <K extends keyof PersonFormValues>(key: K, v: PersonFormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogClose onClose={() => onOpenChange(false)} />
      </DialogHeader>
      {description && <p className="mb-3 text-sm text-muted-foreground">{description}</p>}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name">Full name *</Label>
          <Input id="name" value={values.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Fatima Ahmed" autoFocus />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gender">Gender</Label>
          <Select id="gender" value={values.gender} onChange={(e) => set('gender', e.target.value as 'male' | 'female')}>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone number *</Label>
            <Input id="phone" type="tel" inputMode="tel" value={values.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+92 300 1234567" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email{requireEmail ? ' *' : ' (optional)'}</Label>
            <Input id="email" type="email" value={values.email} onChange={(e) => set('email', e.target.value)} onBlur={fetchProfile} placeholder="name@example.com" disabled={emailLocked} />
            {looking && <p className="text-xs text-muted-foreground">Looking up profile…</p>}
            {relNote && !looking && <p className="text-xs text-sky-600 dark:text-sky-400" role="status" data-testid="reciprocal-note">{relNote}</p>}
            {fetched && !looking && <p className="text-xs text-emerald-600 dark:text-emerald-400" role="status">Details filled from {fetched}. You can still edit them.</p>}
          </div>
        </div>
        {emailLocked && <p className="-mt-2 text-xs text-muted-foreground">Only the Creator can change an Admin&apos;s email.</p>}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="whatsapp">WhatsApp number</Label>
            <Input id="whatsapp" type="tel" inputMode="tel" value={values.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} placeholder="Same as phone or different" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="maritalStatus">Marital status</Label>
            <Select id="maritalStatus" value={values.maritalStatus} onChange={(e) => set('maritalStatus', e.target.value)}>
              <option value="">Not set</option>
              {MARITAL_STATUSES.map((m) => <option key={m}>{m}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="education">Education</Label>
            <Input id="education" value={values.education} onChange={(e) => set('education', e.target.value)} placeholder="e.g. MBA" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="occupation">Job / occupation</Label>
            <Input id="occupation" value={values.occupation} onChange={(e) => set('occupation', e.target.value)} placeholder="e.g. Engineer" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="country">Country</Label>
            <Input id="country" value={values.country} onChange={(e) => set('country', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="city">City</Label>
            <Input id="city" value={values.city} onChange={(e) => set('city', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bloodGroup">Blood group</Label>
            <Select id="bloodGroup" value={values.bloodGroup} onChange={(e) => set('bloodGroup', e.target.value)}>
              <option value="">Not set</option>
              {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Photo</Label>
          <PhotoUpload value={values.photo} onChange={(url) => set('photo', url)} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="birthDate">Birth date</Label>
            <Input id="birthDate" type="date" value={values.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="deathDate">Death date (optional)</Label>
            <Input id="deathDate" type="date" value={values.deathDate} onChange={(e) => set('deathDate', e.target.value)} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="notes">Family history notes</Label>
          <Textarea id="notes" value={values.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Short notes, stories, or history about this person..." rows={3} />
        </div>

        {draftTree && <RelationPicker tree={draftTree} subjectId={DRAFT_ID} rows={rows} onChange={setRows} />}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit">{submitLabel}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
