"use client";

import type { ReactNode } from "react";

/** Small shared pieces for the admin screens, in the style of the existing admin pages. */

export function AdminPageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-bold text-gray-900">{title}</h1>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function AdminTable({ head, children, minWidth = 720 }: { head: string[]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
      <table className="w-full text-sm" style={{ minWidth }}>
        <thead className="border-b border-gray-200 bg-gray-50">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-3 text-left font-medium text-gray-500">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">{children}</tbody>
      </table>
    </div>
  );
}

export function AdminEmptyRow({ cols, text }: { cols: number; text: string }) {
  return (
    <tr>
      <td colSpan={cols} className="px-4 py-8 text-center text-gray-400">
        {text}
      </td>
    </tr>
  );
}

export function AdminPager({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const btn = "cursor-pointer rounded-md border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <div className="mt-4 flex items-center justify-between">
      <button className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Προηγούμενη
      </button>
      <span className="text-sm text-gray-500">
        Σελίδα {page} από {pages}
      </span>
      <button className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Επόμενη
      </button>
    </div>
  );
}

export const adminInput =
  "rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:border-[#2E5A4C] focus:outline-none";
export const adminButton =
  "cursor-pointer rounded-lg bg-[#2E5A4C] px-3 py-2 text-sm font-medium text-white hover:bg-[#244a3e] disabled:opacity-50";
export const adminButtonGhost =
  "cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50";

export function formatDateTime(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString("el-GR", { dateStyle: "short", timeStyle: "short" }) : "—";
}

export function formatEuro(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : `${value.toLocaleString("el-GR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}€`;
}

/** Downloads an admin file endpoint with the session cookie. */
export async function downloadAdminFile(path: string, fallbackName: string) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";
  const res = await fetch(`${base}${path}`, { credentials: "include" });
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  const blob = await res.blob();
  const name = /filename="?([^";]+)"?/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
