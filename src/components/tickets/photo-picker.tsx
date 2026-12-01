"use client";

import { Camera, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import { maxPhotos, PhotoTooLargeError, preparePhoto } from "@/lib/attachments/upload-photo";

export type PickedPhoto = { file: File; url: string };

/** Frees the preview URLs once photos leave the form. */
export function releasePhotos(photos: readonly PickedPhoto[]) {
  for (const photo of photos) URL.revokeObjectURL(photo.url);
}

/**
 * Photo tiles with previews and a tile to add more. Large camera photos are
 * shrunk before they are listed, so what the person sees is what is uploaded.
 */
export function PhotoPicker({ id, label, hint, photos, onChange, disabled = false }: {
  id: string;
  label: string;
  hint: string;
  photos: readonly PickedPhoto[];
  onChange: (photos: PickedPhoto[]) => void;
  disabled?: boolean;
}) {
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string>();
  const latest = useRef(photos);
  useEffect(() => { latest.current = photos; }, [photos]);
  useEffect(() => () => releasePhotos(latest.current), []);

  async function add(list: FileList | null) {
    const chosen = Array.from(list ?? []);
    if (!chosen.length) return;
    const room = maxPhotos - photos.length;
    setError(chosen.length > room ? `Maksimal ${maxPhotos} foto; ${chosen.length - room} foto tidak ditambahkan.` : undefined);
    setPreparing(true);
    const added: PickedPhoto[] = [];
    try {
      for (const file of chosen.slice(0, room)) {
        try {
          const ready = await preparePhoto(file);
          added.push({ file: ready, url: URL.createObjectURL(ready) });
        } catch (caught) {
          setError(caught instanceof PhotoTooLargeError
            ? `${file.name} terlalu besar meskipun sudah diperkecil. Pilih foto lain.`
            : `${file.name} tidak dapat dibaca. Gunakan foto JPG, PNG, atau WebP.`);
        }
      }
    } finally {
      setPreparing(false);
    }
    if (added.length) onChange([...latest.current, ...added]);
  }

  function remove(index: number) {
    releasePhotos([photos[index]]);
    onChange(photos.filter((_, position) => position !== index));
    setError(undefined);
  }

  return (
    <div>
      <p className="form-label" id={`${id}-label`}>{label}</p>
      <ul aria-labelledby={`${id}-label`} className="photo-picker">
        {photos.map((photo, index) => (
          <li className="photo-tile" key={photo.url}>
            {/* A local preview (blob URL) of the chosen file. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={`${label} ${index + 1}`} src={photo.url} />
            <button aria-label={`Hapus ${label.toLowerCase()} ${index + 1}`} className="photo-remove" disabled={disabled} onClick={() => remove(index)} title="Hapus foto" type="button">
              <X aria-hidden="true" size={14} weight="bold" />
            </button>
          </li>
        ))}
        {photos.length < maxPhotos ? (
          <li>
            <label className={`photo-add ${disabled || preparing ? "photo-add-disabled" : ""}`}>
              <input
                accept="image/jpeg,image/png,image/webp"
                aria-describedby={`${id}-hint`}
                className="sr-only"
                disabled={disabled || preparing}
                id={id}
                multiple
                onChange={(event) => { void add(event.target.files); event.target.value = ""; }}
                type="file"
              />
              <Camera aria-hidden="true" size={22} />
              <span>{preparing ? "Menyiapkan…" : photos.length ? "Tambah foto" : "Pilih foto"}</span>
            </label>
          </li>
        ) : null}
      </ul>
      <p className="mt-2 text-xs text-[var(--foreground-muted)]" id={`${id}-hint`}>{hint}</p>
      {error ? <p className="mt-1 text-sm text-[var(--danger-text)]" role="alert">{error}</p> : null}
    </div>
  );
}
