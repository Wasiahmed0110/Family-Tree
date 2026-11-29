'use client';

import { Person } from '@/lib/types';
import { ChevronDown, ChevronUp, Crown, ShieldCheck, User } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MemberCardProps {
  person: Person;
  width: number;
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  hasChildren: boolean;
  isCollapsed: boolean;
  onSelect: () => void;
  onToggleCollapse: (e: React.MouseEvent) => void;
  role?: 'creator' | 'admin';
  /** e.g. "Father-in-law", from the selected member's point of view */
  relationLabel?: string;
  relationColor?: string;
}

function yearOf(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? '' : String(d.getUTCFullYear());
}

export function MemberCard({
  person,
  width,
  isSelected,
  isHighlighted,
  isDimmed,
  hasChildren,
  isCollapsed,
  onSelect,
  onToggleCollapse,
  role,
  relationLabel,
  relationColor,
}: MemberCardProps) {
  const birthYear = yearOf(person.birthDate);
  const deathYear = yearOf(person.deathDate);
  const isDeceased = Boolean(person.deathDate);
  let years = '';
  if (birthYear) years = `${birthYear} – ${isDeceased ? deathYear || '?' : 'Present'}`;
  else if (deathYear) years = `– ${deathYear}`;

  return (
    <div
      onClick={onSelect}
      className={cn(
        'group relative flex h-full w-full cursor-pointer select-none items-center gap-2.5 rounded-2xl border-2 bg-card px-3 py-2 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg',
        person.gender === 'male' ? 'border-male/40' : 'border-female/40',
        isSelected && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
        isHighlighted && 'ring-2 ring-amber-400 ring-offset-2 ring-offset-background',
        isDimmed && 'opacity-35'
      )}
      style={{ width }}
    >
      <div
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-white',
          person.gender === 'male' ? 'bg-male' : 'bg-female',
          isDeceased && 'opacity-60 grayscale'
        )}
      >
        {person.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={person.photo} alt={person.name} className="h-full w-full object-cover" crossOrigin="anonymous" />
        ) : (
          <User className="h-5 w-5" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn('flex items-center gap-1 truncate text-sm font-semibold text-foreground', isDeceased && 'text-muted-foreground')}>
          <span className="truncate">{person.name}</span>
          {role === 'creator' && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="Creator" />}
          {role === 'admin' && <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-sky-500" aria-label="Admin" />}
        </p>
        {relationLabel && (
          <p className="truncate text-[11px] font-medium" data-relation-label style={{ color: relationColor }}>
            {relationLabel}
          </p>
        )}
        {!relationLabel && (years || person.occupation) && (
          <p className="truncate text-xs text-muted-foreground">{[person.occupation, years].filter(Boolean).join(' · ')}</p>
        )}
      </div>
      {hasChildren && (
        <button
          onClick={onToggleCollapse}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted-foreground hover:bg-accent"
          aria-label={isCollapsed ? 'Expand children' : 'Collapse children'}
        >
          {isCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
}
