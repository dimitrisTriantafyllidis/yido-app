"use client";

import { useState } from "react";
import { ApiError, getApiErrorMessage } from "@/lib/api";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

interface ImportRow {
  rowNumber: number;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  group: string | null;
  allowedPlusOnes: number;
  errors: string[];
}

interface ImportResult {
  dryRun: boolean;
  totalRows: number;
  validRows: number;
  errorRows: number;
  currentPeople: number;
  peopleToAdd: number;
  limit: number;
  withinLimit: boolean;
  imported: number;
  rows: ImportRow[];
}

/** Upload → preview with row errors → import the valid rows (backlog §2.6). */
export function GuestImportModal({
  eventId,
  onClose,
  onImported,
}: {
  eventId: string;
  onClose: () => void;
  onImported: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showValid, setShowValid] = useState(false);

  // multipart upload: the shared api() helper always sends JSON, so use fetch directly.
  const send = async (dryRun: boolean, f: File) => {
    const body = new FormData();
    body.append("file", f);
    const res = await fetch(
      `${API_BASE}/api/v1/events/${eventId}/guests/import?dryRun=${dryRun}`,
      { method: "POST", body, credentials: "include" }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, json);
    return json as ImportResult;
  };

  const choose = async (f: File | null) => {
    setFile(f);
    setPreview(null);
    setError("");
    if (!f) return;
    setBusy(true);
    try {
      setPreview(await send(true, f));
    } catch (err) {
      setError(err instanceof ApiError ? getApiErrorMessage(err) : "Η ανάγνωση του αρχείου απέτυχε.");
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      await send(false, file);
      onImported();
    } catch (err) {
      setError(err instanceof ApiError ? getApiErrorMessage(err) : "Η εισαγωγή απέτυχε.");
    } finally {
      setBusy(false);
    }
  };

  const rows = preview?.rows.filter((r) => showValid || r.errors.length > 0) ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col border border-rule bg-card p-6 sm:p-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-atelier text-xl text-ink">Εισαγωγή καλεσμένων</h2>
          <button type="button" onClick={onClose} className="text-lg text-muted hover:text-ink" aria-label="Κλείσιμο">
            ✕
          </button>
        </div>

        <p className="text-sm leading-relaxed text-muted">
          Ανεβάστε αρχείο Excel (.xlsx) ή CSV. Η πρώτη γραμμή πρέπει να έχει τίτλους στηλών:{" "}
          <span className="font-medium text-ink">Όνομα, Επώνυμο, Email, Τηλέφωνο, Ομάδα, Συνοδοί</span>{" "}
          (ή FirstName, LastName, Email, Phone, Group, PlusOnes). Μόνο το Όνομα είναι υποχρεωτικό.
        </p>

        <label className="mt-4 flex cursor-pointer items-center justify-center rounded-xs border border-dashed border-gold bg-band/40 px-4 py-5 text-sm font-semibold text-burgundy hover:bg-band">
          {file ? file.name : "Επιλογή αρχείου"}
          <input
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => choose(e.target.files?.[0] ?? null)}
          />
        </label>

        {busy && !preview ? <p className="mt-4 text-sm text-muted">Ανάγνωση αρχείου...</p> : null}
        {error ? <p className="mt-4 rounded-xs bg-danger-bg px-3.5 py-2.5 text-sm text-danger">{error}</p> : null}

        {preview ? (
          <div className="mt-4 flex min-h-0 flex-1 flex-col gap-3">
            <div className="grid grid-cols-3 gap-3 text-center text-sm">
              <div className="rounded-xs bg-ok-bg px-3 py-2 text-ok">
                <p className="text-xl font-bold">{preview.validRows}</p>
                <p>έτοιμοι</p>
              </div>
              <div className="rounded-xs bg-danger-bg px-3 py-2 text-danger">
                <p className="text-xl font-bold">{preview.errorRows}</p>
                <p>με λάθη</p>
              </div>
              <div className={`rounded-xs px-3 py-2 ${preview.withinLimit ? "bg-paper text-ink" : "bg-warn-bg text-warn"}`}>
                <p className="text-xl font-bold">
                  {preview.currentPeople + preview.peopleToAdd}
                  {preview.limit >= 0 ? ` / ${preview.limit}` : ""}
                </p>
                <p>άτομα μετά</p>
              </div>
            </div>

            {!preview.withinLimit ? (
              <p className="rounded-xs bg-warn-bg px-3.5 py-2.5 text-sm text-warn">
                Η εισαγωγή ξεπερνά το όριο ατόμων του πακέτου σας. Αναβαθμίστε το πακέτο ή αφαιρέστε γραμμές.
              </p>
            ) : null}

            {preview.errorRows > 0 ? (
              <p className="text-sm text-muted">Οι γραμμές με λάθη θα παραλειφθούν. Διορθώστε τις στο αρχείο και ανεβάστε το ξανά αν θέλετε.</p>
            ) : null}

            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={showValid} onChange={(e) => setShowValid(e.target.checked)} className="accent-burgundy" />
              Εμφάνιση όλων των γραμμών
            </label>

            {rows.length > 0 ? (
              <div className="min-h-0 flex-1 overflow-auto rounded-xs border border-rule">
                <table className="w-full text-left text-[13px]">
                  <thead className="sticky top-0 bg-paper text-[11px] text-muted">
                    <tr>
                      <th className="px-3 py-2">Γρ.</th>
                      <th className="px-3 py-2">Όνομα</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Συνοδοί</th>
                      <th className="px-3 py-2">Πρόβλημα</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.rowNumber} className="border-t border-rule align-top">
                        <td className="px-3 py-2 text-muted">{r.rowNumber}</td>
                        <td className="px-3 py-2 text-ink">{`${r.firstName} ${r.lastName}`.trim() || "—"}</td>
                        <td className="break-all px-3 py-2 text-muted">{r.email ?? "—"}</td>
                        <td className="px-3 py-2 text-muted">{r.allowedPlusOnes}</td>
                        <td className="px-3 py-2 text-danger">{r.errors.join(" ") || <span className="text-ok">OK</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xs border border-rule px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper"
          >
            Ακύρωση
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={busy || !preview || preview.validRows === 0 || !preview.withinLimit}
            className="flex-1 rounded-xs bg-burgundy px-4 py-2.5 text-sm font-semibold text-white hover:bg-burgundy-deep disabled:opacity-50"
          >
            {busy && preview ? "Εισαγωγή..." : `Εισαγωγή ${preview?.validRows ?? 0} καλεσμένων`}
          </button>
        </div>
      </div>
    </div>
  );
}
