import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Layers,
  MapPin,
  Shield,
  Loader2,
  Globe,
} from 'lucide-react';
import { apiFetch } from '../utils/authSession';
import {
  BoundaryLayerKey,
  GeoJsonPolygonFeature,
  StoredBoundariesMap,
  emitBoundariesUpdated,
  validateAndNormalizeGeoJsonText,
} from '../utils/boundaryGeojson';

interface BoundaryUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  boundaries: StoredBoundariesMap;
  onSaved?: () => void;
}

interface PendingUpload {
  fileName: string;
  geojson: { type: 'FeatureCollection'; features: GeoJsonPolygonFeature[] };
  featureCount: number;
  propertyKeys: string[];
  nameProperty: string;
  districtProperty: string;
  sizeBytes: number;
}

const LAYER_CONFIG: {
  key: BoundaryLayerKey;
  title: string;
  expectedHint: string;
  description: string;
  fallbackLabel: string;
  accentClass: string;
}[] = [
  {
    key: 'kabupaten',
    title: '1. Batas Kabupaten / Kota',
    expectedHint: 'Contoh: 1 polygon',
    description:
      'Digunakan sebagai bingkai luar dan tirai fokus (masking) peta Dinas Kesehatan, RS, Laboratorium, dan Klinik.',
    fallbackLabel: 'Bawaan (GADM 4.1)',
    accentClass: 'teal',
  },
  {
    key: 'kecamatan',
    title: '2. Batas Kecamatan',
    expectedHint: 'Contoh: 11 polygon',
    description:
      'Digunakan untuk warna dan garis batas tiap kecamatan serta tirai fokus otomatis pada akun Puskesmas masing-masing.',
    fallbackLabel: 'Bawaan (GADM 4.1)',
    accentClass: 'sky',
  },
  {
    key: 'desa',
    title: '3. Batas Desa / Kelurahan',
    expectedHint: 'Contoh: 106 polygon',
    description:
      'Menampilkan poligon tiap desa/kelurahan yang otomatis diwarnai berdasarkan jumlah kasus SKDR terkini di atas citra satelit.',
    fallbackLabel: 'Belum diunggah',
    accentClass: 'emerald',
  },
];

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const BoundaryUploadModal: React.FC<BoundaryUploadModalProps> = ({
  isOpen,
  onClose,
  boundaries,
  onSaved,
}) => {
  const [pendingByLayer, setPendingByLayer] = useState<Partial<Record<BoundaryLayerKey, PendingUpload>>>({});
  const [savingLayer, setSavingLayer] = useState<BoundaryLayerKey | null>(null);
  const [deletingLayer, setDeletingLayer] = useState<BoundaryLayerKey | null>(null);
  const [confirmDeleteLayer, setConfirmDeleteLayer] = useState<BoundaryLayerKey | null>(null);
  const [layerErrors, setLayerErrors] = useState<Partial<Record<BoundaryLayerKey, string>>>({});
  const [layerMessages, setLayerMessages] = useState<Partial<Record<BoundaryLayerKey, string>>>({});

  const fileInputRefs = useRef<Record<BoundaryLayerKey, HTMLInputElement | null>>({
    kabupaten: null,
    kecamatan: null,
    desa: null,
  });

  if (!isOpen) return null;

  const handleSelectFile = async (layer: BoundaryLayerKey, file?: File | null) => {
    if (!file) return;
    setLayerErrors((prev) => ({ ...prev, [layer]: undefined }));
    setLayerMessages((prev) => ({ ...prev, [layer]: undefined }));

    if (file.size > 25 * 1024 * 1024) {
      setLayerErrors((prev) => ({
        ...prev,
        [layer]: 'Ukuran file terlalu besar (maksimal 25 MB). Sederhanakan garis di mapshaper.org atau QGIS terlebih dahulu.',
      }));
      return;
    }

    try {
      const text = await file.text();
      const result = validateAndNormalizeGeoJsonText(text, layer);
      if (!result.ok) {
        setLayerErrors((prev) => ({ ...prev, [layer]: result.error }));
        return;
      }

      setPendingByLayer((prev) => ({
        ...prev,
        [layer]: {
          fileName: file.name,
          geojson: result.geojson,
          featureCount: result.featureCount,
          propertyKeys: result.propertyKeys,
          nameProperty: result.suggestedNameProperty,
          districtProperty: result.suggestedDistrictProperty,
          sizeBytes: result.sizeBytes,
        },
      }));
    } catch {
      setLayerErrors((prev) => ({
        ...prev,
        [layer]: 'Gagal membaca isi file. Pastikan file dapat dibaca dan berformat GeoJSON/JSON.',
      }));
    }
  };

  const handleSaveLayer = async (layer: BoundaryLayerKey) => {
    const pending = pendingByLayer[layer];
    if (!pending) return;

    setSavingLayer(layer);
    setLayerErrors((prev) => ({ ...prev, [layer]: undefined }));
    setLayerMessages((prev) => ({ ...prev, [layer]: undefined }));

    try {
      const res = await apiFetch(`/api/master/boundaries/${layer}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          geojson: pending.geojson,
          nameProperty: pending.nameProperty || null,
          districtProperty: layer === 'desa' ? pending.districtProperty || null : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLayerErrors((prev) => ({
          ...prev,
          [layer]: data?.error || 'Gagal menyimpan lapisan batas wilayah ke server.',
        }));
        return;
      }

      setPendingByLayer((prev) => {
        const next = { ...prev };
        delete next[layer];
        return next;
      });
      setLayerMessages((prev) => ({
        ...prev,
        [layer]: data?.message || 'Lapisan resmi berhasil disimpan dan aktif untuk semua unit.',
      }));
      emitBoundariesUpdated();
      onSaved?.();
    } catch {
      setLayerErrors((prev) => ({
        ...prev,
        [layer]: 'Koneksi terputus saat mengunggah batas wilayah. Silakan coba lagi.',
      }));
    } finally {
      setSavingLayer(null);
    }
  };

  const handleResetLayer = async (layer: BoundaryLayerKey) => {
    setDeletingLayer(layer);
    setLayerErrors((prev) => ({ ...prev, [layer]: undefined }));
    setLayerMessages((prev) => ({ ...prev, [layer]: undefined }));
    try {
      const res = await apiFetch(`/api/master/boundaries/${layer}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLayerErrors((prev) => ({
          ...prev,
          [layer]: data?.error || 'Gagal menghapus lapisan batas resmi.',
        }));
        return;
      }
      setConfirmDeleteLayer(null);
      setLayerMessages((prev) => ({
        ...prev,
        [layer]: data?.message || 'Lapisan telah dikembalikan ke pengaturan bawaan.',
      }));
      emitBoundariesUpdated();
      onSaved?.();
    } catch {
      setLayerErrors((prev) => ({
        ...prev,
        [layer]: 'Koneksi terputus saat mereset lapisan.',
      }));
    } finally {
      setDeletingLayer(null);
    }
  };

  const samplePropertyPreview = (pending: PendingUpload, key: string): string => {
    if (!key) return '-';
    const val = pending.geojson.features[0]?.properties?.[key];
    return val !== undefined && val !== null && String(val).trim() ? String(val) : '(kosong)';
  };

  return (
    <div
      className="fixed inset-0 z-[10050] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600/90 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-black leading-tight">
                Unggah Batas Wilayah Resmi (GeoJSON 3 Lapis)
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Khusus Admin Utama Dinas Kesehatan — disimpan terpusat di server dan otomatis berlaku seragam di seluruh unit.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950 flex items-start gap-2.5">
            <Globe className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">Dukung file .geojson, .json, atau .txt (sistem koordinat WGS84 / EPSG:4326)</p>
              <p className="text-[11px] text-sky-900/90">
                Penggantian batas wilayah tidak akan mengubah maupun menghapus data kasus, daftar wilayah kerja, atau titik koordinat yang sudah tersimpan.
              </p>
            </div>
          </div>

          {LAYER_CONFIG.map((cfg) => {
            const current = boundaries[cfg.key];
            const pending = pendingByLayer[cfg.key];
            const err = layerErrors[cfg.key];
            const msg = layerMessages[cfg.key];
            const isSaving = savingLayer === cfg.key;
            const isDeleting = deletingLayer === cfg.key;

            return (
              <div
                key={cfg.key}
                className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center flex-wrap gap-2">
                      <h4 className="text-sm font-black text-slate-900">{cfg.title}</h4>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        {cfg.expectedHint}
                      </span>
                      {current ? (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Resmi Terpasang ({current.featureCount} polygon)
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                          {cfg.fallbackLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{cfg.description}</p>
                    {current?.updatedAt && (
                      <p className="text-[10.5px] text-slate-500">
                        Diperbarui: {new Date(current.updatedAt).toLocaleString('id-ID')}
                        {current.nameProperty ? ` • Kolom nama: ${current.nameProperty}` : ''}
                        {current.districtProperty ? ` • Kolom kec.: ${current.districtProperty}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={(el) => {
                        fileInputRefs.current[cfg.key] = el;
                      }}
                      type="file"
                      accept=".geojson,.json,.txt,application/geo+json,application/json,text/plain"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        handleSelectFile(cfg.key, f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={isSaving || isDeleting}
                      onClick={() => fileInputRefs.current[cfg.key]?.click()}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{current ? 'Ganti File' : 'Pilih GeoJSON'}</span>
                    </button>

                    {current && confirmDeleteLayer !== cfg.key && (
                      <button
                        type="button"
                        disabled={isSaving || isDeleting}
                        onClick={() => setConfirmDeleteLayer(cfg.key)}
                        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title={cfg.key === 'desa' ? 'Hapus lapisan desa' : 'Kembalikan ke batas bawaan (GADM 4.1)'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {cfg.key === 'desa' ? 'Hapus' : 'Reset'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {confirmDeleteLayer === cfg.key && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
                    <span>
                      {cfg.key === 'desa'
                        ? 'Hapus lapisan batas Desa/Kelurahan dari server?'
                        : 'Kembalikan lapisan ini ke batas bawaan (GADM 4.1)?'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLayer(null)}
                        className="px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleResetLayer(cfg.key)}
                        className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {isDeleting && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>Ya, Lanjutkan</span>
                      </button>
                    </div>
                  </div>
                )}

                {pending && (
                  <div className="p-3 rounded-xl bg-white border-2 border-teal-300 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-900">
                        <MapPin className="w-4 h-4 text-teal-700" />
                        <span className="truncate max-w-[240px]">{pending.fileName}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 font-black text-[10px]">
                          {pending.featureCount} polygon valid
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {formatBytes(pending.sizeBytes)}
                        </span>
                      </div>
                    </div>

                    {pending.propertyKeys.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <label className="space-y-1">
                          <span className="font-bold text-slate-700 block">
                            Kolom Nama Wilayah:
                          </span>
                          <select
                            value={pending.nameProperty}
                            onChange={(e) =>
                              setPendingByLayer((prev) => ({
                                ...prev,
                                [cfg.key]: { ...pending, nameProperty: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                          >
                            <option value="">(Gunakan label otomatis)</option>
                            {pending.propertyKeys.map((k) => (
                              <option key={k} value={k}>
                                {k} — contoh: {samplePropertyPreview(pending, k)}
                              </option>
                            ))}
                          </select>
                        </label>

                        {cfg.key === 'desa' && (
                          <label className="space-y-1">
                            <span className="font-bold text-slate-700 block">
                              Kolom Nama Kecamatan (untuk filter per Puskesmas):
                            </span>
                            <select
                              value={pending.districtProperty}
                              onChange={(e) =>
                                setPendingByLayer((prev) => ({
                                  ...prev,
                                  [cfg.key]: { ...pending, districtProperty: e.target.value },
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                            >
                              <option value="">(Deteksi otomatis dari posisi polygon)</option>
                              {pending.propertyKeys.map((k) => (
                                <option key={k} value={k}>
                                  {k} — contoh: {samplePropertyPreview(pending, k)}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          setPendingByLayer((prev) => {
                            const next = { ...prev };
                            delete next[cfg.key];
                            return next;
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSaveLayer(cfg.key)}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        {isSaving ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Menyimpan ke Server...</span>
                          </>
                        ) : (
                          <>
                            <Shield className="w-3.5 h-3.5" />
                            <span>Simpan &amp; Aktifkan ke Semua Unit</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {err && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{err}</span>
                  </div>
                )}

                {msg && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>{msg}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
