import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  MapPin,
  Mail,
  Lock,
  Phone,
  ShieldCheck,
  Users,
  Eye,
  EyeOff,
  KeyRound,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../utils/authSession';
import { formatKecamatanLabel } from '../utils/puskesmasFormatter';

interface DirectoryAccount {
  id: number;
  name: string;
  email: string;
  role: string;
  roleTitle: string;
  hasPassword: boolean;
  managedByEnv?: boolean;
}

export interface DirectoryUnit {
  id: string;
  code: string;
  name: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  phone: string;
  isHeadquarters?: boolean;
  totalCases: number;
  totalEbs: number;
  accounts: DirectoryAccount[];
}

interface PuskesmasManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId?: number;
  currentPuskesmasId?: string | null;
  onSelectUnit?: (unit: DirectoryUnit) => void;
  onUnitsUpdated?: (units: DirectoryUnit[]) => void;
  onAccountCreated?: (unitName: string) => void;
  onUnitDeleted?: (deletedUnitId: string, remainingUnits: DirectoryUnit[]) => void;
}

export const PuskesmasManagerModal: React.FC<PuskesmasManagerModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  currentPuskesmasId,
  onSelectUnit,
  onUnitsUpdated,
  onAccountCreated,
  onUnitDeleted,
}) => {
  const [units, setUnits] = useState<DirectoryUnit[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create form fields
  const [unitName, setUnitName] = useState('');
  const [kecamatan, setKecamatan] = useState('');
  const [kabupaten, setKabupaten] = useState('');
  const [provinsi, setProvinsi] = useState('');
  const [phone, setPhone] = useState('');
  const [officerName, setOfficerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [villagesRaw, setVillagesRaw] = useState('');

  // Inline password reset state for existing accounts
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetErrorMsg, setResetErrorMsg] = useState<string | null>(null);
  const [resetSuccessNotice, setResetSuccessNotice] = useState<{ accountId: number; message: string } | null>(null);
  const [secretInfoAccountId, setSecretInfoAccountId] = useState<number | null>(null);

  // Inline add-account form state for existing units (e.g., Amparita, Manisa, Lawawoi)
  const [addAccountUnitId, setAddAccountUnitId] = useState<string | null>(null);
  const [addOfficerName, setAddOfficerName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addConfirmPassword, setAddConfirmPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [showAddConfirmPassword, setShowAddConfirmPassword] = useState(false);
  const [isAddingAccount, setIsAddingAccount] = useState(false);
  const [addAccountErrorMsg, setAddAccountErrorMsg] = useState<string | null>(null);

  // Inline delete confirmation states (accounts & non-HQ units)
  const [deleteConfirmAccountId, setDeleteConfirmAccountId] = useState<number | null>(null);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountErrorMsg, setDeleteAccountErrorMsg] = useState<string | null>(null);
  const [deleteConfirmUnitId, setDeleteConfirmUnitId] = useState<string | null>(null);
  const [isDeletingUnit, setIsDeletingUnit] = useState(false);
  const [deleteUnitErrorMsg, setDeleteUnitErrorMsg] = useState<string | null>(null);

  const loadDirectory = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/puskesmas/directory');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data?.error || 'Gagal memuat daftar unit Puskesmas.');
        return;
      }
      const nextUnits: DirectoryUnit[] = Array.isArray(data.units) ? data.units : [];
      setUnits(nextUnits);
      onUnitsUpdated?.(nextUnits);
    } catch {
      setErrorMsg('Gagal menghubungi server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSuccessMsg(null);
      setErrorMsg(null);
      setShowPassword(false);
      setShowConfirmPassword(false);
      setResetTargetId(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setDeleteConfirmAccountId(null);
      setDeleteAccountErrorMsg(null);
      setDeleteConfirmUnitId(null);
      setDeleteUnitErrorMsg(null);
      loadDirectory();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!unitName.trim() || !kecamatan.trim() || !kabupaten.trim() || !provinsi.trim() || !officerName.trim() || !email.trim()) {
      setErrorMsg('Lengkapi nama Puskesmas, wilayah, nama petugas, dan email login.');
      return;
    }

    if (password && password.length < 6) {
      setErrorMsg('Kata sandi minimal harus 6 karakter.');
      return;
    }

    if ((password || confirmPassword) && password !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok. Pastikan kedua kolom sandi sama.');
      return;
    }

    const villageNames = villagesRaw
      .split(/[\n,]+/)
      .map((v) => v.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const res = await apiFetch('/api/puskesmas/accounts', {
        method: 'POST',
        body: JSON.stringify({
          unitName: unitName.trim(),
          kecamatan: kecamatan.trim(),
          kabupaten: kabupaten.trim(),
          provinsi: provinsi.trim(),
          phone: phone.trim(),
          officerName: officerName.trim(),
          email: email.trim(),
          password: password || undefined,
          villageNames,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data?.error || 'Gagal menambahkan akun Puskesmas.');
        return;
      }

      const createdName = unitName.trim();
      setUnits(Array.isArray(data.units) ? data.units : units);
      setSuccessMsg(
        `Akun ${createdName} (${email.trim()}) berhasil dibuat dengan ruang data terpisah! Petugas terkait kini dapat Log In menggunakan email tersebut.`
      );
      onAccountCreated?.(createdName);

      // Reset form
      setUnitName('');
      setKecamatan('');
      setPhone('');
      setOfficerName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setVillagesRaw('');
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan saat membuat akun baru.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleResetForm = (accountId: number) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setResetErrorMsg(null);
    setResetSuccessNotice(null);
    setSecretInfoAccountId(null);
    setDeleteConfirmAccountId(null);
    setDeleteAccountErrorMsg(null);
    if (resetTargetId === accountId) {
      setResetTargetId(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setShowResetNewPassword(false);
      setShowResetConfirmPassword(false);
      return;
    }
    setResetTargetId(accountId);
    setResetNewPassword('');
    setResetConfirmPassword('');
    setShowResetNewPassword(false);
    setShowResetConfirmPassword(false);
  };

  const handleConfirmResetPassword = async (accountId: number, accountEmail: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setResetErrorMsg(null);
    setResetSuccessNotice(null);

    if (resetNewPassword.length < 6 || resetNewPassword.length > 128) {
      const msg = 'Kata sandi baru harus terdiri dari 6 hingga 128 karakter.';
      setResetErrorMsg(msg);
      setErrorMsg(msg);
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      const msg = 'Konfirmasi kata sandi tidak cocok. Pastikan kedua kolom sandi sama.';
      setResetErrorMsg(msg);
      setErrorMsg(msg);
      return;
    }

    setIsResettingPassword(true);
    try {
      const res = await apiFetch(`/api/puskesmas/accounts/${accountId}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({
          newPassword: resetNewPassword,
          confirmPassword: resetConfirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = data?.error || 'Gagal mengatur ulang kata sandi akun.';
        setResetErrorMsg(err);
        setErrorMsg(err);
        return;
      }

      const nextUnits: DirectoryUnit[] = Array.isArray(data.units) ? data.units : units;
      setUnits(nextUnits);
      onUnitsUpdated?.(nextUnits);
      const okMsg = data?.message || `Kata sandi untuk ${accountEmail} berhasil disimpan.`;
      setSuccessMsg(okMsg);
      setResetSuccessNotice({ accountId, message: okMsg });
      setResetTargetId(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setShowResetNewPassword(false);
      setShowResetConfirmPassword(false);
    } catch {
      const err = 'Terjadi kesalahan jaringan saat mengatur ulang kata sandi.';
      setResetErrorMsg(err);
      setErrorMsg(err);
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleToggleAddAccountForm = (targetUnitId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setAddAccountErrorMsg(null);
    setResetTargetId(null);
    setDeleteConfirmAccountId(null);
    setDeleteConfirmUnitId(null);
    setDeleteUnitErrorMsg(null);
    if (addAccountUnitId === targetUnitId) {
      setAddAccountUnitId(null);
      return;
    }
    setAddAccountUnitId(targetUnitId);
    setAddOfficerName('');
    setAddEmail('');
    setAddPassword('');
    setAddConfirmPassword('');
    setShowAddPassword(false);
    setShowAddConfirmPassword(false);
  };

  const handleAddAccountToUnit = async (targetUnit: DirectoryUnit) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setAddAccountErrorMsg(null);

    if (!addOfficerName.trim() || !addEmail.trim() || !addEmail.includes('@')) {
      const msg = 'Lengkapi nama petugas dan alamat email login yang valid.';
      setAddAccountErrorMsg(msg);
      setErrorMsg(msg);
      return;
    }
    if (addPassword && addPassword.length < 6) {
      const msg = 'Kata sandi minimal harus 6 karakter.';
      setAddAccountErrorMsg(msg);
      setErrorMsg(msg);
      return;
    }
    if ((addPassword || addConfirmPassword) && addPassword !== addConfirmPassword) {
      const msg = 'Konfirmasi kata sandi tidak cocok. Pastikan kedua kolom sandi sama.';
      setAddAccountErrorMsg(msg);
      setErrorMsg(msg);
      return;
    }

    setIsAddingAccount(true);
    try {
      const res = await apiFetch(`/api/puskesmas/units/${encodeURIComponent(targetUnit.id)}/accounts`, {
        method: 'POST',
        body: JSON.stringify({
          officerName: addOfficerName.trim(),
          email: addEmail.trim(),
          password: addPassword || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Gagal menambahkan akun petugas pada unit ini.';
        setAddAccountErrorMsg(msg);
        setErrorMsg(msg);
        return;
      }

      const nextUnits: DirectoryUnit[] = Array.isArray(data.units) ? data.units : units;
      setUnits(nextUnits);
      onUnitsUpdated?.(nextUnits);
      setSuccessMsg(
        data?.message || `Akun ${addEmail.trim()} berhasil ditambahkan ke ${targetUnit.name}.`
      );
      onAccountCreated?.(targetUnit.name);
      setAddAccountUnitId(null);
      setAddOfficerName('');
      setAddEmail('');
      setAddPassword('');
      setAddConfirmPassword('');
      setShowAddPassword(false);
      setShowAddConfirmPassword(false);
    } catch {
      const msg = 'Terjadi kesalahan jaringan saat menambahkan akun petugas.';
      setAddAccountErrorMsg(msg);
      setErrorMsg(msg);
    } finally {
      setIsAddingAccount(false);
    }
  };

  const superAdminCount = units.reduce(
    (acc, unit) => acc + unit.accounts.filter((a) => a.role === 'super_admin').length,
    0
  );

  const handleToggleDeleteAccount = (accountId: number) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeleteAccountErrorMsg(null);
    setResetTargetId(null);
    setSecretInfoAccountId(null);
    setDeleteConfirmAccountId((prev) => (prev === accountId ? null : accountId));
  };

  const handleConfirmDeleteAccount = async (accountId: number, accountEmail: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeleteAccountErrorMsg(null);
    setIsDeletingAccount(true);
    try {
      const res = await apiFetch(`/api/puskesmas/accounts/${accountId}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Gagal menghapus akun tersebut.';
        setDeleteAccountErrorMsg(msg);
        setErrorMsg(msg);
        return;
      }

      const nextUnits: DirectoryUnit[] = Array.isArray(data.units) ? data.units : units;
      setUnits(nextUnits);
      onUnitsUpdated?.(nextUnits);
      setSuccessMsg(data?.message || `Akun ${accountEmail} berhasil dihapus.`);
      setDeleteConfirmAccountId(null);
    } catch {
      const msg = 'Terjadi kesalahan jaringan saat menghapus akun.';
      setDeleteAccountErrorMsg(msg);
      setErrorMsg(msg);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleToggleDeleteUnit = (unitId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeleteUnitErrorMsg(null);
    setAddAccountUnitId(null);
    setDeleteConfirmAccountId(null);
    setDeleteConfirmUnitId((prev) => (prev === unitId ? null : unitId));
  };

  const handleConfirmDeleteUnit = async (targetUnit: DirectoryUnit) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeleteUnitErrorMsg(null);
    setIsDeletingUnit(true);
    try {
      const res = await apiFetch(`/api/puskesmas/units/${encodeURIComponent(targetUnit.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Gagal menghapus unit Puskesmas.';
        setDeleteUnitErrorMsg(msg);
        setErrorMsg(msg);
        return;
      }

      const nextUnits: DirectoryUnit[] = Array.isArray(data.units) ? data.units : [];
      setUnits(nextUnits);
      onUnitsUpdated?.(nextUnits);
      onUnitDeleted?.(targetUnit.id, nextUnits);
      setSuccessMsg(data?.message || `Unit ${targetUnit.name} berhasil dihapus.`);
      setDeleteConfirmUnitId(null);
    } catch {
      const msg = 'Terjadi kesalahan jaringan saat menghapus unit Puskesmas.';
      setDeleteUnitErrorMsg(msg);
      setErrorMsg(msg);
    } finally {
      setIsDeletingUnit(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/25 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold">Dinas Kesehatan — Kelola Unit &amp; Akun</h3>
              <p className="text-xs text-slate-300">
                1 akun Admin Utama menaungi Puskesmas, Rumah Sakit, Labkesda, &amp; unit lainnya (1 akun per unit, data terisolasi)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {errorMsg && (
            <div className="sticky top-0 z-20 p-3 bg-rose-50 border border-rose-300 shadow-sm rounded-xl text-xs font-semibold text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="sticky top-0 z-20 p-3 bg-emerald-50 border border-emerald-300 shadow-sm rounded-xl text-xs font-semibold text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Create New Puskesmas Form */}
          <form onSubmit={handleCreateUnit} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <UserPlus className="w-4 h-4 text-emerald-700" />
              <span>Tambah Unit Baru &amp; Akun Login (1 Unit = 1 Akun)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Unit (Puskesmas / RS / Labda / Lainnya) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="Contoh: UPT Puskesmas Lawawoi, RSUD, Labkesda"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kecamatan <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={kecamatan}
                  onChange={(e) => setKecamatan(e.target.value)}
                  placeholder="Contoh: Watang Pulu"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kabupaten / Kota <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={kabupaten}
                  onChange={(e) => setKabupaten(e.target.value)}
                  placeholder="Contoh: Kab. / Kota ..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Provinsi <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={provinsi}
                  onChange={(e) => setProvinsi(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Petugas Surveilans <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={officerName}
                  onChange={(e) => setOfficerName(e.target.value)}
                  placeholder="Nama lengkap & gelar petugas"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <span>No. HP / Call Center</span>
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08xx-xxxx-xxxx"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                  <Mail className="w-3.5 h-3.5 text-slate-500" />
                  <span>Email Login Puskesmas <span className="text-rose-600">*</span></span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="surveilans.lawawoi@gmail.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Kata Sandi Login (Opsional jika pakai Google)</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter..."
                    className="w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm bg-white font-mono focus:ring-2 focus:ring-emerald-600 outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Konfirmasi Ulang Kata Sandi</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi..."
                    className={`w-full pl-3 pr-10 py-2 border rounded-lg text-sm bg-white font-mono focus:ring-2 outline-hidden ${
                      confirmPassword.length > 0 && password !== confirmPassword
                        ? 'border-rose-400 focus:ring-rose-500'
                        : confirmPassword.length > 0 && password === confirmPassword
                          ? 'border-emerald-400 focus:ring-emerald-600'
                          : 'border-slate-300 focus:ring-emerald-600'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi kata sandi' : 'Lihat konfirmasi kata sandi'}
                    title={showConfirmPassword ? 'Sembunyikan konfirmasi kata sandi' : 'Lihat konfirmasi kata sandi'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword.length > 0 && (
                  <p
                    className={`mt-1 text-[11px] font-semibold ${
                      password === confirmPassword ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {password === confirmPassword ? 'Kata sandi cocok' : 'Kata sandi belum cocok'}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                <span>Daftar Desa / Kelurahan Wilayah Kerja (pisahkan dengan koma)</span>
              </label>
              <textarea
                rows={2}
                value={villagesRaw}
                onChange={(e) => setVillagesRaw(e.target.value)}
                placeholder="Contoh: Kelurahan Lawawoi, Kelurahan Bangkai, Desa Mattirotasi, Desa Ciro-ciroe"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                <span>{isSubmitting ? 'Menyimpan Unit...' : 'Buat Akun Unit'}</span>
              </button>
            </div>
          </form>

          {/* Directory List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700" />
                <span>Daftar Unit Terdaftar ({units.length})</span>
              </h4>
              <button
                type="button"
                onClick={loadDirectory}
                disabled={isLoading}
                className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                {isLoading ? 'Memuat...' : 'Muat Ulang'}
              </button>
            </div>

            {isLoading && units.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memuat direktori Puskesmas...</span>
              </div>
            ) : (
              <>
                {currentPuskesmasId === 'all' && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      Mode Rekap aktif: <strong>Semua Unit</strong> sedang dipantau (baca-saja). Klik <strong>Buka Data Unit</strong> pada salah satu kartu untuk memantau atau mengedit unit tersebut.
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {units.map((u) => {
                    const isCurrent = u.id === currentPuskesmasId;
                    const isHq = Boolean(u.isHeadquarters || u.code === 'dinkes');
                    const isAddOpen = addAccountUnitId === u.id;
                    return (
                      <div
                        key={u.id}
                        className={`p-4 rounded-xl border ${
                          isHq
                            ? 'md:col-span-2 border-slate-800 bg-slate-900/5'
                            : isCurrent
                            ? 'border-emerald-400 bg-emerald-50/40'
                            : 'border-slate-200 bg-white'
                        } space-y-2.5`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-extrabold text-slate-900">{u.name}</span>
                              {isHq && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold shrink-0">
                                  <ShieldCheck className="w-3 h-3" /> Admin Utama
                                </span>
                              )}
                              {isCurrent && !isHq && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                                  <ShieldCheck className="w-3 h-3" /> Sedang Dipantau
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {isHq ? `${u.kabupaten}, ${u.provinsi}` : [formatKecamatanLabel(u.kecamatan), u.kabupaten].filter(Boolean).join(', ')}
                            </div>
                          </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isHq && onSelectUnit && !isCurrent && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectUnit(u);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <span>Buka Data Unit</span>
                            </button>
                          )}
                          {u.accounts.length === 0 && (
                            <button
                              type="button"
                              onClick={() => handleToggleAddAccountForm(u.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                                isAddOpen
                                  ? 'bg-slate-200 border-slate-300 text-slate-800'
                                  : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                              }`}
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>{isAddOpen ? 'Batal' : '+ Tambah Akun'}</span>
                            </button>
                          )}
                          {!isHq && (
                            <button
                              type="button"
                              onClick={() => handleToggleDeleteUnit(u.id)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                                deleteConfirmUnitId === u.id
                                  ? 'bg-slate-200 border-slate-300 text-slate-800'
                                  : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                              }`}
                              title={`Hapus unit ${u.name}`}
                              aria-label={`Hapus unit ${u.name}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{deleteConfirmUnitId === u.id ? 'Batal' : 'Hapus Unit'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {!isHq && (
                        <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
                          <span>Kasus IBS: <strong>{u.totalCases}</strong></span>
                          <span>&bull;</span>
                          <span>Laporan EBS: <strong>{u.totalEbs}</strong></span>
                        </div>
                      )}

                      {!isHq && deleteConfirmUnitId === u.id && (
                        <div className="p-3 rounded-lg bg-rose-50 border border-rose-300 space-y-2.5">
                          <div className="flex items-start gap-2 text-xs text-rose-900 leading-relaxed">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-bold">Konfirmasi Hapus Unit</p>
                              <p className="mt-0.5">
                                Yakin ingin menghapus unit <strong>{u.name}</strong> beserta{' '}
                                <strong>{u.accounts.length} akun login</strong>,{' '}
                                <strong>{u.totalCases} kasus IBS</strong>, dan{' '}
                                <strong>{u.totalEbs} laporan EBS</strong>? Tindakan ini tidak dapat dibatalkan.
                              </p>
                            </div>
                          </div>
                          {deleteUnitErrorMsg && (
                            <div className="p-2 bg-white border border-rose-300 rounded-md text-[11px] font-semibold text-rose-800">
                              {deleteUnitErrorMsg}
                            </div>
                          )}
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isDeletingUnit}
                              onClick={() => handleToggleDeleteUnit(u.id)}
                              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingUnit}
                              onClick={() => handleConfirmDeleteUnit(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isDeletingUnit ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              <span>{isDeletingUnit ? 'Menghapus...' : 'Ya, Hapus Unit'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {isAddOpen && u.accounts.length === 0 && (
                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                          <div className="text-[11px] font-bold text-slate-800">
                            Tambah Akun Login untuk {u.name}
                          </div>
                          {addAccountErrorMsg && (
                            <div className="p-2 bg-rose-50 border border-rose-200 rounded-md text-[11px] font-semibold text-rose-800 flex items-start gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                              <span>{addAccountErrorMsg}</span>
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={addOfficerName}
                              onChange={(e) => setAddOfficerName(e.target.value)}
                              placeholder="Nama lengkap & gelar petugas"
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                            />
                            <input
                              type="email"
                              value={addEmail}
                              onChange={(e) => setAddEmail(e.target.value)}
                              placeholder="Email login petugas"
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                            />
                            <div className="relative">
                              <input
                                type={showAddPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                value={addPassword}
                                onChange={(e) => setAddPassword(e.target.value)}
                                placeholder="Kata sandi (opsional jika Google)"
                                className="w-full pl-2.5 pr-8 py-1.5 border border-slate-300 rounded-md text-xs bg-white font-mono focus:ring-2 focus:ring-emerald-600 outline-hidden"
                              />
                              <button
                                type="button"
                                onClick={() => setShowAddPassword((v) => !v)}
                                aria-label={showAddPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                {showAddPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                            <div className="relative">
                              <input
                                type={showAddConfirmPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                value={addConfirmPassword}
                                onChange={(e) => setAddConfirmPassword(e.target.value)}
                                placeholder="Konfirmasi ulang sandi"
                                className={`w-full pl-2.5 pr-8 py-1.5 border rounded-md text-xs bg-white font-mono focus:ring-2 outline-hidden ${
                                  addConfirmPassword.length > 0 && addPassword !== addConfirmPassword
                                    ? 'border-rose-400 focus:ring-rose-500'
                                    : addConfirmPassword.length > 0 && addPassword === addConfirmPassword
                                    ? 'border-emerald-400 focus:ring-emerald-600'
                                    : 'border-slate-300 focus:ring-emerald-600'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowAddConfirmPassword((v) => !v)}
                                aria-label={showAddConfirmPassword ? 'Sembunyikan konfirmasi sandi' : 'Lihat konfirmasi sandi'}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                {showAddConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                          {addConfirmPassword.length > 0 && (
                            <p
                              className={`text-[10px] font-semibold ${
                                addPassword === addConfirmPassword ? 'text-emerald-700' : 'text-rose-600'
                              }`}
                            >
                              {addPassword === addConfirmPassword ? 'Kata sandi cocok' : 'Kata sandi belum cocok'}
                            </p>
                          )}
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleAddAccountForm(u.id)}
                              className="px-2.5 py-1 rounded-md border border-slate-300 text-[11px] font-bold text-slate-600 hover:bg-white cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={isAddingAccount}
                              onClick={() => handleAddAccountToUnit(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isAddingAccount && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>Simpan Akun</span>
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        {u.accounts.length === 0 ? (
                          <div className="text-[11px] text-slate-500 italic">
                            Belum ada akun login untuk unit ini. Klik <strong>+ Tambah Akun</strong> untuk menetapkan 1 akun unit.
                          </div>
                        ) : u.accounts.map((acc) => {
                          const isResetOpen = resetTargetId === acc.id;
                          const isSecretInfoOpen = secretInfoAccountId === acc.id;
                          const isDeleteOpen = deleteConfirmAccountId === acc.id;
                          const isSelf = currentUserId !== undefined && acc.id === currentUserId;
                          const isLastSuperAdmin = acc.role === 'super_admin' && superAdminCount <= 1;
                          const cannotDelete = isSelf || isLastSuperAdmin;
                          const inlineSuccess =
                            resetSuccessNotice && resetSuccessNotice.accountId === acc.id
                              ? resetSuccessNotice.message
                              : null;
                          return (
                            <div key={acc.id} className="space-y-2">
                              <div className="text-[11px] flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-slate-700">
                                <span className="font-semibold truncate">{acc.email}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {acc.managedByEnv ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSecretInfoAccountId((prev) => (prev === acc.id ? null : acc.id))
                                      }
                                      className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded font-bold cursor-pointer transition-colors bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300"
                                      title="Kata sandi login Admin Utama dikelola oleh Secret ADMIN_PASSWORD"
                                    >
                                      <Lock className="w-2.5 h-2.5" />
                                      <span>Dikelola Secret</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleResetForm(acc.id)}
                                      className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                                        isResetOpen
                                          ? 'bg-slate-200 text-slate-800'
                                          : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                                      }`}
                                    >
                                      <KeyRound className="w-2.5 h-2.5" />
                                      <span>{isResetOpen ? 'Batal' : acc.hasPassword ? 'Reset Sandi' : 'Atur Sandi'}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={cannotDelete}
                                    onClick={() => handleToggleDeleteAccount(acc.id)}
                                    title={
                                      isSelf
                                        ? 'Akun yang sedang Anda gunakan tidak dapat dihapus'
                                        : isLastSuperAdmin
                                        ? 'Minimal harus tersisa satu akun Admin Utama'
                                        : `Hapus akun ${acc.email}`
                                    }
                                    aria-label={`Hapus akun ${acc.email}`}
                                    className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded font-bold transition-colors border ${
                                      cannotDelete
                                        ? 'bg-slate-50 border-slate-200 text-slate-300 cursor-not-allowed'
                                        : isDeleteOpen
                                        ? 'bg-slate-200 border-slate-300 text-slate-800 cursor-pointer'
                                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 cursor-pointer'
                                    }`}
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                    <span>{isDeleteOpen ? 'Batal' : 'Hapus'}</span>
                                  </button>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">
                                    {acc.role === 'super_admin' ? 'Admin Utama' : 'Admin Unit'}
                                  </span>
                                </div>
                              </div>

                              {isDeleteOpen && !cannotDelete && (
                                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 space-y-2">
                                  <div className="flex items-start gap-2 text-[11px] text-rose-900 leading-relaxed">
                                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                    <span>
                                      Yakin ingin menghapus akun <strong>{acc.email}</strong> dari{' '}
                                      <strong>{u.name}</strong>? Seluruh sesi login aktif akun ini akan langsung
                                      diakhiri.
                                      {acc.role === 'super_admin' && (
                                        <>
                                          {' '}
                                          <strong>(Akun ini memiliki hak Admin Utama.)</strong>
                                        </>
                                      )}
                                    </span>
                                  </div>
                                  {deleteAccountErrorMsg && (
                                    <div className="p-2 bg-white border border-rose-300 rounded-md text-[11px] font-semibold text-rose-800">
                                      {deleteAccountErrorMsg}
                                    </div>
                                  )}
                                  <div className="flex justify-end gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isDeletingAccount}
                                      onClick={() => handleToggleDeleteAccount(acc.id)}
                                      className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeletingAccount}
                                      onClick={() => handleConfirmDeleteAccount(acc.id, acc.email)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      {isDeletingAccount ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Trash2 className="w-3 h-3" />
                                      )}
                                      <span>{isDeletingAccount ? 'Menghapus...' : 'Ya, Hapus Akun'}</span>
                                    </button>
                                  </div>
                                </div>
                              )}

                              {isSecretInfoOpen && acc.managedByEnv && (
                                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed flex items-start gap-2">
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                                  <span>
                                    Kata sandi login Admin Utama sedang dikelola oleh Secret server (<strong>ADMIN_PASSWORD</strong>). Untuk menggantinya, ubah nilai <strong>ADMIN_PASSWORD</strong> melalui <strong>Settings → Secrets</strong>. Login menggunakan Akun Google tetap berfungsi langsung.
                                  </span>
                                </div>
                              )}

                              {inlineSuccess && !isResetOpen && (
                                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900 flex items-start gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{inlineSuccess}</span>
                                </div>
                              )}

                              {isResetOpen && !acc.managedByEnv && (
                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                                  <div className="text-[11px] font-bold text-slate-700">
                                    Tetapkan sandi baru untuk <span className="text-slate-900">{acc.email}</span>
                                  </div>
                                  {resetErrorMsg && (
                                    <div className="p-2 bg-rose-50 border border-rose-200 rounded-md text-[11px] font-semibold text-rose-800 flex items-start gap-1.5">
                                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                      <span>{resetErrorMsg}</span>
                                    </div>
                                  )}
                                  <div className="relative">
                                    <input
                                      type={showResetNewPassword ? 'text' : 'password'}
                                      autoComplete="new-password"
                                      value={resetNewPassword}
                                      onChange={(e) => {
                                        setResetNewPassword(e.target.value);
                                        if (resetErrorMsg) setResetErrorMsg(null);
                                      }}
                                      placeholder="Sandi baru (min. 6 karakter)"
                                      className="w-full pl-2.5 pr-8 py-1.5 border border-slate-300 rounded-md text-xs bg-white font-mono focus:ring-2 focus:ring-emerald-600 outline-hidden"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowResetNewPassword((v) => !v)}
                                      aria-label={showResetNewPassword ? 'Sembunyikan sandi baru' : 'Lihat sandi baru'}
                                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    >
                                      {showResetNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                  <div className="relative">
                                    <input
                                      type={showResetConfirmPassword ? 'text' : 'password'}
                                      autoComplete="new-password"
                                      value={resetConfirmPassword}
                                      onChange={(e) => {
                                        setResetConfirmPassword(e.target.value);
                                        if (resetErrorMsg) setResetErrorMsg(null);
                                      }}
                                      placeholder="Konfirmasi ulang sandi baru"
                                      className={`w-full pl-2.5 pr-8 py-1.5 border rounded-md text-xs bg-white font-mono focus:ring-2 outline-hidden ${
                                        resetConfirmPassword.length > 0 && resetNewPassword !== resetConfirmPassword
                                          ? 'border-rose-400 focus:ring-rose-500'
                                          : resetConfirmPassword.length > 0 && resetNewPassword === resetConfirmPassword
                                          ? 'border-emerald-400 focus:ring-emerald-600'
                                          : 'border-slate-300 focus:ring-emerald-600'
                                      }`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowResetConfirmPassword((v) => !v)}
                                      aria-label={showResetConfirmPassword ? 'Sembunyikan konfirmasi sandi' : 'Lihat konfirmasi sandi'}
                                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    >
                                      {showResetConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                  {resetConfirmPassword.length > 0 && (
                                    <p
                                      className={`text-[10px] font-semibold ${
                                        resetNewPassword === resetConfirmPassword ? 'text-emerald-700' : 'text-rose-600'
                                      }`}
                                    >
                                      {resetNewPassword === resetConfirmPassword ? 'Kata sandi cocok' : 'Kata sandi belum cocok'}
                                    </p>
                                  )}
                                  <div className="flex justify-end gap-1.5 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleResetForm(acc.id)}
                                      className="px-2.5 py-1 rounded-md border border-slate-300 text-[11px] font-bold text-slate-600 hover:bg-white cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isResettingPassword}
                                      onClick={() => handleConfirmResetPassword(acc.id, acc.email)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      {isResettingPassword && <Loader2 className="w-3 h-3 animate-spin" />}
                                      <span>Simpan Sandi</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
