"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Loading, buttonClass, inputClass } from "@/components/atelier/ui";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

export default function GuestPhotoUploadPage() {
  const params = useParams();
  const slug = params.slug as string;
  const inputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [guestName, setGuestName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadedCount, setUploadedCount] = useState(0);

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/public/invitations/${slug}/guest-upload`)
      .then(async (res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        setEnabled(!!data.enabled);
        setTitle(data.title ?? "");
      })
      .catch(() => {
        setEnabled(false);
        setError("Η εκδήλωση δεν βρέθηκε.");
      });
  }, [slug]);

  const uploadFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setUploading(true);
      setError(null);
      setMessage(null);

      let ok = 0;
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("file", file);
        if (guestName.trim()) form.append("guestName", guestName.trim());

        try {
          const res = await fetch(
            `${API_BASE}/api/v1/public/invitations/${slug}/guest-photos`,
            { method: "POST", body: form }
          );
          if (!res.ok) {
            const body = await res.json().catch(() => null);
            throw new Error(body?.title ?? body?.message ?? "Αποτυχία ανεβάσματος");
          }
          ok += 1;
        } catch (e) {
          setError(e instanceof Error ? e.message : "Αποτυχία ανεβάσματος");
        }
      }

      if (ok > 0) {
        setUploadedCount((c) => c + ok);
        setMessage(
          ok === 1
            ? "Η φωτογραφία στάλθηκε. Ευχαριστούμε!"
            : `${ok} φωτογραφίες στάλθηκαν. Ευχαριστούμε!`
        );
      }
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    },
    [slug, guestName]
  );

  if (enabled === null) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-paper">
        <Loading />
      </main>
    );
  }

  if (!enabled) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-paper px-6">
        <p className="max-w-sm text-center text-[17px] leading-relaxed text-muted">
          {error ?? "Το ανέβασμα φωτογραφιών από καλεσμένους δεν είναι ενεργό για αυτή την εκδήλωση."}
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-paper px-6 py-12 text-ink">
      <div className="mx-auto max-w-md">
        <p className="font-atelier mb-1 text-lg italic text-burgundy">Κοινή γκαλερί</p>
        <h1 className="font-atelier mb-2 text-4xl leading-tight text-burgundy-deep">{title || "Εκδήλωση"}</h1>
        <p className="mb-8 text-[15px] leading-relaxed text-muted">
          Ανεβάστε τις φωτογραφίες σας από την εκδήλωση. Οι διοργανωτές θα τις δουν και μπορούν να τις κατεβάσουν.
        </p>

        <label htmlFor="upload-name" className="mb-1.5 block text-sm font-medium">Το όνομά σας (προαιρετικό)</label>
        <input
          id="upload-name"
          type="text"
          value={guestName}
          onChange={(e) => setGuestName(e.target.value)}
          className={`${inputClass} mb-6`}
          placeholder="π.χ. Μαρία"
          maxLength={100}
        />

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          capture="environment"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files)}
        />

        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className={buttonClass("primary", "w-full py-3.5")}
        >
          {uploading ? "Ανέβασμα…" : "Επιλογή / λήψη φωτογραφιών"}
        </button>

        <p className="mt-3 text-center text-sm text-muted">
          JPEG / PNG / WebP · έως 10 MB η κάθε μία
          {uploadedCount > 0 ? ` · Στάλθηκαν: ${uploadedCount}` : ""}
        </p>

        {message && (
          <p role="status" className="mt-6 bg-ok-bg px-4 py-3 text-center text-sm text-ok">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 bg-danger-bg px-4 py-3 text-center text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
