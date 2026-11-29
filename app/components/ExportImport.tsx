'use client';

import { useRef, useState } from 'react';
import { Download, Upload, FileText, ChevronDown } from 'lucide-react';
import { Button } from './ui/button';
import { FamilyTreeData } from '@/lib/types';
import { exportGedcom, importGedcom } from '@/lib/gedcom';

interface ExportImportProps {
  tree: FamilyTreeData;
  onImport: (tree: FamilyTreeData) => void;
  /** Only the Creator may replace the whole tree. */
  canImport?: boolean;
  /** Container that holds the tree <svg>, used for PDF export. */
  treeContainerRef: React.RefObject<HTMLElement>;
}

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function isValidTree(x: unknown): x is FamilyTreeData {
  if (!x || typeof x !== 'object') return false;
  const people = (x as FamilyTreeData).people;
  if (!people || typeof people !== 'object') return false;
  return Object.values(people).every(
    (p) =>
      p &&
      typeof p.id === 'string' &&
      typeof p.name === 'string' &&
      Array.isArray(p.parents) &&
      Array.isArray(p.spouses) &&
      Array.isArray(p.children) &&
      Array.isArray(p.siblings)
  );
}

export function ExportImport({ tree, onImport, treeContainerRef, canImport = true }: ExportImportProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const gedcomInputRef = useRef<HTMLInputElement | null>(null);

  function readFile(e: React.ChangeEvent<HTMLInputElement>, handler: (text: string) => void) {
    const file = e.target.files?.[0];
    e.target.value = '';
    setOpen(false);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => handler(String(reader.result));
    reader.readAsText(file);
  }

  function confirmReplace(): boolean {
    return Object.keys(tree.people).length === 0 || window.confirm('Importing will replace your current tree. Continue?');
  }

  async function exportPdf() {
    const container = treeContainerRef.current;
    if (!container) return;
    setBusy(true);
    setOpen(false);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
      const canvas = await html2canvas(container, {
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        scale: 2,
        useCORS: true,
        // hide on-screen controls in the capture
        ignoreElements: (el) => el.hasAttribute('data-no-export'),
      });
      const img = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: canvas.width >= canvas.height ? 'l' : 'p',
        unit: 'px',
        format: [canvas.width, canvas.height],
      });
      pdf.addImage(img, 'PNG', 0, 0, canvas.width, canvas.height);
      pdf.save('family-tree.pdf');
    } catch (err) {
      console.error(err);
      alert('Could not export the PDF. Try again once the tree has fully loaded.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <Button variant="outline" size="sm" onClick={() => setOpen((o) => !o)} disabled={busy} aria-label="Backup, export and import">
        <Download className="h-4 w-4" />
        <span className="hidden md:inline">{busy ? 'Exporting…' : 'Backup'}</span>
        <ChevronDown className="h-3.5 w-3.5" />
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1.5 w-56 overflow-hidden rounded-md border border-border bg-card shadow-lg animate-fade-in">
            <MenuItem
              icon={<Download className="h-4 w-4" />}
              label="Export JSON"
              onClick={() => {
                downloadFile(JSON.stringify(tree, null, 2), 'family-tree.json', 'application/json');
                setOpen(false);
              }}
            />
            {canImport && <MenuItem icon={<Upload className="h-4 w-4" />} label="Import JSON" onClick={() => jsonInputRef.current?.click()} />}
            <div className="my-1 border-t border-border" />
            <MenuItem
              icon={<Download className="h-4 w-4" />}
              label="Export GEDCOM"
              onClick={() => {
                downloadFile(exportGedcom(tree), 'family-tree.ged', 'text/plain');
                setOpen(false);
              }}
            />
            {canImport && <MenuItem icon={<Upload className="h-4 w-4" />} label="Import GEDCOM" onClick={() => gedcomInputRef.current?.click()} />}
            <div className="my-1 border-t border-border" />
            <MenuItem icon={<FileText className="h-4 w-4" />} label="Export as PDF" onClick={exportPdf} />
          </div>
        </>
      )}
      <input
        ref={jsonInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) =>
          readFile(e, (text) => {
            try {
              const parsed = JSON.parse(text);
              if (!isValidTree(parsed)) throw new Error('bad format');
              if (confirmReplace()) onImport({ ...parsed, updatedAt: new Date().toISOString() });
            } catch {
              alert('Could not import: this is not a valid family tree JSON file.');
            }
          })
        }
      />
      <input
        ref={gedcomInputRef}
        type="file"
        accept=".ged,.gedcom,text/plain"
        className="hidden"
        onChange={(e) =>
          readFile(e, (text) => {
            try {
              const parsed = importGedcom(text);
              if (Object.keys(parsed.people).length === 0) throw new Error('empty');
              if (confirmReplace()) onImport(parsed);
            } catch {
              alert('Could not import this GEDCOM file. Please check the file format.');
            }
          })
        }
      />
    </div>
  );
}

function MenuItem({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-foreground hover:bg-accent">
      {icon}
      {label}
    </button>
  );
}
