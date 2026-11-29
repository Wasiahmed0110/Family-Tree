'use client';

import { useMemo } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from './ui/button';
import { Select } from './ui/select';
import { Label } from './ui/label';
import { FamilyTreeData } from '@/lib/types';
import { RELATION_STYLES } from '@/lib/relations';
import {
  PICKER_CATEGORIES,
  PickerCategory,
  RelationRow,
  applyRelation,
  applyRelationRows,
  emptyRow,
  findAnchors,
  relationLabelFor,
  specByKey,
  specsInCategory,
} from '@/lib/relationEngine';
import { cn } from '@/lib/utils';

interface RelationPickerProps {
  /** The tree INCLUDING the person being edited (for a new member, a draft copy of them). */
  tree: FamilyTreeData;
  subjectId: string;
  rows: RelationRow[];
  onChange: (rows: RelationRow[]) => void;
}

const STEP_WORD = { parent: 'parent', child: 'child', sibling: 'sibling', spouse: 'spouse' } as const;

/**
 * Two-step relationship picker:  1) choose a group (same colours as the tree lines),
 * 2) choose the exact relationship inside it, 3) choose the person.
 * The engine then works out which direct links to store.
 */
export function RelationPicker({ tree, subjectId, rows, onChange }: RelationPickerProps) {
  const subject = tree.people[subjectId];

  // Each row is checked against the tree as it will look after the rows above it
  const sims = useMemo(() => rows.map((_, i) => applyRelationRows(tree, subjectId, rows.slice(0, i)).tree), [rows, tree, subjectId]);

  const people = useMemo(
    () =>
      Object.values(tree.people)
        .filter((p) => p.id !== subjectId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [tree.people, subjectId]
  );

  const update = (i: number, patch: Partial<RelationRow>) => onChange(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  if (people.length === 0) {
    return <p className="text-xs text-muted-foreground">Add at least one more member to link relationships.</p>;
  }

  return (
    <div className="space-y-3">
      <Label>Relationships</Label>
      {rows.length === 0 && <p className="text-xs text-muted-foreground">No relationships yet. Add as many as you need.</p>}

      {rows.map((row, i) => {
        const spec = specByKey(row.relation);
        const sim = sims[i];
        const other = tree.people[row.personId];
        const anchors = spec ? findAnchors(sim.people, subjectId, spec).filter((a) => a.id !== row.personId) : [];
        const result = spec && row.personId ? applyRelation(sim, subjectId, row.personId, spec.key, row.anchorKey) : null;
        const anchor = anchors.length === 1 ? anchors[0] : anchors.find((a) => a.key === row.anchorKey);
        const showError = result?.error && !(result.needsAnchor && !row.anchorKey);

        return (
          <div key={i} className="space-y-2.5 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-muted-foreground">Relationship {i + 1}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => onChange(rows.filter((_, idx) => idx !== i))}
                aria-label={`Remove relationship ${i + 1}`}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Step 1: group */}
            <div>
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">1. Group</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Group for relationship ${i + 1}`}>
                {PICKER_CATEGORIES.map((cat) => {
                  const style = RELATION_STYLES[cat];
                  const selected = row.category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      data-category={cat}
                      aria-pressed={selected}
                      onClick={() => update(i, { category: cat, relation: '', anchorKey: '' })}
                      className={cn(
                        'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                        selected ? 'text-foreground' : 'border-border text-muted-foreground hover:bg-accent'
                      )}
                      style={selected ? { borderColor: style.color, background: `color-mix(in srgb, ${style.color} 14%, transparent)` } : undefined}
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: style.color }} />
                      {style.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: exact relationship */}
            {row.category && (
              <div>
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">2. Relationship</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Relationship type ${i + 1}`}>
                  {specsInCategory(row.category as PickerCategory).map((s) => {
                    const selected = row.relation === s.key;
                    const color = RELATION_STYLES[s.category].color;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        data-relation={s.key}
                        aria-pressed={selected}
                        onClick={() => {
                          const stillOk = !s.gender || !other || other.gender === s.gender;
                          update(i, { relation: s.key, anchorKey: '', personId: stillOk ? row.personId : '' });
                        }}
                        className={cn(
                          'rounded-md border px-2.5 py-1 text-xs transition-colors',
                          selected ? 'font-semibold text-foreground' : 'border-border text-muted-foreground hover:bg-accent'
                        )}
                        style={selected ? { borderColor: color, background: `color-mix(in srgb, ${color} 14%, transparent)` } : undefined}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 3: person */}
            {spec && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  3. Who is the {spec.label}{subject ? ` of ${subject.name || 'this person'}` : ''}?
                </p>
                <Select
                  value={row.personId}
                  onChange={(e) => update(i, { personId: e.target.value, anchorKey: '' })}
                  aria-label={`Person for relationship ${i + 1}`}
                >
                  <option value="">Select person…</option>
                  {people.map((p) => {
                    const blocked = spec.gender && p.gender !== spec.gender;
                    return (
                      <option key={p.id} value={p.id} disabled={Boolean(blocked)}>
                        {p.name}
                        {blocked ? ` (${p.gender})` : ''}
                      </option>
                    );
                  })}
                </Select>

                {/* Which existing person does this go through? (only when it matters) */}
                {row.personId && anchors.length > 1 && (
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Which side or person is this through?</p>
                    <Select
                      value={row.anchorKey}
                      onChange={(e) => update(i, { anchorKey: e.target.value })}
                      aria-label={`Through whom for relationship ${i + 1}`}
                    >
                      <option value="">Choose…</option>
                      {anchors.map((a) => {
                        const label = relationLabelFor(sim.people, subjectId, a.id);
                        return (
                          <option key={a.key} value={a.key}>
                            {sim.people[a.id]?.name}
                            {label ? ` (${label})` : ''}
                          </option>
                        );
                      })}
                    </Select>
                  </div>
                )}

                {/* Plain-language preview of what will be saved, or why it can't be */}
                {showError ? (
                  <p className="text-xs text-destructive" role="alert">
                    {result?.error}
                  </p>
                ) : (
                  other &&
                  anchor && (
                    <p className="text-xs text-muted-foreground">
                      {other.name} will be saved as the {STEP_WORD[anchor.step]} of{' '}
                      {anchor.id === subjectId ? subject?.name || 'this person' : sim.people[anchor.id]?.name}.
                      {anchor.id !== subjectId && ' Everything else is worked out automatically.'}
                    </p>
                  )
                )}
              </div>
            )}
          </div>
        );
      })}

      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, emptyRow()])}>
        <Plus className="h-4 w-4" /> Add {rows.length === 0 ? 'a' : 'another'} relationship
      </Button>
    </div>
  );
}

/** First error among complete rows, for blocking a submit. */
export function firstRowError(tree: FamilyTreeData, subjectId: string, rows: RelationRow[]): string | null {
  const { errors } = applyRelationRows(tree, subjectId, rows);
  const i = errors.findIndex((e) => e !== null);
  return i === -1 ? null : `Relationship ${i + 1}: ${errors[i]}`;
}
