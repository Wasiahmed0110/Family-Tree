'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Input } from './ui/input';
import { Select } from './ui/select';
import { Person, BLOOD_GROUPS, MARITAL_STATUSES } from '@/lib/types';
import { computeGenerations } from '@/lib/treeUtils';

interface SearchBarProps {
  people: Record<string, Person>;
  /** Called with the matching ids, or null when no filter is active. */
  onResultsChange: (matches: Set<string> | null) => void;
  className?: string;
}

type AttrKey = 'bloodGroup' | 'maritalStatus' | 'occupation' | 'education' | 'country' | 'city';
const ATTR_FIELDS: { key: AttrKey; label: string; options?: string[]; exact?: boolean }[] = [
  { key: 'bloodGroup', label: 'Blood group', options: BLOOD_GROUPS, exact: true },
  { key: 'maritalStatus', label: 'Marital status', options: MARITAL_STATUSES, exact: true },
  { key: 'occupation', label: 'Job / occupation' },
  { key: 'education', label: 'Education' },
  { key: 'country', label: 'Country' },
  { key: 'city', label: 'City' },
];
const EMPTY_ATTRS: Record<AttrKey, string> = { bloodGroup: '', maritalStatus: '', occupation: '', education: '', country: '', city: '' };

export function SearchBar({ people, onResultsChange, className = '' }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [generation, setGeneration] = useState('all');
  const [status, setStatus] = useState<'all' | 'alive' | 'deceased'>('all');

  const generations = useMemo(() => computeGenerations(people), [people]);
  const maxGen = useMemo(() => Math.max(0, ...Object.values(generations)), [generations]);
  const [showFilters, setShowFilters] = useState(false);
  const [attrs, setAttrs] = useState<Record<AttrKey, string>>(EMPTY_ATTRS);
  const attrCount = ATTR_FIELDS.filter((f) => attrs[f.key].trim()).length;
  const active = query.trim() !== '' || generation !== 'all' || status !== 'all' || attrCount > 0;
  /** Existing values per text field, offered as suggestions. */
  const suggestions = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const f of ATTR_FIELDS) out[f.key] = Array.from(new Set(Object.values(people).map((p) => p[f.key]).filter(Boolean) as string[])).sort();
    return out;
  }, [people]);

  // Recompute whenever filters OR the data change, so results never go stale
  useEffect(() => {
    if (!active) {
      onResultsChange(null);
      return;
    }
    const q = query.trim().toLowerCase();
    const matches = new Set<string>();
    for (const id of Object.keys(people)) {
      const p = people[id];
      if (q && !p.name.toLowerCase().includes(q)) continue;
      if (generation !== 'all' && String(generations[id]) !== generation) continue;
      if (status === 'alive' && p.deathDate) continue;
      if (status === 'deceased' && !p.deathDate) continue;
      // every attribute filter that is set must match (AND), e.g. blood group + city together
      if (!ATTR_FIELDS.every((f) => {
        const want = attrs[f.key].trim().toLowerCase();
        if (!want) return true;
        const have = (p[f.key] ?? '').toLowerCase();
        return f.exact ? have === want : have.includes(want);
      })) continue;
      matches.add(id);
    }
    onResultsChange(matches);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, generation, status, attrs, people, generations, active]);

  return (
    <div className={`flex min-w-0 flex-1 flex-wrap items-center gap-2 ${className}`}>
      <div className="relative min-w-[150px] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name..." className="pl-8" aria-label="Search by name" />
      </div>
      <Select value={generation} onChange={(e) => setGeneration(e.target.value)} className="w-auto min-w-[120px]" aria-label="Filter by generation">
        <option value="all">All generations</option>
        {Array.from({ length: maxGen + 1 }, (_, i) => (
          <option key={i} value={String(i)}>
            Generation {i + 1}
          </option>
        ))}
      </Select>
      <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-auto min-w-[100px]" aria-label="Filter by living status">
        <option value="all">Living + deceased</option>
        <option value="alive">Living</option>
        <option value="deceased">Deceased</option>
      </Select>
      <button
        type="button"
        onClick={() => setShowFilters((v) => !v)}
        aria-expanded={showFilters}
        aria-label="More filters"
        className={`flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors hover:bg-accent ${attrCount ? 'border-primary text-primary' : 'border-input'}`}
      >
        <SlidersHorizontal className="h-4 w-4" /> Filters{attrCount > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{attrCount}</span>}
      </button>
      {active && (
        <button
          onClick={() => {
            setQuery('');
            setGeneration('all');
            setStatus('all');
            setAttrs(EMPTY_ATTRS);
          }}
          className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent"
        >
          <X className="h-3.5 w-3.5" /> Clear
        </button>
      )}
      {showFilters && (
        <div className="grid w-full grid-cols-2 gap-2 rounded-xl border border-border bg-card/60 p-3 sm:grid-cols-3 lg:grid-cols-6" data-testid="filter-panel">
          {ATTR_FIELDS.map((f) => (
            <label key={f.key} className="space-y-1 text-xs text-muted-foreground">
              {f.label}
              {f.options ? (
                <Select value={attrs[f.key]} onChange={(e) => setAttrs({ ...attrs, [f.key]: e.target.value })} aria-label={`Filter by ${f.label}`} className="h-9 text-foreground">
                  <option value="">Any</option>
                  {f.options.map((o) => <option key={o}>{o}</option>)}
                </Select>
              ) : (
                <>
                  <Input value={attrs[f.key]} onChange={(e) => setAttrs({ ...attrs, [f.key]: e.target.value })} list={`dl-${f.key}`} placeholder="Any" aria-label={`Filter by ${f.label}`} className="h-9 text-foreground" />
                  <datalist id={`dl-${f.key}`}>{suggestions[f.key].map((v) => <option key={v} value={v} />)}</datalist>
                </>
              )}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
