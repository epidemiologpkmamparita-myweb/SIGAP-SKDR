import React, { useState, useEffect } from 'react';
import { Upload, Trash2, Image as ImageIcon } from 'lucide-react';
import { User } from '../types';
import { getFormalUnitName } from '../utils/puskesmasFormatter';
import { ConfirmActionModal } from './ConfirmActionModal';

const BASE_KOP_KEY = 'skdr_bulletin_custom_kop_v1';
const AMPARITA_ID = 'pkm-amparita';
const KOP_UPDATED_EVENT = 'skdr-kop-updated';

let activeKopTenantId: string = AMPARITA_ID;
let onTenantKopPersist: ((kopImageData: string | null) => void) | null = null;

function getScopedKopKey(puskesmasId?: string | null): string {
  const id = puskesmasId || activeKopTenantId || AMPARITA_ID;
  return id === AMPARITA_ID ? BASE_KOP_KEY : `${BASE_KOP_KEY}_${id}`;
}

export function setActiveTenantKopScope(
  puskesmasId: string | null | undefined,
  serverKopImage?: string | null,
  persistCallback?: ((kopImageData: string | null) => void) | null
): void {
  activeKopTenantId = puskesmasId || AMPARITA_ID;
  onTenantKopPersist = persistCallback || null;
  const key = getScopedKopKey(activeKopTenantId);

  if (serverKopImage !== undefined) {
    try {
      if (serverKopImage) {
        localStorage.setItem(key, serverKopImage);
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(KOP_UPDATED_EVENT, { detail: serverKopImage || null }));
    }
  }
}

interface OfficialBulletinHeaderProps {
  className?: string;
  allowCustomUpload?: boolean;
  currentUser?: User;
}

export const OfficialBulletinHeader: React.FC<OfficialBulletinHeaderProps> = ({
  className = '',
  allowCustomUpload = true,
  currentUser,
}) => {
  const scopedKey = getScopedKopKey(currentUser?.puskesmasId);

  const [customKopImage, setCustomKopImage] = useState<string | null>(() => {
    try {
      return localStorage.getItem(scopedKey);
    } catch {
      return null;
    }
  });
  const [confirmRemoveKop, setConfirmRemoveKop] = useState(false);

  useEffect(() => {
    try {
      setCustomKopImage(localStorage.getItem(scopedKey));
    } catch {
      setCustomKopImage(null);
    }

    const handleKopEvent = (e: Event) => {
      const ce = e as CustomEvent<string | null>;
      setCustomKopImage(ce.detail ?? null);
    };
    window.addEventListener(KOP_UPDATED_EVENT, handleKopEvent);
    return () => window.removeEventListener(KOP_UPDATED_EVENT, handleKopEvent);
  }, [scopedKey]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        setCustomKopImage(base64);
        try {
          localStorage.setItem(scopedKey, base64);
        } catch {}
        onTenantKopPersist?.(base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveKop = () => {
    setCustomKopImage(null);
    setConfirmRemoveKop(false);
    try {
      localStorage.removeItem(scopedKey);
    } catch {}
    onTenantKopPersist?.(null);
  };

  return (
    <header className={`w-full bg-white select-none ${className}`}>
      {/* Upload & Management Controls (Hidden when printed) */}
      {allowCustomUpload && (
        <div className="no-print mb-3">
          {customKopImage ? (
            <div className="flex items-center justify-between p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-xl text-xs">
              <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                <ImageIcon className="w-4 h-4 text-emerald-700" />
                <span>Kop Surat Terpasang ({getFormalUnitName(currentUser?.unit)})</span>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 cursor-pointer border border-slate-300 font-bold text-xs transition-colors shadow-2xs">
                  <Upload className="w-3.5 h-3.5 text-slate-600" />
                  <span>Ganti Gambar Kop</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setConfirmRemoveKop(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs cursor-pointer transition-colors"
                  title="Hapus gambar kop yang diunggah"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Kop</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-slate-50 hover:bg-slate-100/70 border border-dashed border-slate-300 rounded-xl text-xs transition-colors">
              <div className="flex items-center gap-2 text-slate-600">
                <ImageIcon className="w-4 h-4 text-slate-400 shrink-0" />
                <div>
                  <span className="font-bold text-slate-700 block">
                    Kop Buletin Standar {getFormalUnitName(currentUser?.unit)}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Anda dapat mengunggah gambar kop surat resmi khusus {getFormalUnitName(currentUser?.unit)} bila diperlukan.
                  </span>
                </div>
              </div>
              <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 cursor-pointer border border-slate-300 font-bold text-xs transition-colors shadow-2xs shrink-0">
                <Upload className="w-3.5 h-3.5 text-slate-600" />
                <span>Unggah Gambar Kop</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* RENDER KOP */}
      {customKopImage ? (
        <div className="w-full">
          <img
            src={customKopImage}
            alt={`Kop Surat Buletin SKDR ${getFormalUnitName(currentUser?.unit)}`}
            className="w-full h-auto object-contain max-h-44 sm:max-h-52 mx-auto"
          />
        </div>
      ) : (
        <div className="w-full text-center pb-2.5 mb-2 border-b-4 border-double border-slate-900 select-text">
          <div className="text-xs sm:text-sm font-bold tracking-wider uppercase text-slate-800">
            {currentUser?.kabupaten?.trim()
              ? `PEMERINTAH ${currentUser.kabupaten.trim().toUpperCase()}`
              : 'PEMERINTAH KABUPATEN / KOTA'}
          </div>
          <div className="text-xs sm:text-sm font-bold tracking-wide uppercase text-slate-900">
            DINAS KESEHATAN, PENGENDALIAN PENDUDUK DAN KB
          </div>
          <div className="text-base sm:text-xl font-black tracking-wide uppercase text-emerald-900 mt-0.5">
            {getFormalUnitName(currentUser?.unit).toUpperCase()}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            {[
              currentUser?.kecamatan ? `Kecamatan ${currentUser.kecamatan}` : '',
              currentUser?.kabupaten || '',
              currentUser?.provinsi ? `Provinsi ${currentUser.provinsi}` : '',
            ].filter(Boolean).join(', ') || 'Alamat Wilayah Kerja Puskesmas'}
          </div>
        </div>
      )}

      <ConfirmActionModal
        isOpen={confirmRemoveKop}
        title="Hapus Gambar Kop Surat"
        subtitle={getFormalUnitName(currentUser?.unit)}
        message="Apakah Anda yakin ingin menghapus gambar kop surat resmi yang sudah diunggah? Kop buletin akan dikembalikan ke format teks standar."
        confirmLabel="Ya, Hapus Kop"
        tone="danger"
        onCancel={() => setConfirmRemoveKop(false)}
        onConfirm={handleRemoveKop}
      />
    </header>
  );
};
