import { useState, useEffect } from 'react';
import { DiseaseInfo } from '../types';
import { SKDR_DISEASES } from '../data/initialSkdrData';

export const MASTER_DISEASES_STORAGE_KEY = 'skdr_master_diseases_central_v2';
export const DISEASES_UPDATED_EVENT = 'skdr-diseases-updated';
const AMPARITA_ID = 'pkm-amparita';

let activeTenantId: string = AMPARITA_ID;
let cachedDiseases: DiseaseInfo[] | null = null;
let onTenantDiseasesPersist: ((diseases: DiseaseInfo[]) => void) | null = null;
let canMutateDiseases: boolean = false;

function getScopedStorageKey(): string {
  return MASTER_DISEASES_STORAGE_KEY;
}

function broadcastDiseasesUpdated(diseases: DiseaseInfo[]): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DISEASES_UPDATED_EVENT, { detail: diseases }));
  }
}

export function setActiveTenantDiseaseScope(
  puskesmasId: string | null | undefined,
  serverDiseases?: DiseaseInfo[] | null,
  persistCallback?: ((diseases: DiseaseInfo[]) => void) | null
): DiseaseInfo[] {
  activeTenantId = puskesmasId || 'central';
  onTenantDiseasesPersist = persistCallback || null;
  canMutateDiseases = Boolean(persistCallback);
  cachedDiseases = null;

  if (Array.isArray(serverDiseases) && serverDiseases.length > 0) {
    const clean = deduplicateDiseases(serverDiseases);
    cachedDiseases = clean;
    try {
      localStorage.setItem(getScopedStorageKey(), JSON.stringify(clean));
    } catch {
      // ignore
    }
    broadcastDiseasesUpdated(clean);
    return clean;
  }

  // Server returned null/empty (e.g. fresh central master): show official Kemenkes defaults
  cachedDiseases = [...SKDR_DISEASES];
  try {
    localStorage.removeItem(getScopedStorageKey());
  } catch {
    // ignore
  }
  broadcastDiseasesUpdated(cachedDiseases);
  return cachedDiseases;
}

export function deduplicateDiseases(list: DiseaseInfo[]): DiseaseInfo[] {
  const seen = new Set<string>();
  const result: DiseaseInfo[] = [];
  for (const item of list) {
    if (!item || !item.code) continue;
    const normCode = String(item.code).trim().toUpperCase();
    if (!normCode || seen.has(normCode)) continue;
    seen.add(normCode);
    result.push({ ...item, code: normCode });
  }
  return result;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === getScopedStorageKey()) {
      cachedDiseases = null;
    }
  });
}

export function getMasterDiseases(): DiseaseInfo[] {
  if (cachedDiseases) {
    return cachedDiseases;
  }
  try {
    const raw = localStorage.getItem(getScopedStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedDiseases = deduplicateDiseases(parsed);
        return cachedDiseases;
      }
    }
  } catch (err) {
    console.warn('Failed to parse master diseases from storage, using defaults:', err);
  }
  cachedDiseases = [...SKDR_DISEASES];
  return cachedDiseases;
}

export function saveMasterDiseases(diseases: DiseaseInfo[]): void {
  cachedDiseases = deduplicateDiseases(diseases);
  try {
    localStorage.setItem(getScopedStorageKey(), JSON.stringify(cachedDiseases));
    broadcastDiseasesUpdated(cachedDiseases);
    if (onTenantDiseasesPersist) {
      onTenantDiseasesPersist(cachedDiseases);
    }
  } catch (err) {
    console.error('Failed to save master diseases to localStorage:', err);
  }
}

export function addMasterDisease(disease: Omit<DiseaseInfo, 'isCustom' | 'updatedAt'> & { isCustom?: boolean }): {
  success: boolean;
  message: string;
  diseases: DiseaseInfo[];
} {
  const current = getMasterDiseases();
  if (!canMutateDiseases) {
    return { success: false, message: 'Hanya Admin Utama (Dinas Kesehatan) yang dapat mengubah Master Penyakit pusat.', diseases: current };
  }
  const cleanCode = disease.code.trim().toUpperCase();

  if (!cleanCode) {
    return { success: false, message: 'Kode SKDR tidak boleh kosong.', diseases: current };
  }
  if (!disease.name.trim()) {
    return { success: false, message: 'Nama Penyakit tidak boleh kosong.', diseases: current };
  }

  const existing = current.find((d) => d.code.toUpperCase() === cleanCode);
  if (existing) {
    return {
      success: false,
      message: `Kode penyakit '${cleanCode}' sudah digunakan untuk '${existing.name}'. Gunakan kode lain atau edit penyakit yang sudah ada.`,
      diseases: current,
    };
  }

  const newEntry: DiseaseInfo = {
    ...disease,
    code: cleanCode,
    name: disease.name.trim(),
    icd10: disease.icd10?.trim() || '',
    icd10Detail: disease.icd10Detail?.trim() || '',
    description: disease.description?.trim() || 'Definisi kasus suspek/konfirmasi SKDR',
    unit: disease.unit?.trim() || 'Kasus',
    alertThresholdRule: disease.alertThresholdRule?.trim() || (disease.isZeroTolerance ? '>= 1 kasus (Zero Tolerance)' : 'Peningkatan melampaui ambang batas'),
    isZeroTolerance: !!disease.isZeroTolerance,
    isCustom: true,
    updatedAt: new Date().toISOString(),
  };

  const updatedList = [...current, newEntry];
  saveMasterDiseases(updatedList);
  return {
    success: true,
    message: `Penyakit baru '${newEntry.name}' (Kode: ${newEntry.code}) berhasil ditambahkan ke Master Data SKDR.`,
    diseases: updatedList,
  };
}

export function updateMasterDisease(
  code: string,
  updates: Partial<DiseaseInfo>
): {
  success: boolean;
  message: string;
  diseases: DiseaseInfo[];
} {
  const current = getMasterDiseases();
  if (!canMutateDiseases) {
    return { success: false, message: 'Hanya Admin Utama (Dinas Kesehatan) yang dapat mengubah Master Penyakit pusat.', diseases: current };
  }
  const targetIndex = current.findIndex((d) => d.code.toUpperCase() === code.trim().toUpperCase());

  if (targetIndex === -1) {
    return {
      success: false,
      message: `Penyakit dengan kode '${code}' tidak ditemukan.`,
      diseases: current,
    };
  }

  const existing = current[targetIndex];
  const nextCode = updates.code ? updates.code.trim().toUpperCase() : existing.code;
  const duplicateIndex = current.findIndex(
    (d, idx) => idx !== targetIndex && d.code.toUpperCase() === nextCode
  );
  if (duplicateIndex !== -1) {
    return {
      success: false,
      message: `Kode penyakit '${nextCode}' sudah digunakan oleh '${current[duplicateIndex].name}'.`,
      diseases: current,
    };
  }

  const updatedItem: DiseaseInfo = {
    ...existing,
    ...updates,
    code: nextCode,
    name: updates.name ? updates.name.trim() : existing.name,
    isCustom: true,
    updatedAt: new Date().toISOString(),
  };

  const updatedList = [...current];
  updatedList[targetIndex] = updatedItem;
  saveMasterDiseases(updatedList);

  return {
    success: true,
    message: `Penyakit '${updatedItem.name}' (Kode: ${updatedItem.code}) berhasil diperbarui.`,
    diseases: updatedList,
  };
}

export function deleteMasterDisease(code: string): {
  success: boolean;
  message: string;
  diseases: DiseaseInfo[];
} {
  const current = getMasterDiseases();
  if (!canMutateDiseases) {
    return { success: false, message: 'Hanya Admin Utama (Dinas Kesehatan) yang dapat menghapus Master Penyakit pusat.', diseases: current };
  }
  const cleanCode = code.trim().toUpperCase();
  const target = current.find((d) => d.code.toUpperCase() === cleanCode);

  if (!target) {
    return {
      success: false,
      message: `Penyakit dengan kode '${code}' tidak ditemukan.`,
      diseases: current,
    };
  }

  const updatedList = current.filter((d) => d.code.toUpperCase() !== cleanCode);
  saveMasterDiseases(updatedList);

  return {
    success: true,
    message: `Penyakit '${target.name}' (${target.code}) telah dihapus dari Master Data SKDR.`,
    diseases: updatedList,
  };
}

export function resetMasterDiseasesToDefault(): DiseaseInfo[] {
  if (!canMutateDiseases) {
    return getMasterDiseases();
  }
  const defaults = [...SKDR_DISEASES];
  saveMasterDiseases(defaults);
  return defaults;
}

export function exportMasterDiseasesJSON(): void {
  const current = getMasterDiseases();
  const exportPayload = {
    appName: `Sistem Kewaspadaan Dini dan Respon (SKDR) (${activeTenantId})`,
    version: '2026.1',
    exportedAt: new Date().toISOString(),
    totalDiseases: current.length,
    diseases: current,
  };

  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportPayload, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `Master_Penyakit_ICD10_SKDR_${activeTenantId}_${new Date().toISOString().split('T')[0]}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function importMasterDiseasesJSON(jsonString: string): {
  success: boolean;
  message: string;
  diseases: DiseaseInfo[];
} {
  const current = getMasterDiseases();
  if (!canMutateDiseases) {
    return { success: false, message: 'Hanya Admin Utama (Dinas Kesehatan) yang dapat mengimpor Master Penyakit pusat.', diseases: current };
  }
  try {
    const parsed = JSON.parse(jsonString);
    let itemsToImport: DiseaseInfo[] = [];

    if (Array.isArray(parsed)) {
      itemsToImport = parsed;
    } else if (parsed && Array.isArray(parsed.diseases)) {
      itemsToImport = parsed.diseases;
    } else {
      return { success: false, message: 'Format file JSON tidak valid. Pastikan file berisi array daftar penyakit.', diseases: current };
    }

    if (itemsToImport.length === 0) {
      return { success: false, message: 'File tidak memuat satupun data penyakit.', diseases: current };
    }

    for (const item of itemsToImport) {
      if (!item.code || !item.name) {
        return { success: false, message: 'Setiap penyakit wajib memiliki minimal "code" dan "name".', diseases: current };
      }
    }

    const deduplicated = deduplicateDiseases(itemsToImport);
    saveMasterDiseases(deduplicated);
    return {
      success: true,
      message: `Berhasil mengimpor ${deduplicated.length} data master penyakit SKDR.`,
      diseases: deduplicated,
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal membaca file JSON: ${err.message || 'Format tidak valid'}`,
      diseases: current,
    };
  }
}

export function useMasterDiseases(): DiseaseInfo[] {
  const [diseases, setDiseases] = useState<DiseaseInfo[]>(() => getMasterDiseases());

  useEffect(() => {
    setDiseases(getMasterDiseases());
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<DiseaseInfo[]>;
      if (customEvent.detail) {
        setDiseases(customEvent.detail);
      } else {
        setDiseases(getMasterDiseases());
      }
    };

    window.addEventListener(DISEASES_UPDATED_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener(DISEASES_UPDATED_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  return diseases;
}
