import React, { useState, useEffect } from 'react';
import {
  X,
  UserCheck,
  KeyRound,
  Shield,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Mail,
  Phone,
  CreditCard,
  User as UserIcon,
  BadgeCheck,
  Lock,
  Building2,
  MapPin,
} from 'lucide-react';
import { User } from '../types';

interface AdminProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminUser: User;
  onSaveUser: (
    updatedUser: User,
    options?: { keepOpen?: boolean; toastTitle?: string; toastMessage?: string }
  ) => void | Promise<{ ok: boolean; error?: string } | void>;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  managedByEnv?: boolean;
  initialTab?: 'profile' | 'password';
}

export const AdminProfileModal: React.FC<AdminProfileModalProps> = ({
  isOpen,
  onClose,
  adminUser,
  onSaveUser,
  onChangePassword,
  managedByEnv = false,
  initialTab = 'profile',
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'password'>(initialTab);

  // Form states for profile data
  const [name, setName] = useState(adminUser.name);
  const [unit, setUnit] = useState(adminUser.unit || '');
  const [kecamatan, setKecamatan] = useState(adminUser.kecamatan || '');
  const [kabupaten, setKabupaten] = useState(adminUser.kabupaten || '');
  const [provinsi, setProvinsi] = useState(adminUser.provinsi || '');
  const [nip, setNip] = useState(adminUser.nip || '');
  const [roleTitle, setRoleTitle] = useState(
    adminUser.roleTitle?.toLowerCase().includes('simpus')
      ? 'Petugas Surveilans & SKDR'
      : adminUser.roleTitle || 'Petugas Surveilans & SKDR'
  );
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan'>(adminUser.gender || 'Laki-laki');
  const [phone, setPhone] = useState(adminUser.phone || '');
  const [email, setEmail] = useState(adminUser.email);

  // Form states for password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Status feedback
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync state whenever adminUser or isOpen changes
  useEffect(() => {
    if (isOpen) {
      setName(adminUser.name);
      setUnit(adminUser.unit || '');
      setKecamatan(adminUser.kecamatan || '');
      setKabupaten(adminUser.kabupaten || '');
      setProvinsi(adminUser.provinsi || '');
      setNip(adminUser.nip || '');
      setRoleTitle(
        adminUser.roleTitle?.toLowerCase().includes('simpus')
          ? 'Petugas Surveilans & SKDR'
          : adminUser.roleTitle || 'Petugas Surveilans & SKDR'
      );
      setGender(adminUser.gender || 'Laki-laki');
      setPhone(adminUser.phone || '');
      setEmail(adminUser.email);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage(null);
      setErrorMessage(null);
      setActiveTab(initialTab);
    }
  }, [isOpen, adminUser, initialTab]);

  if (!isOpen) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!name.trim()) {
      setErrorMessage('Nama Lengkap tidak boleh kosong.');
      return;
    }

    if (!unit.trim()) {
      setErrorMessage('Unit / Nama Puskesmas tidak boleh kosong.');
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setErrorMessage('Email tidak valid.');
      return;
    }

    const updated: User = {
      ...adminUser,
      name: name.trim(),
      unit: unit.trim(),
      kecamatan: kecamatan.trim(),
      kabupaten: kabupaten.trim(),
      provinsi: provinsi.trim(),
      nip: nip.trim(),
      roleTitle: roleTitle.trim() || 'Petugas Surveilans & SKDR',
      gender,
      phone: phone.trim(),
      email: email.trim(),
    };

    const result = await onSaveUser(updated);
    if (result && result.ok === false) {
      setErrorMessage(result.error || 'Gagal menyimpan perubahan profil ke server.');
      return;
    }
    onClose();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!currentPassword) {
      setErrorMessage('Masukkan password saat ini terlebih dahulu.');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMessage('Password baru minimal harus terdiri dari 6 karakter.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Konfirmasi password baru tidak cocok.');
      return;
    }

    if (!onChangePassword) {
      setErrorMessage('Layanan pembaruan password server tidak tersedia.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const result = await onChangePassword(currentPassword, newPassword);
      if (!result.ok) {
        setErrorMessage(result.error || 'Gagal memperbarui kata sandi.');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage('Password Administrator berhasil diganti dan disimpan aman di server.');
      setTimeout(() => {
        setSuccessMessage(null);
      }, 4000);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white relative">
          <button
            onClick={onClose}
            type="button"
            className="absolute right-4 top-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shadow-inner">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold">Profil Petugas Surveilans &amp; SKDR</h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Admin
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Pengaturan identitas resmi &amp; keamanan akun sistem {unit || adminUser.unit || 'Puskesmas Terpadu'}
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex gap-2 mt-4 pt-3 border-t border-slate-700/60">
            <button
              type="button"
              onClick={() => {
                setActiveTab('profile');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              Edit Data Profil
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('password');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'password'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              Ganti Password
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          {/* Feedback Messages */}
          {successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs text-emerald-800 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-semibold">{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs text-rose-800 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-semibold">{errorMessage}</span>
            </div>
          )}

          {/* TAB 1: EDIT PROFIL */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Role info card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Jabatan &amp; Unit Pengguna
                  </span>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mt-0.5">
                    <BadgeCheck className="w-4 h-4 text-emerald-600" />
                    <span>{roleTitle} &bull; <strong className="text-emerald-800">{unit || 'Unit Puskesmas'}</strong></span>
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-800 text-white">
                  SKDR
                </span>
              </div>

              {/* Unit / Nama Puskesmas */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Unit / Nama Puskesmas <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="Contoh: UPT Puskesmas ..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-semibold text-slate-900"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Dapat disesuaikan dengan nama Puskesmas lain atau Dinas Kesehatan jika digunakan di kabupaten/kota lain.
                </p>
              </div>

              {/* Wilayah Administratif: Kecamatan, Kab/Kota, Provinsi */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Wilayah Kerja &amp; Alamat Puskesmas / Faskes</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* Kecamatan */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Kecamatan <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={kecamatan}
                      onChange={(e) => setKecamatan(e.target.value)}
                      placeholder="Contoh: Nama Kecamatan"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-hidden font-medium text-slate-900 bg-white"
                    />
                  </div>

                  {/* Kab/Kota */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Kab/Kota <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={kabupaten}
                      onChange={(e) => setKabupaten(e.target.value)}
                      placeholder="Contoh: Kab. / Kota ..."
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-hidden font-medium text-slate-900 bg-white"
                    />
                  </div>

                  {/* Provinsi */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Provinsi <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={provinsi}
                      onChange={(e) => setProvinsi(e.target.value)}
                      placeholder="Contoh: Nama Provinsi"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-hidden font-medium text-slate-900 bg-white"
                    />
                  </div>
                </div>
                <div className="p-2 bg-emerald-50/70 border border-emerald-200/80 rounded-lg text-[10.5px] text-emerald-900 leading-relaxed">
                  <strong>Dukungan Multi-Daerah Nasional:</strong> Standar SKDR Kemenkes RI berlaku seragam di seluruh Indonesia. Mengubah identitas di sini akan otomatis memperbarui KOP Surat Buletin Epidemiologi, tanda tangan pertanggungjawaban kepada Bupati/Walikota, dan tautan geospasial faskes.
                </div>
              </div>

              {/* Nama Lengkap */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Lengkap &amp; Gelar <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Nama Petugas, S.K.M."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-semibold text-slate-900"
                  />
                </div>
              </div>

              {/* NIP */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  NIP (Nomor Induk Pegawai)
                </label>
                <div className="relative">
                  <CreditCard className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    placeholder="Contoh: 19900412 201705 1 003"
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-mono text-slate-900"
                  />
                </div>
              </div>

              {/* Gender / Jenis Kelamin */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jenis Kelamin (Gender) <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                      gender === 'Laki-laki'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="gender"
                      value="Laki-laki"
                      checked={gender === 'Laki-laki'}
                      onChange={() => setGender('Laki-laki')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Laki-laki (L)</span>
                  </label>

                  <label
                    className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                      gender === 'Perempuan'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="gender"
                      value="Perempuan"
                      checked={gender === 'Perempuan'}
                      onChange={() => setGender('Perempuan')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Perempuan (P)</span>
                  </label>
                </div>
              </div>

              {/* No HP & Email Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* No HP */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    No. Handphone / WhatsApp
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812-4211-9876"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-mono text-slate-900"
                    />
                  </div>
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Alamat Email Kedinasan <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="petugas@puskesmas.go.id"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Perubahan Profil</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: GANTI PASSWORD */}
          {activeTab === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Keamanan Kredensial Admin:</span>
                  {managedByEnv
                    ? 'Saat ini akun masih memakai kata sandi awal server. Anda dapat langsung menggantinya di bawah ini — kata sandi baru akan disimpan terenkripsi di database.'
                    : 'Gunakan kombinasi minimal 6 karakter. Password baru diverifikasi dan dienkripsi aman di server.'}
                </div>
              </div>

              {/* Password Saat Ini */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Password Saat Ini / Lama <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPassword ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan password admin saat ini"
                    className="w-full pl-3 pr-9 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Password Baru */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Password Baru <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full pl-3 pr-9 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Konfirmasi Password Baru */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Konfirmasi Password Baru <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password baru"
                    className="w-full pl-3 pr-9 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {newPassword && confirmPassword && (
                  <div className="mt-1 text-[11px] font-medium flex items-center gap-1">
                    {newPassword === confirmPassword ? (
                      <span className="text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Password baru cocok
                      </span>
                    ) : (
                      <span className="text-rose-600 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Password belum cocok
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingPassword || !currentPassword || !newPassword || newPassword !== confirmPassword}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{isUpdatingPassword ? 'Menyimpan...' : 'Update Password Baru'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
