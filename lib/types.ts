export type Gender = 'male' | 'female';

export interface Person {
  id: string;
  name: string;
  gender: Gender;
  birthDate?: string; // ISO date string YYYY-MM-DD
  deathDate?: string; // ISO date string YYYY-MM-DD, optional
  photo?: string; // URL
  parents: string[];
  spouses: string[];
  children: string[];
  siblings: string[];
  notes?: string; // short family history note
  phone?: string; // required for new members
  email?: string; // optional; lets the Creator make this member an Admin
  whatsapp?: string;
  maritalStatus?: string;
  education?: string;
  occupation?: string;
  country?: string;
  city?: string;
  bloodGroup?: string;
}

/** Optional text profile fields (kept in one list so forms, storage and display stay in sync). */
export const EXTRA_FIELDS = ['whatsapp', 'maritalStatus', 'education', 'occupation', 'country', 'city', 'bloodGroup'] as const;
export type ExtraField = (typeof EXTRA_FIELDS)[number];
export const MARITAL_STATUSES = ['Single', 'Married', 'Divorced', 'Widowed'];
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export interface ActivityEntry {
  id: string;
  at: string; // ISO timestamp
  by: string; // who did it (name or email)
  action: 'added' | 'edited' | 'deleted' | 'linked' | 'made admin' | 'removed admin';
  target: string; // member name
  detail?: string;
}

export interface FamilyTreeData {
  /** Newest first, capped. */
  activity?: ActivityEntry[];
  people: Record<string, Person>;
  rootId?: string;
  /** Id of the member who is the Creator (account owner). Set once; Admins cannot change it. */
  creatorId?: string;
  updatedAt: string;
}

export type RelationType = 'parent' | 'child' | 'spouse' | 'sibling';

export interface PersonFormValues {
  name: string;
  gender: Gender;
  birthDate: string;
  deathDate: string;
  photo: string;
  notes: string;
  phone: string;
  email: string;
  whatsapp: string;
  maritalStatus: string;
  education: string;
  occupation: string;
  country: string;
  city: string;
  bloodGroup: string;
}

export interface PendingLink {
  relation: RelationType;
  personId: string;
}

/** One link between a member and another existing person. `personId` is "" until chosen. */
export interface RelationLink {
  relation: RelationType;
  personId: string;
}
