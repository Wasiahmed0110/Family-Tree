import { ActivityEntry, FamilyTreeData, Person } from './types';

const MAX_ENTRIES = 500;

/** Add an entry (newest first) to the tree's audit log. */
export function logActivity(
  tree: FamilyTreeData,
  by: string,
  action: ActivityEntry['action'],
  target: string,
  detail?: string
): FamilyTreeData {
  const entry: ActivityEntry = {
    id: Math.random().toString(36).slice(2) + Date.now().toString(36),
    at: new Date().toISOString(),
    by,
    action,
    target,
    ...(detail ? { detail } : {}),
  };
  return { ...tree, activity: [entry, ...(tree.activity ?? [])].slice(0, MAX_ENTRIES) };
}

/** Who is acting: the member whose email matches the login, else the email itself. */
export function actorName(tree: FamilyTreeData, email?: string | null): string {
  const e = (email ?? '').toLowerCase();
  const me = Object.values(tree.people).find((p) => p.email === e);
  return me?.name || e || 'Someone';
}

const LABELS: Record<string, string> = {
  name: 'name', gender: 'gender', birthDate: 'birth date', deathDate: 'death date', photo: 'photo', notes: 'notes',
  phone: 'phone', email: 'email', whatsapp: 'WhatsApp', maritalStatus: 'marital status', education: 'education',
  occupation: 'job', country: 'country', city: 'city', bloodGroup: 'blood group',
};

/** Human-readable list of the profile fields that differ, e.g. "phone, city". */
export function changedFields(a: Person, b: Person): string {
  return Object.keys(LABELS)
    .filter((k) => (a as unknown as Record<string, unknown>)[k] !== (b as unknown as Record<string, unknown>)[k])
    .map((k) => LABELS[k])
    .join(', ');
}
