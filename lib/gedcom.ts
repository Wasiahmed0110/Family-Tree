import { v4 as uuidv4 } from 'uuid';
import { FamilyTreeData, Person } from './types';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function gedcomDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Export to a simplified GEDCOM 5.5.1 file. */
export function exportGedcom(tree: FamilyTreeData): string {
  const people = Object.values(tree.people);
  const idMap: Record<string, string> = {};
  people.forEach((p, i) => {
    idMap[p.id] = `@I${i + 1}@`;
  });

  const lines: string[] = ['0 HEAD', '1 SOUR FamilyTreeApp', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8'];

  type Fam = { husb?: string; wife?: string; children: Set<string> };
  const famMap = new Map<string, Fam>();
  const keyFor = (a?: string, b?: string) => [a, b].filter(Boolean).sort().join('|');

  const seen = new Set<string>();
  for (const p of people) {
    for (const sid of p.spouses) {
      const key = [p.id, sid].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const spouse = tree.people[sid];
      if (!spouse) continue;
      const [husb, wife] =
        p.gender === 'male' || spouse.gender === 'female' ? [p.id, sid] : [sid, p.id];
      famMap.set(keyFor(husb, wife), { husb, wife, children: new Set() });
    }
  }

  for (const p of people) {
    const parents = p.parents.filter((x) => tree.people[x]);
    if (parents.length === 0) continue;
    const [pa, pb] = parents;
    const key = keyFor(pa, pb);
    if (!famMap.has(key)) {
      const a = tree.people[pa];
      const b = pb ? tree.people[pb] : undefined;
      const aIsWife = a.gender === 'female';
      famMap.set(key, {
        husb: aIsWife ? pb : pa,
        wife: aIsWife ? pa : pb,
        children: new Set(),
      });
      void b;
    }
    famMap.get(key)!.children.add(p.id);
  }

  const famIds = new Map<string, string>();
  let n = 0;
  famMap.forEach((_, key) => famIds.set(key, `@F${++n}@`));

  for (const p of people) {
    lines.push(`0 ${idMap[p.id]} INDI`, `1 NAME ${p.name}`, `1 SEX ${p.gender === 'male' ? 'M' : 'F'}`);
    if (p.birthDate) lines.push('1 BIRT', `2 DATE ${gedcomDate(p.birthDate)}`);
    if (p.deathDate) lines.push('1 DEAT', `2 DATE ${gedcomDate(p.deathDate)}`);
    if (p.phone) lines.push(`1 PHON ${p.phone}`);
    if (p.email) lines.push(`1 EMAIL ${p.email}`);
    if (p.notes) lines.push(`1 NOTE ${p.notes.replace(/\r?\n/g, ' ')}`);
    famMap.forEach((fam, key) => {
      if (fam.husb === p.id || fam.wife === p.id) lines.push(`1 FAMS ${famIds.get(key)}`);
      if (fam.children.has(p.id)) lines.push(`1 FAMC ${famIds.get(key)}`);
    });
  }

  famMap.forEach((fam, key) => {
    lines.push(`0 ${famIds.get(key)} FAM`);
    if (fam.husb && idMap[fam.husb]) lines.push(`1 HUSB ${idMap[fam.husb]}`);
    if (fam.wife && idMap[fam.wife]) lines.push(`1 WIFE ${idMap[fam.wife]}`);
    fam.children.forEach((cid) => idMap[cid] && lines.push(`1 CHIL ${idMap[cid]}`));
  });

  lines.push('0 TRLR');
  return lines.join('\n');
}

function parseGedcomDate(value: string): string | undefined {
  const months: Record<string, string> = {};
  MONTHS.forEach((m, i) => (months[m] = String(i + 1).padStart(2, '0')));
  // Strip qualifiers like ABT / BEF / AFT
  const parts = value.trim().replace(/^(ABT|BEF|AFT|EST|CAL)\s+/i, '').split(/\s+/);
  if (parts.length === 3) {
    const mm = months[parts[1].toUpperCase()];
    if (mm && /^\d{4}$/.test(parts[2])) return `${parts[2]}-${mm}-${parts[0].padStart(2, '0')}`;
  } else if (parts.length === 2) {
    const mm = months[parts[0].toUpperCase()];
    if (mm && /^\d{4}$/.test(parts[1])) return `${parts[1]}-${mm}-01`;
  } else if (parts.length === 1 && /^\d{4}$/.test(parts[0])) {
    return `${parts[0]}-01-01`;
  }
  return undefined;
}

/** Import a GEDCOM file (INDI: NAME/SEX/BIRT/DEAT/NOTE, FAM: HUSB/WIFE/CHIL). */
export function importGedcom(content: string): FamilyTreeData {
  const rawLines = content.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());

  type RawIndi = { id: string; name?: string; sex?: string; birt?: string; deat?: string; note?: string; phone?: string; email?: string };
  type RawFam = { id: string; husb?: string; wife?: string; chil: string[] };
  const indis = new Map<string, RawIndi>();
  const fams = new Map<string, RawFam>();

  let curIndi: RawIndi | null = null;
  let curFam: RawFam | null = null;
  let ctx: 'BIRT' | 'DEAT' | null = null;

  for (const line of rawLines) {
    const m = line.match(/^(\d+)\s+(@[^@]+@\s+)?(\w+)\s?(.*)$/);
    if (!m) continue;
    const level = parseInt(m[1], 10);
    const xref = m[2]?.trim();
    const tag = m[3];
    const value = m[4].trim();

    if (level === 0) {
      curIndi = null;
      curFam = null;
      ctx = null;
      if (tag === 'INDI' && xref) {
        curIndi = { id: xref };
        indis.set(xref, curIndi);
      } else if (tag === 'FAM' && xref) {
        curFam = { id: xref, chil: [] };
        fams.set(xref, curFam);
      }
      continue;
    }

    if (curIndi) {
      if (level === 1) {
        ctx = null;
        if (tag === 'NAME') curIndi.name = value.replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
        else if (tag === 'SEX') curIndi.sex = value;
        else if (tag === 'BIRT') ctx = 'BIRT';
        else if (tag === 'DEAT') ctx = 'DEAT';
        else if (tag === 'NOTE') curIndi.note = value;
        else if (tag === 'PHON') curIndi.phone = value;
        else if (tag === 'EMAIL') curIndi.email = value.toLowerCase();
      } else if (level === 2 && tag === 'DATE') {
        const parsed = parseGedcomDate(value);
        if (ctx === 'BIRT') curIndi.birt = parsed;
        if (ctx === 'DEAT') curIndi.deat = parsed;
      }
    } else if (curFam && level === 1) {
      if (tag === 'HUSB') curFam.husb = value;
      else if (tag === 'WIFE') curFam.wife = value;
      else if (tag === 'CHIL') curFam.chil.push(value);
    }
  }

  const people: Record<string, Person> = {};
  const gedToLocal = new Map<string, string>();

  indis.forEach((indi, gedId) => {
    const id = uuidv4();
    gedToLocal.set(gedId, id);
    people[id] = {
      id,
      name: indi.name || 'Unknown',
      gender: indi.sex === 'F' ? 'female' : 'male',
      birthDate: indi.birt,
      deathDate: indi.deat,
      notes: indi.note,
      phone: indi.phone,
      email: indi.email,
      parents: [],
      spouses: [],
      children: [],
      siblings: [],
    };
  });

  const push = (arr: string[], v: string) => {
    if (!arr.includes(v)) arr.push(v);
  };

  fams.forEach((fam) => {
    const h = fam.husb ? gedToLocal.get(fam.husb) : undefined;
    const w = fam.wife ? gedToLocal.get(fam.wife) : undefined;
    if (h && w) {
      push(people[h].spouses, w);
      push(people[w].spouses, h);
    }
    const kids = fam.chil.map((c) => gedToLocal.get(c)).filter((x): x is string => Boolean(x));
    for (const kid of kids) {
      [h, w].forEach((parent) => {
        if (!parent) return;
        push(people[kid].parents, parent);
        push(people[parent].children, kid);
      });
    }
    for (const a of kids) for (const b of kids) if (a !== b) push(people[a].siblings, b);
  });

  return { people, updatedAt: new Date().toISOString() };
}
