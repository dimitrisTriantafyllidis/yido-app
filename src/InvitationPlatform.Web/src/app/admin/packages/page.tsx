"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

interface AdminPackage {
  id: string;
  name: string;
  displayName: string;
  description: string | null;
  tier: string;
  priceAmount: number;
  priceCurrency: string;
  features: {
    key: string;
    name: string;
    booleanValue: boolean | null;
    integerValue: number | null;
    stringValue: string | null;
  }[];
}

export default function AdminPackagesPage() {
  const [packages, setPackages] = useState<AdminPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editName, setEditName] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const data = await api<AdminPackage[]>("/api/v1/packages");
      setPackages(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function startEdit(pkg: AdminPackage) {
    setEditing(pkg.id);
    setEditPrice(pkg.priceAmount.toString());
    setEditName(pkg.displayName);
  }

  async function saveEdit(packageId: string) {
    await api(`/api/v1/admin/packages/${packageId}`, {
      method: "PUT",
      body: JSON.stringify({
        displayName: editName,
        priceAmount: parseFloat(editPrice),
      }),
    });
    setEditing(null);
    fetchData();
  }

  if (loading) return <div className="text-muted">Φόρτωση...</div>;

  return (
    <div className="max-w-5xl">
      <h1 className="font-atelier mb-6 text-[30px] leading-tight text-burgundy-deep">Πακέτα</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {packages.map((pkg) => (
          <div key={pkg.id} className="bg-card border border-rule rounded-xs p-5">
            {editing === pkg.id ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-rule rounded-xs"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-24 px-3 py-1.5 text-sm border border-rule rounded-xs"
                    step="0.01"
                  />
                  <span className="text-sm text-muted">€</span>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => saveEdit(pkg.id)}
                    className="text-xs px-3 py-1.5 bg-burgundy text-white rounded-xs hover:bg-burgundy-deep cursor-pointer"
                  >
                    Αποθήκευση
                  </button>
                  <button
                    onClick={() => setEditing(null)}
                    className="text-xs px-3 py-1.5 border border-rule rounded-xs hover:bg-band cursor-pointer"
                  >
                    Ακύρωση
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h2 className="font-bold text-ink">{pkg.displayName}</h2>
                    <span className="text-xs text-muted">{pkg.tier}</span>
                  </div>
                  <button
                    onClick={() => startEdit(pkg)}
                    className="text-xs text-burgundy hover:underline cursor-pointer"
                  >
                    Επεξεργασία
                  </button>
                </div>
                <div className="text-2xl font-bold text-ink mb-3">
                  {pkg.priceAmount}€
                </div>
                {pkg.description && (
                  <p className="text-xs text-muted mb-3">{pkg.description}</p>
                )}
                <div className="space-y-1">
                  {pkg.features.map((f) => (
                    <div key={f.key} className="flex items-center justify-between text-xs">
                      <span className="text-muted">{f.name}</span>
                      <span className="text-ink font-medium">
                        {f.booleanValue != null
                          ? f.booleanValue ? "Ναι" : "Όχι"
                          : f.integerValue != null
                          ? f.integerValue === -1 ? "Unlimited" : f.integerValue
                          : f.stringValue ?? "—"}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
