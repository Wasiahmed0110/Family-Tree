'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Trash2, User } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';

export const MAX_PHOTO_BYTES = 3 * 1024 * 1024; // 3 MB
const MAX_DIMENSION = 512; // px, longest side after compression

interface PhotoFieldProps {
  value: string;
  onChange: (value: string) => void;
}

/**
 * Reads an image file (max 3 MB) and shrinks it to a small JPEG data URL so it fits
 * comfortably in localStorage (which is limited to roughly 5 MB for the whole tree).
 */
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas not supported'));
      ctx.fillStyle = '#ffffff'; // flatten transparency for JPEG
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read this image'));
    };
    img.src = url;
  });
}

export function PhotoField({ value, onChange }: PhotoFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isUploaded = value.startsWith('data:');

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, WebP...).');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError(`That photo is ${(file.size / 1024 / 1024).toFixed(1)} MB. The maximum is 3 MB.`);
      return;
    }
    setBusy(true);
    try {
      onChange(await compressImage(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process this image.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-muted-foreground">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="Preview" className="h-full w-full object-cover" />
          ) : (
            <User className="h-7 w-7" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
            <ImagePlus className="h-4 w-4" /> {busy ? 'Processing…' : value ? 'Change photo' : 'Upload photo'}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
              <Trash2 className="h-4 w-4" /> Remove
            </Button>
          )}
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>
      <p className="text-xs text-muted-foreground">Up to 3 MB. Photos are resized and stored in this browser.</p>
      {!isUploaded && (
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="…or paste an image URL (https://…)"
          aria-label="Photo URL"
        />
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
