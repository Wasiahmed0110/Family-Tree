'use client';

import { useState } from 'react';
import { ChevronDown, Palette, X } from 'lucide-react';
import { LEGEND_ORDER, RELATION_STYLES, RelationCategory } from '@/lib/relations';
import { cn } from '@/lib/utils';

interface RelationLegendProps {
  /** Name of the selected person, or null when nobody is selected. */
  focusName: string | null;
  /** How many people fall in each category (only meaningful when focusName is set). */
  counts: Partial<Record<RelationCategory, number>>;
  onClearFocus: () => void;
}

function Swatch({ category }: { category: RelationCategory }) {
  const style = RELATION_STYLES[category];
  return (
    <svg width="30" height="8" className="shrink-0" aria-hidden="true">
      <line
        x1="2"
        y1="4"
        x2="28"
        y2="4"
        stroke={style.color}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={style.dash}
      />
    </svg>
  );
}

/** Bottom-right key explaining what each line colour means. */
export function RelationLegend({ focusName, counts, onClearFocus }: RelationLegendProps) {
  // Open by default on larger screens, collapsed to a small chip on phones
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 640);
  const hasFocus = focusName !== null;

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="absolute bottom-4 right-[4.75rem] z-10 flex items-center gap-2 rounded-lg border border-border bg-card/95 px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur hover:bg-accent"
        aria-label="Show line colour legend"
      >
        <Palette className="h-4 w-4" />
        <span className="flex gap-0.5" aria-hidden="true">
          {(['immediate', 'extended', 'cousin', 'distant', 'inlaw'] as RelationCategory[]).map((c) => (
            <span key={c} className="h-3 w-1.5 rounded-sm" style={{ background: RELATION_STYLES[c].color }} />
          ))}
        </span>
        Colours
      </button>
    );
  }

  const rows = LEGEND_ORDER.filter((c) => c !== 'unrelated' || (counts.unrelated ?? 0) > 0);

  return (
    <div
      className="absolute bottom-4 right-[4.75rem] z-10 w-60 max-w-[calc(100vw-13.5rem)] rounded-lg border border-border bg-card/95 p-2.5 shadow-lg backdrop-blur"
      role="region"
      aria-label="Line colour legend"
    >
      <div className="mb-2 flex items-start justify-between gap-1">
        <p className="min-w-0 text-xs font-semibold leading-tight text-foreground">
          {hasFocus ? (
            <>
              <span className="font-normal text-muted-foreground">Relations to </span>
              <span className="break-words">{focusName}</span>
            </>
          ) : (
            'Line colours'
          )}
        </p>
        <div className="flex shrink-0 items-center">
          {hasFocus && (
            <button
              onClick={onClearFocus}
              className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Clear selected person"
              title="Clear selection"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={() => setOpen(false)}
            className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Hide legend"
            title="Hide legend"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!hasFocus && (
        <p className="mb-2 text-[11px] leading-snug text-muted-foreground">
          Tap a person, then close their card. Lines will be coloured by how everyone is related to them.
        </p>
      )}

      <ul className="space-y-1.5">
        {rows.map((cat) => {
          const style = RELATION_STYLES[cat];
          const n = counts[cat] ?? 0;
          return (
            <li
              key={cat}
              data-legend={cat}
              className={cn('flex items-center gap-2', hasFocus && n === 0 && 'opacity-45')}
              title={style.description}
            >
              <Swatch category={cat} />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-xs font-medium text-foreground">{style.label}</p>
                <p className="hidden text-[10px] text-muted-foreground sm:block">{style.description}</p>
              </div>
              {hasFocus && <span className="text-xs tabular-nums text-muted-foreground">{n}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
