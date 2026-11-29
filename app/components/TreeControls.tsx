'use client';

import { Button } from './ui/button';
import { ZoomIn, ZoomOut, Maximize2, LocateFixed, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';

interface TreeControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onCenterSelected: () => void;
  onPan: (dx: number, dy: number) => void;
}

export function TreeControls({ onZoomIn, onZoomOut, onFit, onCenterSelected, onPan }: TreeControlsProps) {
  const STEP = 120;
  return (
    <>
      {/* Zoom / fit controls */}
      <div className="absolute bottom-4 right-4 z-10 flex flex-col gap-1.5 rounded-lg border border-border bg-card/95 p-1.5 shadow-lg backdrop-blur">
        <Button variant="ghost" size="icon" onClick={onZoomIn} aria-label="Zoom in">
          <ZoomIn className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={onZoomOut} aria-label="Zoom out">
          <ZoomOut className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={onFit} aria-label="Fit tree to screen">
          <Maximize2 className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={onCenterSelected} aria-label="Center on selected member">
          <LocateFixed className="h-4 w-4" />
        </Button>
      </div>

      {/* Directional pan pad (handy on small screens) */}
      <div className="absolute bottom-4 left-4 z-10 grid grid-cols-3 gap-1 rounded-lg border border-border bg-card/95 p-1.5 shadow-lg backdrop-blur">
        <span />
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onPan(0, STEP)} aria-label="Pan up">
          <ArrowUp className="h-4 w-4" />
        </Button>
        <span />
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onPan(STEP, 0)} aria-label="Pan left">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <span />
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onPan(-STEP, 0)} aria-label="Pan right">
          <ArrowRight className="h-4 w-4" />
        </Button>
        <span />
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => onPan(0, -STEP)} aria-label="Pan down">
          <ArrowDown className="h-4 w-4" />
        </Button>
        <span />
      </div>
    </>
  );
}
