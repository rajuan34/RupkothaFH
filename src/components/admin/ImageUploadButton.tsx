import React, { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { prepareImageForUpload } from '../../utils/imageCompress';

export type AdminUploadFolder = 'products' | 'banners' | 'categories' | 'cms' | 'logo';

interface ImageUploadButtonProps {
  folder: AdminUploadFolder;
  authToken?: string;
  label?: string;
  multiple?: boolean;
  onUploaded: (url: string) => void;
  onError: (message: string) => void;
  onSessionExpired?: () => void;
  className?: string;
}

export function ImageUploadButton({
  folder,
  authToken,
  label = 'Upload',
  multiple = false,
  onUploaded,
  onError,
  onSessionExpired,
  className = '',
}: ImageUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploading(true);
    try {
      for (const file of files) {
        const dataUrl = await prepareImageForUpload(file, {
          maxDimension: folder === 'logo' ? 800 : 1600,
          targetMaxBytes: folder === 'logo' ? 600_000 : 1_800_000,
          quality: 0.85,
        });

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }

        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({ folder, dataBase64: dataUrl }),
        });

        if (res.status === 401) {
          onSessionExpired?.();
          throw new Error('Admin session expired. Please sign in again.');
        }

        const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !body.url) {
          throw new Error(body.error || `Upload failed (${res.status}).`);
        }

        onUploaded(body.url);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple={multiple}
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className={`h-10 px-3.5 border border-[#141413] bg-white text-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      >
        {uploading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Uploading...
          </>
        ) : (
          <>
            <Upload className="w-3.5 h-3.5" />
            {label}
          </>
        )}
      </button>
    </>
  );
}
