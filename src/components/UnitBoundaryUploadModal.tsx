import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  Plus,
  CheckCircle2,
  AlertCircle,
  Trash2,
  MapPin,
  Shield,
  Loader2,
  Info,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../utils/authSession';
import {
  GeoJsonPolygonFeature,
  StoredUnitBoundary,
  computeGeometryAreaKm2,
  computeRingCentroid,
  detectNameProperty,
  emitUnitBoundaryUpdated,
  extractOuterRings,
  fetchCentralBoundaries,
  filterDesaFeaturesForUnitWorkArea,
  getAvailablePropertyKeys,
  normalizeBoundaryLabel,
  resolveBoundaryFeatureName,
  validateAndNormalizeGeoJsonText,
} from '../utils/boundaryGeojson';
import { syncVillagesFromBoundaryFeatures } from '../utils/villageStorage';
import { ConfirmActionModal } from './ConfirmActionModal';

export interface CentralBoundaryItem {
  name: string;
  areaKm2?: number;
}

interface UnitBoundaryUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  unitName: string;
  unitBoundary: StoredUnitBoundary | null;
  matchedCentralCount: number;
  hasCentralDesaLayer: boolean;
  centralFeatureNames?: CentralBoundaryItem[];
  unitKecamatan?: string;
  unitVillages?: { name: string; type?: string }[];
  onSaved?: () => void;
  onOpenVillageManagement?: () => void;
}

type UploadMode = 'append' | 'replace';

interface PendingUnitUpload {
  mode: UploadMode;
  fileNames: string[];
  features: GeoJsonPolygonFeature[];
  propertyKeys: string[];
  nameProperty: string;
  sizeBytes: number;
}

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const cleanLabelFromFileName = (fileName: string): string =>
  fileName
    .replace(/\.(geojson|json|txt)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const UnitBoundaryUploadModal: React.FC<UnitBoundaryUploadModalProps> = ({
  isOpen,
  onClose,
  unitName,
  unitBoundary,
  matchedCentralCount,
  hasCentralDesaLayer,
  centralFeatureNames,
  unitKecamatan,
  unitVillages,
  onSaved,
  onOpenVillageManagement,
}) => {
  const [pending, setPending] = useState<PendingUnitUpload | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [removingIndex, setRemovingIndex] = useState<number | null>(null);
  const [pendingDeletePolygon, setPendingDeletePolygon] = useState<{ index: number; label: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [autoSyncVillages, setAutoSyncVillages] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [autoCentralItems, setAutoCentralItems] = useState<CentralBoundaryItem[]>([]);
  const [autoHasCentralLayer, setAutoHasCentralLayer] = useState(false);
  const appendInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const existingFeatures: GeoJsonPolygonFeature[] = Array.isArray(
    unitBoundary?.geojson?.features
  )
    ? unitBoundary!.geojson.features
    : [];

  useEffect(() => {
    if (!isOpen || existingFeatures.length > 0) return;
    if (centralFeatureNames && centralFeatureNames.length > 0) return;
    let cancelled = false;
    (async () => {
      try {
        const central = await fetchCentralBoundaries();
        const desaLayer = central?.desa;
        const rawDesa = Array.isArray(desaLayer?.geojson?.features)
          ? desaLayer!.geojson.features
          : [];
        if (cancelled) return;
        setAutoHasCentralLayer(rawDesa.length > 0);
        if (rawDesa.length === 0) {
          setAutoCentralItems([]);
          return;
        }
        const candidates = rawDesa
          .map((feat, idx) => {
            const rings = extractOuterRings(feat.geometry);
            if (rings.length === 0) return null;
            const largest = rings.reduce((a, b) => (b.length > a.length ? b : a), rings[0]);
            const name = resolveBoundaryFeatureName(feat, desaLayer?.nameProperty, idx);
            const props = feat.properties || {};
            const districtName = String(
              (desaLayer?.districtProperty && props[desaLayer.districtProperty]) ||
                props.WADMKC ||
                props.KECAMATAN ||
                props.NAME_3 ||
                props.district ||
                ''
            ).trim();
            return {
              name,
              districtName,
              center: computeRingCentroid(largest),
              areaKm2: computeGeometryAreaKm2(feat.geometry),
            };
          })
          .filter(Boolean) as {
          name: string;
          districtName: string;
          center: [number, number];
          areaKm2: number;
        }[];

        // Match district if kecamatan is known
        let matchedDistrict: { name: string; aliases: string[]; rings: [number, number][][] } | null =
          null;
        const kecNorm = normalizeBoundaryLabel(unitKecamatan);
        const rawKec = Array.isArray(central?.kecamatan?.geojson?.features)
          ? central!.kecamatan!.geojson.features
          : [];
        if (kecNorm && rawKec.length > 0) {
          const foundKec = rawKec.find((kf, kIdx) => {
            const kn = normalizeBoundaryLabel(
              resolveBoundaryFeatureName(kf, central?.kecamatan?.nameProperty, kIdx)
            );
            return (
              kn === kecNorm ||
              kn.replace(/\s+/g, '') === kecNorm.replace(/\s+/g, '')
            );
          });
          if (foundKec) {
            const kRings = extractOuterRings(foundKec.geometry);
            if (kRings.length > 0) {
              matchedDistrict = {
                name: resolveBoundaryFeatureName(foundKec, central?.kecamatan?.nameProperty, 0),
                aliases: [unitKecamatan || ''].filter(Boolean),
                rings: kRings,
              };
            }
          }
        }

        const filtered = filterDesaFeaturesForUnitWorkArea(
          candidates,
          unitVillages || [],
          matchedDistrict
        );
        if (!cancelled) {
          setAutoCentralItems(
            filtered.features.map((f) => ({
              name: f.name,
              areaKm2: f.areaKm2 > 0 ? f.areaKm2 : undefined,
            }))
          );
        }
      } catch {
        if (!cancelled) {
          setAutoCentralItems([]);
          setAutoHasCentralLayer(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, existingFeatures.length, centralFeatureNames, unitKecamatan, unitVillages]);

  if (!isOpen) return null;

  const displayedCentralItems: CentralBoundaryItem[] =
    centralFeatureNames && centralFeatureNames.length > 0
      ? centralFeatureNames
      : autoCentralItems;
  const effectiveHasCentralLayer = hasCentralDesaLayer || autoHasCentralLayer;
  const effectiveMatchedCentralCount =
    displayedCentralItems.length > 0 ? displayedCentralItems.length : matchedCentralCount;

  const handleFilesChange = async (fileList: FileList | null, mode: UploadMode) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const files = Array.from(fileList);
    const collectedFeatures: GeoJsonPolygonFeature[] = [];
    const acceptedFileNames: string[] = [];
    const errors: string[] = [];

    for (const file of files) {
      if (file.size > 25 * 1024 * 1024) {
        errors.push(`${file.name}: ukuran melebihi 25 MB.`);
        continue;
      }

      try {
        const text = await file.text();
        const result = validateAndNormalizeGeoJsonText(text, 'desa');
        if (!result.ok) {
          errors.push(`${file.name}: ${result.error}`);
          continue;
        }

        const baseLabel = cleanLabelFromFileName(file.name);
        const stampedFeatures = result.geojson.features.map((feat, idx) => {
          const props = { ...(feat.properties || {}) };
          const hasAnyName = Boolean(
            props.WADMKD ||
              props.DESA ||
              props.KELURAHAN ||
              props.NAMOBJ ||
              props.NAME_4 ||
              props.name ||
              props.nama
          );
          if (!hasAnyName && baseLabel) {
            props.name =
              result.geojson.features.length > 1
                ? `${baseLabel} ${idx + 1}`
                : baseLabel;
          }
          return {
            ...feat,
            properties: props,
          };
        });

        collectedFeatures.push(...stampedFeatures);
        acceptedFileNames.push(file.name);
      } catch {
        errors.push(`${file.name}: gagal membaca isi file.`);
      }
    }

    if (collectedFeatures.length === 0) {
      setErrorMsg(
        errors.length > 0
          ? errors.join(' ')
          : 'Tidak ada file GeoJSON valid yang dipilih.'
      );
      return;
    }

    if (errors.length > 0) {
      setErrorMsg(`Sebagian file dilewati — ${errors.join(' ')}`);
    }

    const previewFeatures =
      mode === 'append'
        ? [...existingFeatures, ...collectedFeatures]
        : collectedFeatures;
    const serialized = JSON.stringify({
      type: 'FeatureCollection',
      features: previewFeatures,
    });
    const totalSizeBytes = new Blob([serialized]).size;

    if (totalSizeBytes > 12 * 1024 * 1024) {
      setErrorMsg(
        `Total gabungan file (${formatBytes(totalSizeBytes)}) melebihi batas 12 MB. Sederhanakan garis di mapshaper.org atau QGIS terlebih dahulu.`
      );
      return;
    }

    const propertyKeys = getAvailablePropertyKeys(previewFeatures);
    const suggestedNameProp =
      mode === 'append' && unitBoundary?.nameProperty && propertyKeys.includes(unitBoundary.nameProperty)
        ? unitBoundary.nameProperty
        : detectNameProperty(previewFeatures, 'desa');

    setPending({
      mode,
      fileNames: acceptedFileNames,
      features: collectedFeatures,
      propertyKeys,
      nameProperty: suggestedNameProp,
      sizeBytes: totalSizeBytes,
    });
  };

  const persistFeatures = async (
    features: GeoJsonPolygonFeature[],
    nameProperty: string | null,
    successText?: string
  ) => {
    const res = await apiFetch('/api/unit/boundary', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        geojson: {
          type: 'FeatureCollection',
          features,
        },
        nameProperty: nameProperty || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal menyimpan batas wilayah khusus unit.');
    }
    setSuccessMsg(
      successText ||
        data?.message ||
        `Batas wilayah khusus unit (${features.length} polygon) berhasil disimpan.`
    );
    emitUnitBoundaryUpdated();
    onSaved?.();
  };

  const handleSyncExistingToVillages = () => {
    setErrorMsg(null);
    if (existingFeatures.length === 0) {
      setErrorMsg('Belum ada polygon batas khusus unit untuk disinkronkan.');
      return;
    }
    const syncRes = syncVillagesFromBoundaryFeatures(
      existingFeatures,
      unitBoundary?.nameProperty || null
    );
    setSuccessMsg(syncRes.message);
  };

  const handleSave = async () => {
    if (!pending) return;
    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const nextFeatures =
      pending.mode === 'append'
        ? [...existingFeatures, ...pending.features]
        : pending.features;

    try {
      const baseSuccess =
        pending.mode === 'append' && existingFeatures.length > 0
          ? `${pending.features.length} polygon baru digabungkan (total ${nextFeatures.length} wilayah).`
          : `Batas wilayah khusus unit (${nextFeatures.length} polygon) berhasil disimpan.`;

      let syncNote = '';
      await persistFeatures(nextFeatures, pending.nameProperty || null, baseSuccess);
      if (autoSyncVillages) {
        const syncRes = syncVillagesFromBoundaryFeatures(
          nextFeatures,
          pending.nameProperty || null
        );
        syncNote = ` ${syncRes.message}`;
        setSuccessMsg(`${baseSuccess}${syncNote}`);
      }
      setPending(null);
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Koneksi terputus saat mengunggah batas wilayah unit. Silakan coba lagi.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveSinglePolygon = async (idx: number) => {
    setRemovingIndex(idx);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const remaining = existingFeatures.filter((_, i) => i !== idx);
      if (remaining.length === 0) {
        const res = await apiFetch('/api/unit/boundary', { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || 'Gagal menghapus batas wilayah terakhir.');
        }
        setSuccessMsg('Semua batas khusus unit telah dihapus. Peta kembali mengikuti batas pusat.');
        emitUnitBoundaryUpdated();
        onSaved?.();
      } else {
        await persistFeatures(
          remaining,
          unitBoundary?.nameProperty || null,
          `Wilayah dihapus. Total aktif sekarang: ${remaining.length} polygon.`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus wilayah tersebut.');
    } finally {
      setRemovingIndex(null);
      setPendingDeletePolygon(null);
    }
  };

  const handleReset = async () => {
    setIsDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await apiFetch('/api/unit/boundary', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data?.error || 'Gagal menghapus batas wilayah khusus unit.');
        return;
      }

      setConfirmReset(false);
      setPending(null);
      setSuccessMsg(
        data?.message || 'Batas khusus unit dihapus. Peta kembali mengikuti filter otomatis dari batas pusat.'
      );
      emitUnitBoundaryUpdated();
      onSaved?.();
    } catch {
      setErrorMsg('Koneksi terputus saat mereset batas wilayah unit.');
    } finally {
      setIsDeleting(false);
    }
  };

  const previewValue = (key: string): string => {
    if (!pending || !key) return '-';
    const sampleSource =
      pending.mode === 'append' ? pending.features[0] : pending.features[0];
    const val = sampleSource?.properties?.[key];
    return val !== undefined && val !== null && String(val).trim() ? String(val) : '(kosong)';
  };

  const combinedCount = pending
    ? pending.mode === 'append'
      ? existingFeatures.length + pending.features.length
      : pending.features.length
    : existingFeatures.length;

  return (
    <div
      className="fixed inset-0 z-[10050] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-600/90 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black leading-tight">
                Batas Wilayah Resmi Unit
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 truncate">
                {unitName} — bisa pilih banyak file sekaligus atau tambah satu per satu.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Active priority info */}
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Mendukung Banyak File Wilayah Sekaligus (mis. 3 Kelurahan):</p>
              <p className="text-[11px] text-sky-900/95 leading-relaxed">
                Gunakan tombol <strong>Tambah File</strong> untuk memilih <strong>banyak file GeoJSON sekaligus</strong> atau mengunggahnya <strong>satu per satu</strong> hingga seluruh wilayah kerja unit tergabung (tidak menimpa file sebelumnya).
              </p>
            </div>
          </div>

          {/* Current status card */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h4 className="text-sm font-black text-slate-900">Status Peta Saat Ini</h4>
                {existingFeatures.length > 0 ? (
                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      Menggunakan GeoJSON Khusus Unit ({existingFeatures.length} polygon)
                    </span>
                    {unitBoundary?.updatedAt && (
                      <p className="text-[10.5px] text-slate-500">
                        Diperbarui: {new Date(unitBoundary.updatedAt).toLocaleString('id-ID')}
                        {unitBoundary.nameProperty ? ` • Kolom nama: ${unitBoundary.nameProperty}` : ''}
                      </p>
                    )}
                  </div>
                ) : effectiveHasCentralLayer && effectiveMatchedCentralCount > 0 ? (
                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                      <CheckCircle2 className="w-3 h-3" />
                      Batas Pusat Otomatis ({effectiveMatchedCentralCount} desa/kelurahan)
                    </span>
                    <p className="text-[10.5px] text-slate-500">
                      Mengikuti data resmi pusat. Anda tetap dapat mengunggah GeoJSON khusus unit bila diperlukan.
                    </p>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    Belum ada file batas khusus unit
                  </span>
                )}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <input
                ref={appendInputRef}
                type="file"
                multiple
                accept=".geojson,.json,.txt,application/geo+json,application/json,text/plain"
                className="hidden"
                onChange={(e) => {
                  handleFilesChange(e.target.files, existingFeatures.length > 0 ? 'append' : 'replace');
                  e.target.value = '';
                }}
              />
              <input
                ref={replaceInputRef}
                type="file"
                multiple
                accept=".geojson,.json,.txt,application/geo+json,application/json,text/plain"
                className="hidden"
                onChange={(e) => {
                  handleFilesChange(e.target.files, 'replace');
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                disabled={isSaving || isDeleting || removingIndex !== null}
                onClick={() => appendInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {existingFeatures.length > 0 ? (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah File GeoJSON</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Pilih File GeoJSON</span>
                  </>
                )}
              </button>

              {existingFeatures.length > 0 && (
                <button
                  type="button"
                  disabled={isSaving || isDeleting || removingIndex !== null}
                  onClick={handleSyncExistingToVillages}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  title="Tambahkan wilayah yang belum ada dan perbarui titik koordinat tengah & luas di Kelola Wilayah Kerja dari poligon ini"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Sinkronkan ke Wilayah Kerja</span>
                </button>
              )}

              {existingFeatures.length > 0 && (
                <button
                  type="button"
                  disabled={isSaving || isDeleting || removingIndex !== null}
                  onClick={() => replaceInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  title="Ganti seluruh batas khusus unit dengan file baru"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ganti Semua</span>
                </button>
              )}

              {existingFeatures.length > 0 && !confirmReset && (
                <button
                  type="button"
                  disabled={isSaving || isDeleting || removingIndex !== null}
                  onClick={() => setConfirmReset(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  title="Hapus semua batas khusus unit dan kembali ke filter otomatis batas pusat"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {/* List of currently active central boundaries (read-only) when no custom unit GeoJSON exists */}
            {existingFeatures.length === 0 && displayedCentralItems.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-slate-700">
                    Daftar Wilayah Aktif ({displayedCentralItems.length}):
                  </p>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                    Batas Pusat (Terkunci)
                  </span>
                </div>
                <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                  {displayedCentralItems.map((item, idx) => (
                    <div
                      key={`central-poly-${idx}-${item.name}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">{item.name}</span>
                        {item.areaKm2 && item.areaKm2 > 0 && (
                          <span className="text-[10px] font-mono text-slate-500 shrink-0">
                            • {item.areaKm2.toFixed(1)} km²
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium shrink-0">
                        Pusat
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* List of currently saved polygons with individual delete */}
            {existingFeatures.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-slate-700">
                    Daftar Wilayah Aktif ({existingFeatures.length}):
                  </p>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Khusus Unit
                  </span>
                </div>
                <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                  {existingFeatures.map((feat, idx) => {
                    const label = resolveBoundaryFeatureName(feat, unitBoundary?.nameProperty, idx);
                    const areaKm2 = computeGeometryAreaKm2(feat.geometry);
                    const isRemoving = removingIndex === idx;
                    return (
                      <div
                        key={`saved-poly-${idx}-${label}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-slate-900 truncate">{label}</span>
                          {areaKm2 > 0 && (
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              • {areaKm2.toFixed(1)} km²
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={isSaving || isDeleting || removingIndex !== null}
                          onClick={() => setPendingDeletePolygon({ index: idx, label })}
                          className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-700 cursor-pointer shrink-0 disabled:opacity-50"
                          title={`Hapus ${label}`}
                        >
                          {isRemoving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {confirmReset && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
                <span>Hapus semua batas khusus unit ini dan kembali mengikuti batas otomatis pusat?</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleReset}
                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {isDeleting && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Ya, Hapus Semua</span>
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-600">
              Format didukung: <strong>.geojson</strong>, <strong>.json</strong>, atau <strong>.txt</strong> (WGS84 / EPSG:4326). Data kasus pasien serta profil wilayah yang sudah ada (penduduk, kepala desa/lurah, kode wilayah) tetap aman saat menyinkronkan batas peta.
            </p>
          </div>

          {/* Pending upload preview */}
          {pending && (
            <div className="p-3.5 rounded-xl bg-white border-2 border-sky-300 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-900 min-w-0">
                  <MapPin className="w-4 h-4 text-sky-700 shrink-0" />
                  <span className="truncate max-w-[260px]">
                    {pending.fileNames.length === 1
                      ? pending.fileNames[0]
                      : `${pending.fileNames.length} file dipilih`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 font-black text-[10px]">
                    +{pending.features.length} polygon baru
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                    {formatBytes(pending.sizeBytes)}
                  </span>
                </div>
              </div>

              {pending.fileNames.length > 1 && (
                <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-0.5 max-h-24 overflow-y-auto">
                  {pending.fileNames.map((fn, i) => (
                    <div key={`pending-file-${i}`} className="truncate">
                      • {fn}
                    </div>
                  ))}
                </div>
              )}

              {existingFeatures.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPending({ ...pending, mode: 'append' })}
                    className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                      pending.mode === 'append'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                        : 'bg-white border-slate-300 text-slate-600'
                    }`}
                  >
                    Gabungkan (total {existingFeatures.length + pending.features.length} wilayah)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPending({ ...pending, mode: 'replace' })}
                    className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                      pending.mode === 'replace'
                        ? 'bg-amber-50 border-amber-400 text-amber-900'
                        : 'bg-white border-slate-300 text-slate-600'
                    }`}
                  >
                    Ganti semua (jadi {pending.features.length} wilayah)
                  </button>
                </div>
              )}

              {pending.propertyKeys.length > 0 && (
                <label className="space-y-1 text-xs block">
                  <span className="font-bold text-slate-700 block">
                    Kolom Nama Desa / Kelurahan:
                  </span>
                  <select
                    value={pending.nameProperty}
                    onChange={(e) => setPending({ ...pending, nameProperty: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                  >
                    <option value="">(Gunakan label otomatis)</option>
                    {pending.propertyKeys.map((k) => (
                      <option key={k} value={k}>
                        {k} — contoh: {previewValue(k)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncVillages}
                  onChange={(e) => setAutoSyncVillages(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <span className="space-y-0.5">
                  <span className="font-bold text-emerald-950 block">
                    Otomatis sinkronkan ke Kelola Wilayah Kerja
                  </span>
                  <span className="text-[11px] text-emerald-900/90 leading-snug block">
                    Wilayah baru otomatis ditambahkan &amp; titik koordinat tengah + perkiraan luas (km²) diperbarui dari poligon. Data penduduk, kepala desa/lurah, telepon, kode wilayah, Luar Wilayah, dan data kasus tetap aman.
                  </span>
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setPending(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSave}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Shield className="w-3.5 h-3.5" />
                      <span>
                        {pending.mode === 'append' && existingFeatures.length > 0
                          ? `Gabungkan & Simpan (${combinedCount} Wilayah)`
                          : `Simpan Batas (${combinedCount} Wilayah)`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{successMsg}</span>
              </div>
              {onOpenVillageManagement && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVillageManagement();
                  }}
                  className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  Lihat Wilayah Kerja
                </button>
              )}
            </div>
          )}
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

      <ConfirmActionModal
        isOpen={pendingDeletePolygon !== null}
        title="Hapus Batas Wilayah"
        subtitle={unitName}
        message={
          pendingDeletePolygon && existingFeatures.length === 1 ? (
            <>
              Apakah Anda yakin ingin menghapus batas wilayah{' '}
              <strong>{pendingDeletePolygon.label}</strong>? Karena ini adalah poligon terakhir,
              peta unit akan kembali mengikuti batas otomatis pusat.
            </>
          ) : (
            <>
              Apakah Anda yakin ingin menghapus poligon batas wilayah{' '}
              <strong>{pendingDeletePolygon?.label}</strong> dari batas khusus unit ini?
            </>
          )
        }
        confirmLabel="Ya, Hapus Wilayah"
        tone="danger"
        isLoading={removingIndex !== null}
        onCancel={() => setPendingDeletePolygon(null)}
        onConfirm={() => {
          if (pendingDeletePolygon !== null) {
            void handleRemoveSinglePolygon(pendingDeletePolygon.index);
          }
        }}
      />
    </div>
  );
};
