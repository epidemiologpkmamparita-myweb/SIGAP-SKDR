import { useState, useEffect } from 'react';
import { VillageInfo } from '../types';
import { VILLAGES_AMPARITA } from '../data/initialSkdrData';
import {
  GeoJsonPolygonFeature,
  computeGeometryAreaKm2,
  computeGeometryCentroid,
  formatVillageDisplayNameFromFeature,
  inferVillageTypeFromFeature,
  normalizeBoundaryLabel,
  resolveBoundaryFeatureName,
} from './boundaryGeojson';

export const MASTER_VILLAGES_STORAGE_KEY = 'skdr_master_villages_v2';
export const VILLAGES_UPDATED_EVENT = 'skdr-villages-updated';
const AMPARITA_ID = 'pkm-amparita';

let activeTenantId: string = AMPARITA_ID;
let cachedVillages: VillageInfo[] | null = null;
let onTenantVillagesPersist: ((villages: VillageInfo[]) => void) | null = null;

function getScopedStorageKey(): string {
  return activeTenantId === AMPARITA_ID
    ? MASTER_VILLAGES_STORAGE_KEY
    : `${MASTER_VILLAGES_STORAGE_KEY}_${activeTenantId}`;
}

function broadcastVillagesUpdated(villages: VillageInfo[]): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(VILLAGES_UPDATED_EVENT, { detail: villages }));
  }
}

export function setActiveTenantVillageScope(
  puskesmasId: string | null | undefined,
  serverVillages?: VillageInfo[] | null,
  persistCallback?: ((villages: VillageInfo[]) => void) | null
): VillageInfo[] {
  activeTenantId = puskesmasId || AMPARITA_ID;
  onTenantVillagesPersist = persistCallback || null;
  cachedVillages = null;

  if (Array.isArray(serverVillages) && serverVillages.length > 0) {
    cachedVillages = serverVillages;
    try {
      localStorage.setItem(getScopedStorageKey(), JSON.stringify(serverVillages));
    } catch {
      // ignore
    }
    broadcastVillagesUpdated(serverVillages);
    return serverVillages;
  }

  const resolved = getMasterVillages();
  broadcastVillagesUpdated(resolved);
  return resolved;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === getScopedStorageKey()) {
      cachedVillages = null;
    }
  });
}

export function getMasterVillages(): VillageInfo[] {
  if (cachedVillages) {
    return cachedVillages;
  }

  const scopedKey = getScopedStorageKey();
  try {
    const raw = localStorage.getItem(scopedKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (activeTenantId === AMPARITA_ID) {
          const cleaned = parsed.filter(
            (item: VillageInfo) =>
              item.id !== 'v-custom-buae' &&
              item.name.trim().toLowerCase() !== 'desa buae'
          );

          const merged = cleaned.map((item: VillageInfo) => {
            const official = VILLAGES_AMPARITA.find(
              (v) => v.id === item.id || v.name.toLowerCase() === item.name.toLowerCase()
            );
            if (official) {
              return {
                ...item,
                coordinates: official.coordinates,
                googleMapsUrl: official.googleMapsUrl,
                officeName: official.officeName || item.officeName,
                isCustom: false,
              };
            }
            return item;
          });

          const missingOfficial = VILLAGES_AMPARITA.filter(
            (official) =>
              official.type !== 'Luar Wilayah' &&
              official.id !== 'v-10' &&
              !merged.some(
                (m: VillageInfo) =>
                  m.id === official.id ||
                  m.name.trim().toLowerCase() === official.name.trim().toLowerCase()
              )
          );

          let finalVillages = merged;
          if (missingOfficial.length > 0) {
            const luarWilayah =
              finalVillages.find((v) => v.type === 'Luar Wilayah' || v.id === 'v-10') ||
              VILLAGES_AMPARITA.find((v) => v.type === 'Luar Wilayah' || v.id === 'v-10');
            const regularVillages = finalVillages.filter((v) => v.type !== 'Luar Wilayah' && v.id !== 'v-10');
            finalVillages = luarWilayah
              ? [...regularVillages, ...missingOfficial, luarWilayah]
              : [...regularVillages, ...missingOfficial];
            saveMasterVillages(finalVillages);
          } else if (cleaned.length !== parsed.length) {
            saveMasterVillages(finalVillages);
          }

          cachedVillages = finalVillages;
          return finalVillages;
        }

        // Non-Amparita Puskesmas: return exact stored unit villages without Amparita overrides
        cachedVillages = parsed;
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Failed to parse master villages from storage, using defaults:', err);
  }

  const luar = VILLAGES_AMPARITA.find((v) => v.type === 'Luar Wilayah' || v.id === 'v-10');
  const initialList: VillageInfo[] =
    activeTenantId === AMPARITA_ID
      ? (() => {
          const baku = VILLAGES_AMPARITA.filter((v) => v.type !== 'Luar Wilayah' && v.id !== 'v-10');
          return luar ? [...baku, luar] : [...baku];
        })()
      : luar
      ? [{ ...luar, officeName: 'Luar Wilayah Kerja' }]
      : [];

  cachedVillages = initialList;
  try {
    localStorage.setItem(scopedKey, JSON.stringify(initialList));
  } catch {
    // ignore
  }

  return initialList;
}

export function getOfficialVillages(): VillageInfo[] {
  return getMasterVillages().filter((v) => !v.isCustom && v.type !== 'Luar Wilayah' && v.id !== 'v-10');
}

export function getAdditionalVillages(): VillageInfo[] {
  return getMasterVillages().filter((v) => v.isCustom && v.type !== 'Luar Wilayah' && v.id !== 'v-10');
}

export function saveMasterVillages(villages: VillageInfo[]): void {
  cachedVillages = villages;
  try {
    localStorage.setItem(getScopedStorageKey(), JSON.stringify(villages));
    broadcastVillagesUpdated(villages);
    if (onTenantVillagesPersist) {
      onTenantVillagesPersist(villages);
    }
  } catch (err) {
    console.error('Failed to save master villages to localStorage:', err);
  }
}

export function addMasterVillage(villageData: Omit<VillageInfo, 'id'> & { id?: string }): {
  success: boolean;
  message: string;
  villages: VillageInfo[];
} {
  const current = getMasterVillages();
  const cleanName = villageData.name.trim();

  if (!cleanName) {
    return { success: false, message: 'Nama Desa / Kelurahan tidak boleh kosong.', villages: current };
  }

  const existing = current.find((v) => v.name.toLowerCase() === cleanName.toLowerCase());
  if (existing) {
    return {
      success: false,
      message: `Wilayah dengan nama '${cleanName}' sudah terdaftar dalam sistem.`,
      villages: current,
    };
  }

  const newId = villageData.id || `v-custom-${Date.now().toString().slice(-4)}`;
  const newEntry: VillageInfo = {
    ...villageData,
    id: newId,
    name: cleanName,
    type: villageData.type || 'Desa',
    population: Number(villageData.population) || 0,
    coordinates: villageData.coordinates || [-3.9950, 119.8200],
    kemendagriCode: villageData.kemendagriCode?.trim() || '-',
    bpsCode: villageData.bpsCode?.trim() || '-',
    areaKm2: Number(villageData.areaKm2) || 0,
    areaPercentage: Number(villageData.areaPercentage) || 0,
    isCustom: true,
    updatedAt: new Date().toISOString(),
  };

  const luarWilayah = current.find((v) => v.type === 'Luar Wilayah' || v.id === 'v-10');
  const otherVillages = current.filter((v) => v.id !== 'v-10' && v.type !== 'Luar Wilayah');

  const updatedList = luarWilayah ? [...otherVillages, newEntry, luarWilayah] : [...otherVillages, newEntry];
  saveMasterVillages(updatedList);

  return {
    success: true,
    message: `Wilayah '${newEntry.name}' (${newEntry.type}) berhasil ditambahkan ke Wilayah Kerja Puskesmas.`,
    villages: updatedList,
  };
}

export function updateMasterVillage(
  id: string,
  updates: Partial<VillageInfo>
): {
  success: boolean;
  message: string;
  villages: VillageInfo[];
} {
  const current = getMasterVillages();
  const targetIndex = current.findIndex((v) => v.id === id || v.name.toLowerCase() === (updates.name || '').toLowerCase());

  if (targetIndex === -1) {
    return {
      success: false,
      message: `Wilayah kerja dengan ID '${id}' tidak ditemukan.`,
      villages: current,
    };
  }

  const existing = current[targetIndex];
  const isOfficialVillage =
    activeTenantId === AMPARITA_ID &&
    VILLAGES_AMPARITA.some(
      (v) => v.id === existing.id || v.name.trim().toLowerCase() === existing.name.trim().toLowerCase()
    );
  const updatedItem: VillageInfo = {
    ...existing,
    ...updates,
    population: updates.population !== undefined ? Number(updates.population) : existing.population,
    areaKm2: updates.areaKm2 !== undefined ? Number(updates.areaKm2) : existing.areaKm2,
    isCustom: updates.isCustom !== undefined ? updates.isCustom : !isOfficialVillage,
    updatedAt: new Date().toISOString(),
  };

  const updatedList = [...current];
  updatedList[targetIndex] = updatedItem;
  saveMasterVillages(updatedList);

  return {
    success: true,
    message: `Data wilayah '${updatedItem.name}' berhasil diperbarui.`,
    villages: updatedList,
  };
}

export function deleteMasterVillage(id: string): {
  success: boolean;
  message: string;
  villages: VillageInfo[];
} {
  const current = getMasterVillages();
  const target = current.find((v) => v.id === id);

  if (!target) {
    return {
      success: false,
      message: `Wilayah dengan ID '${id}' tidak ditemukan.`,
      villages: current,
    };
  }

  if (target.id === 'v-10' || target.type === 'Luar Wilayah') {
    return {
      success: false,
      message: 'Kategori "Luar Wilayah Kerja" adalah sistem acuan baku dan tidak dapat dihapus.',
      villages: current,
    };
  }

  const isOfficialAmparitaVillage =
    activeTenantId === AMPARITA_ID &&
    VILLAGES_AMPARITA.some(
      (v) => v.id === target.id || v.name.trim().toLowerCase() === target.name.trim().toLowerCase()
    );

  if (isOfficialAmparitaVillage) {
    return {
      success: false,
      message: `Wilayah '${target.name}' adalah 1 dari 9 Desa/Kelurahan baku resmi Kecamatan Tellu Limpoe dan tidak dapat dihapus. Anda hanya dapat mengedit data penduduk/informasinya.`,
      villages: current,
    };
  }

  const updatedList = current.filter((v) => v.id !== id);
  saveMasterVillages(updatedList);

  return {
    success: true,
    message: `Wilayah '${target.name}' telah dihapus dari daftar Wilayah Kerja Puskesmas.`,
    villages: updatedList,
  };
}

export function resetMasterVillagesToDefault(): VillageInfo[] {
  const luar = VILLAGES_AMPARITA.find((v) => v.type === 'Luar Wilayah' || v.id === 'v-10');
  const defaults =
    activeTenantId === AMPARITA_ID
      ? [...VILLAGES_AMPARITA]
      : luar
      ? [{ ...luar, officeName: 'Luar Wilayah Kerja' }]
      : [];
  saveMasterVillages(defaults);
  return defaults;
}

export function exportMasterVillagesJSON(): void {
  const current = getMasterVillages();
  const exportPayload = {
    appName: `Master Data Wilayah Kerja SKDR (${activeTenantId})`,
    exportedAt: new Date().toISOString(),
    totalVillages: current.length,
    villages: current,
  };

  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportPayload, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `Master_Wilayah_Kerja_${activeTenantId}_${new Date().toISOString().split('T')[0]}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function importMasterVillagesJSON(jsonString: string): {
  success: boolean;
  message: string;
  villages: VillageInfo[];
} {
  const current = getMasterVillages();
  try {
    const parsed = JSON.parse(jsonString);
    let itemsToImport: VillageInfo[] = [];

    if (Array.isArray(parsed)) {
      itemsToImport = parsed;
    } else if (parsed && Array.isArray(parsed.villages)) {
      itemsToImport = parsed.villages;
    } else {
      return { success: false, message: 'Format file JSON tidak valid. Pastikan file berisi array daftar wilayah.', villages: current };
    }

    if (itemsToImport.length === 0) {
      return { success: false, message: 'File tidak memuat data wilayah.', villages: current };
    }

    for (const item of itemsToImport) {
      if (!item.name) {
        return { success: false, message: 'Setiap wilayah wajib memiliki field "name".', villages: current };
      }
    }

    saveMasterVillages(itemsToImport);
    return {
      success: true,
      message: `Berhasil mengimpor ${itemsToImport.length} data master wilayah kerja SKDR.`,
      villages: itemsToImport,
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal membaca file JSON: ${err.message || 'Format tidak valid'}`,
      villages: current,
    };
  }
}

export interface SyncBoundaryResult {
  added: number;
  updated: number;
  unchanged: number;
  totalFeatures: number;
  villages: VillageInfo[];
  message: string;
}

export function syncVillagesFromBoundaryFeatures(
  features: GeoJsonPolygonFeature[],
  nameProperty?: string | null
): SyncBoundaryResult {
  const current = getMasterVillages();
  if (!Array.isArray(features) || features.length === 0) {
    return {
      added: 0,
      updated: 0,
      unchanged: 0,
      totalFeatures: 0,
      villages: current,
      message: 'Tidak ada polygon batas wilayah yang dapat disinkronkan.',
    };
  }

  const luarRows = current.filter(
    (v) => v.type === 'Luar Wilayah' || v.id === 'v-10' || /luar\s*wilayah/i.test(v.name)
  );
  const regularRows = current
    .filter((v) => !(v.type === 'Luar Wilayah' || v.id === 'v-10' || /luar\s*wilayah/i.test(v.name)))
    .map((v) => ({ ...v }));

  const findMatchingIndex = (rawName: string): number => {
    const norm = normalizeBoundaryLabel(rawName);
    if (!norm) return -1;
    const compact = norm.replace(/\s+/g, '');
    return regularRows.findIndex((row) => {
      const rn = normalizeBoundaryLabel(row.name);
      if (!rn) return false;
      return rn === norm || rn.replace(/\s+/g, '') === compact;
    });
  };

  let added = 0;
  let updated = 0;
  let unchanged = 0;
  const nowIso = new Date().toISOString();
  const seenKeys = new Set<string>();

  features.forEach((feature, idx) => {
    const rawName = resolveBoundaryFeatureName(feature, nameProperty, idx);
    const normKey = normalizeBoundaryLabel(rawName).replace(/\s+/g, '');
    if (!normKey || seenKeys.has(normKey)) return;
    seenKeys.add(normKey);

    const centroid = computeGeometryCentroid(feature.geometry);
    const areaKm2 = computeGeometryAreaKm2(feature.geometry);
    if (!centroid) return;

    const matchIdx = findMatchingIndex(rawName);
    if (matchIdx >= 0) {
      const existing = regularRows[matchIdx];
      const isOfficialAmparita =
        activeTenantId === AMPARITA_ID &&
        VILLAGES_AMPARITA.some(
          (v) => v.id === existing.id || v.name.trim().toLowerCase() === existing.name.trim().toLowerCase()
        );

      const oldLat = Number(existing.coordinates?.[0] ?? 0);
      const oldLng = Number(existing.coordinates?.[1] ?? 0);
      const coordsChanged =
        !isOfficialAmparita &&
        (Math.abs(oldLat - centroid[0]) > 0.00005 || Math.abs(oldLng - centroid[1]) > 0.00005);
      const areaChanged =
        areaKm2 > 0 && Math.abs(Number(existing.areaKm2 || 0) - areaKm2) > 0.05;

      if (coordsChanged || areaChanged) {
        const nextCoords: [number, number] = isOfficialAmparita ? existing.coordinates : centroid;
        regularRows[matchIdx] = {
          ...existing,
          coordinates: nextCoords,
          areaKm2: areaKm2 > 0 ? areaKm2 : existing.areaKm2,
          googleMapsUrl: isOfficialAmparita
            ? existing.googleMapsUrl
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${nextCoords[0]},${nextCoords[1]}`)}`,
          updatedAt: nowIso,
        };
        updated += 1;
      } else {
        unchanged += 1;
      }
      return;
    }

    // Add missing Desa/Kelurahan automatically from polygon
    const inferredType = inferVillageTypeFromFeature(feature, rawName);
    const displayName = formatVillageDisplayNameFromFeature(rawName, inferredType);
    const slug = normKey.slice(0, 16) || `${idx + 1}`;
    regularRows.push({
      id: `v-geo-${slug}-${Date.now().toString().slice(-4)}-${idx}`,
      name: displayName || rawName,
      type: inferredType,
      population: 0,
      coordinates: centroid,
      kemendagriCode: '-',
      bpsCode: '-',
      areaKm2: areaKm2 > 0 ? areaKm2 : 0,
      areaPercentage: 0,
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${centroid[0]},${centroid[1]}`)}`,
      isCustom: true,
      updatedAt: nowIso,
    });
    added += 1;
  });

  const nextVillages = [...regularRows, ...luarRows];
  if (added > 0 || updated > 0) {
    saveMasterVillages(nextVillages);
  }

  const parts: string[] = [];
  if (added > 0) parts.push(`${added} wilayah baru ditambahkan`);
  if (updated > 0) parts.push(`${updated} titik koordinat/luas diperbarui`);
  if (added === 0 && updated === 0) {
    parts.push('seluruh titik koordinat & luas wilayah sudah sinkron');
  }

  return {
    added,
    updated,
    unchanged,
    totalFeatures: features.length,
    villages: nextVillages,
    message: `Sinkronisasi Kelola Wilayah Kerja selesai: ${parts.join(', ')}.`,
  };
}

export function useMasterVillages(): VillageInfo[] {
  const [villages, setVillages] = useState<VillageInfo[]>(() => getMasterVillages());

  useEffect(() => {
    setVillages(getMasterVillages());
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<VillageInfo[]>;
      if (customEvent.detail) {
        setVillages(customEvent.detail);
      } else {
        setVillages(getMasterVillages());
      }
    };

    window.addEventListener(VILLAGES_UPDATED_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener(VILLAGES_UPDATED_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  return villages;
}
