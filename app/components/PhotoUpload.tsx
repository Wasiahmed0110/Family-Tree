'use client';

import { useRef, useState } from 'react';
import { Camera, Loader2, Trash2, User } from 'lucide-react';
import { Button } from './ui/button';
import { ACCEPTED_TYPES, MAX_PHOTO_BYTES, downscaleImage } from '@/lib/image';
import { PHOTO_BUCKET } from '@/lib/supabase';
import { useSupabase } from './SupabaseProvider';

interface PhotoUploadProps {
  value: string;
  onChange: (url: string) => void;
}

export function PhotoUpload({ value, onChange }: PhotoUploadProps) {
  const { supabase, user } = useSupabase();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Please choose a JPG, PNG, WebP or GIF image.');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError(`That photo is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 3 MB.`);
      return;
    }

    setBusy(true);
    try {
      // Resize first: faster upload and the tree only ever shows small avatars
      const resized = await downscaleImage(file);
      // Stored under the user's own folder; the bucket itself enforces 3 MB + image types
      const path = `${user.id}/${crypto.randomUUID()}.jpg`;
      const { error: upErr } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, resized, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (upErr) {
        setError(upErr.message || 'Upload failed. Please try again.');
      } else {
        onChange(supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl);
      }
    } catch {
      setError('Could not read that image. Try a JPG or PNG.');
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
            <img src={value} alt="Profile preview" className="h-full w-full object-cover" />
          ) : (
            <User className="h-7 w-7" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            {busy ? 'Uploading…' : value ? 'Change photo' : 'Upload photo'}
          </Button>
          {value && !busy && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
              <Trash2 className="h-4 w-4" /> Remove
            </Button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">JPG, PNG, WebP or GIF, up to 3 MB.</p>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <input ref={inputRef} type="file" accept={ACCEPTED_TYPES.join(',')} className="hidden" onChange={handleFile} />
    </div>
  );
}
