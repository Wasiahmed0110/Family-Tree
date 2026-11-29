'use client';

import { Dialog, DialogHeader, DialogTitle, DialogClose } from './ui/dialog';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Person } from '@/lib/types';
import { Pencil, Trash2, Link2, User, Calendar, Users2, Phone, Mail, Crown, ShieldCheck, ShieldOff, MessageCircle, Heart, GraduationCap, Briefcase, MapPin, Droplet, Eye, FolderTree } from 'lucide-react';

interface PersonDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person | null;
  people: Record<string, Person>;
  onEdit: () => void;
  onDelete: () => void;
  onAddRelationship: () => void;
  onViewPerson: (id: string) => void;
  /** Permissions for the signed-in user */
  canEdit?: boolean;
  canDelete?: boolean;
  canManageAdmins?: boolean;
  isCreatorPerson?: boolean;
  isAdminPerson?: boolean;
  onMakeAdmin?: () => void;
  onRemoveAdmin?: () => void;
  adminMessage?: string;
  appLink?: string;
  /** Another registered user's tree this person owns and we may open (read-only). */
  crossTree?: { label: string; open: () => void };
  viewOnly?: boolean;
}

function Fact({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2">
      <span className="text-muted-foreground">{icon}</span>
      {children}
    </p>
  );
}

function ProfileFacts({ person: p }: { person: Person }) {
  const place = [p.city, p.country].filter(Boolean).join(', ');
  if (!(p.whatsapp || p.maritalStatus || p.education || p.occupation || place || p.bloodGroup)) return null;
  const wa = p.whatsapp?.replace(/\D/g, '');
  return (
    <div className="grid gap-1 text-sm">
      {p.whatsapp && (
        <Fact icon={<MessageCircle className="h-4 w-4" />}>
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">{p.whatsapp}</a>
        </Fact>
      )}
      {p.maritalStatus && <Fact icon={<Heart className="h-4 w-4" />}>{p.maritalStatus}</Fact>}
      {p.education && <Fact icon={<GraduationCap className="h-4 w-4" />}>{p.education}</Fact>}
      {p.occupation && <Fact icon={<Briefcase className="h-4 w-4" />}>{p.occupation}</Fact>}
      {place && <Fact icon={<MapPin className="h-4 w-4" />}>{place}</Fact>}
      {p.bloodGroup && <Fact icon={<Droplet className="h-4 w-4" />}>Blood group {p.bloodGroup}</Fact>}
    </div>
  );
}

function formatDate(dateStr?: string) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

function RelatedList({
  label,
  ids,
  people,
  onViewPerson,
}: {
  label: string;
  ids: string[];
  people: Record<string, Person>;
  onViewPerson: (id: string) => void;
}) {
  const valid = ids.filter((id) => people[id]);
  if (valid.length === 0) return null;
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {valid.map((id) => (
          <button key={id} type="button" onClick={() => onViewPerson(id)}>
            <Badge variant="outline" className="cursor-pointer hover:bg-accent">
              {people[id].name}
            </Badge>
          </button>
        ))}
      </div>
    </div>
  );
}

export function PersonDetailDialog({
  open,
  onOpenChange,
  person,
  people,
  onEdit,
  onDelete,
  onAddRelationship,
  onViewPerson,
  canEdit = true,
  canDelete = true,
  canManageAdmins = false,
  isCreatorPerson = false,
  isAdminPerson = false,
  onMakeAdmin,
  onRemoveAdmin,
  adminMessage,
  appLink,
  crossTree,
  viewOnly,
}: PersonDetailDialogProps) {
  if (!person) return null;
  const birth = formatDate(person.birthDate);
  const death = formatDate(person.deathDate);
  const hasRelations =
    person.parents.length + person.spouses.length + person.children.length + person.siblings.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>Member details</DialogTitle>
        <DialogClose onClose={() => onOpenChange(false)} />
      </DialogHeader>

      <div className="flex items-center gap-4">
        <div
          className={`flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full text-white ${
            person.gender === 'male' ? 'bg-male' : 'bg-female'
          }`}
        >
          {person.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={person.photo} alt={person.name} className="h-full w-full object-cover" />
          ) : (
            <User className="h-8 w-8" />
          )}
        </div>
        <div>
          <p className="text-lg font-semibold text-foreground">{person.name}</p>
          <p className="text-sm capitalize text-muted-foreground">{person.gender}</p>
          {isCreatorPerson && (
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
              <Crown className="h-3 w-3" /> Creator
            </span>
          )}
          {isAdminPerson && (
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-medium text-sky-600 dark:text-sky-400">
              <ShieldCheck className="h-3 w-3" /> Admin
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {(person.phone || person.email) && (
          <div className="space-y-1 text-sm">
            {person.phone && (
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <a href={`tel:${person.phone}`} className="text-primary hover:underline">{person.phone}</a>
              </p>
            )}
            {person.email && (
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <a href={`mailto:${person.email}`} className="break-all text-primary hover:underline">{person.email}</a>
              </p>
            )}
          </div>
        )}
        <ProfileFacts person={person} />
        {(birth || death) && (
          <div className="flex items-start gap-2 text-sm">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div>
              {birth && <p>Born: {birth}</p>}
              {death && <p>Died: {death}</p>}
            </div>
          </div>
        )}

        {person.notes && <div className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm text-foreground">{person.notes}</div>}

        <div className="space-y-3 border-t border-border pt-3">
          <RelatedList label="Parents" ids={person.parents} people={people} onViewPerson={onViewPerson} />
          <RelatedList label="Spouses" ids={person.spouses} people={people} onViewPerson={onViewPerson} />
          <RelatedList label="Children" ids={person.children} people={people} onViewPerson={onViewPerson} />
          <RelatedList label="Siblings" ids={person.siblings} people={people} onViewPerson={onViewPerson} />
          {!hasRelations && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users2 className="h-4 w-4" /> No relationships linked yet.
            </p>
          )}
        </div>
      </div>

      {canManageAdmins && !isCreatorPerson && (
        <div className="mt-4 rounded-md border border-border p-3 text-sm">
          {isAdminPerson ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">This member is an Admin.</span>
              <Button variant="outline" size="sm" onClick={onRemoveAdmin}>
                <ShieldOff className="h-4 w-4" /> Remove Admin
              </Button>
            </div>
          ) : person.email ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Let {person.name} edit this tree.</span>
              <Button size="sm" onClick={onMakeAdmin}>
                <ShieldCheck className="h-4 w-4" /> Make Admin
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground">Add an email to this member (Edit) to make them an Admin.</p>
          )}
          {adminMessage && <p className="mt-2 text-xs text-foreground" role="status">{adminMessage}</p>}
          {isAdminPerson && appLink && (
            <Button variant="ghost" size="sm" className="mt-1 h-7 px-2 text-xs" onClick={() => navigator.clipboard?.writeText(appLink)}>
              Copy app link to share
            </Button>
          )}
        </div>
      )}

      {crossTree && (
        <Button variant="secondary" className="mt-4 w-full" onClick={crossTree.open}>
          <FolderTree className="h-4 w-4" /> View Their Family Tree
        </Button>
      )}
      {viewOnly && <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground"><Eye className="h-3.5 w-3.5" /> View-only access</p>}

      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {canEdit && (
          <Button variant="outline" onClick={onAddRelationship}>
            <Link2 className="h-4 w-4" /> Add relationship
          </Button>
        )}
        {canEdit && (
          <Button variant="outline" onClick={onEdit}>
            <Pencil className="h-4 w-4" /> Edit
          </Button>
        )}
        {canDelete && !isCreatorPerson && (
          <Button variant="destructive" onClick={onDelete}>
            <Trash2 className="h-4 w-4" /> Delete
          </Button>
        )}
      </div>
    </Dialog>
  );
}
