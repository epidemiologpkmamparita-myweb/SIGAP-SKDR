import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  LogIn,
  Loader2,
  Building2,
  MapPin,
  LogOut,
  ArrowLeft,
} from 'lucide-react';
import { User } from '../types';
import { signInWithGoogle } from '../lib/firebase';
import { apiFetch, clearAllAuthSessionState, setAuthToken } from '../utils/authSession';
import { useDashboardTheme, getReadableTextOn, hexToRgba, isDarkColor } from '../utils/dashboardTheme';

interface LoginModalProps {
  isOpen: boolean;
  needsInitialSetup: boolean;
  needsOnboarding?: boolean;
  onboardingUser?: User | null;
  isCheckingAuth?: boolean;
  statusBanner?: string | null;
  onLoginSuccess: (payload: {
    token: string | null;
    user: User;
    managedByEnv: boolean;
    needsOnboarding?: boolean;
  }) => void;
  onOnboardingComplete?: (user: User) => void;
  onSwitchAccount?: () => void;
  currentUser: User;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  needsInitialSetup,
  needsOnboarding = false,
  onboardingUser = null,
  isCheckingAuth = false,
  statusBanner,
  onLoginSuccess,
  onOnboardingComplete,
  onSwitchAccount,
  currentUser,
}) => {
  const theme = useDashboardTheme();
  const isDarkCard = isDarkColor(theme.cardBg);
  const primaryText = getReadableTextOn(theme.primaryColor);

  const [email, setEmail] = useState(currentUser.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localStatusBanner, setLocalStatusBanner] = useState<string | null>(null);

  // Forgot password flow state
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [forgotTab, setForgotTab] = useState<'google' | 'admin'>('google');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);
  const [forgotSuccessMsg, setForgotSuccessMsg] = useState<string | null>(null);

  // Onboarding fields for brand-new Google users without an assigned Puskesmas unit
  const [unitName, setUnitName] = useState('');
  const [kecamatan, setKecamatan] = useState('');
  const [kabupaten, setKabupaten] = useState('');
  const [provinsi, setProvinsi] = useState('');
  const [phone, setPhone] = useState('');
  const [officerName, setOfficerName] = useState('');
  const [villagesRaw, setVillagesRaw] = useState('');

  useEffect(() => {
    if (isOpen) {
      setEmail(currentUser.email || '');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setErrorMsg(null);
      setLocalStatusBanner(null);
      setIsForgotMode(false);
      setForgotTab('google');
      setForgotEmail(currentUser.email || '');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setShowForgotPassword(false);
      setShowForgotConfirm(false);
      setForgotSuccessMsg(null);
    }
  }, [isOpen, needsInitialSetup, currentUser.email]);

  useEffect(() => {
    if (onboardingUser) {
      setOfficerName(onboardingUser.name || '');
      setPhone(onboardingUser.phone || '');
    }
  }, [onboardingUser]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }

    if (!password) {
      setErrorMsg('Masukkan kata sandi terlebih dahulu.');
      return;
    }

    if (needsInitialSetup) {
      if (password.length < 6) {
        setErrorMsg('Kata sandi minimal harus terdiri dari 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const endpoint = needsInitialSetup ? '/api/auth/setup' : '/api/auth/login';
      const body = needsInitialSetup
        ? { email: trimmedEmail, password, confirmPassword }
        : { email: trimmedEmail, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.token || !data?.user) {
        setErrorMsg(data?.error || 'Gagal melakukan autentikasi. Periksa kembali email dan kata sandi Anda.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onLoginSuccess({
        token: data.token,
        user: data.user,
        managedByEnv: Boolean(data.managedByEnv),
        needsOnboarding: Boolean(data.needsOnboarding),
      });
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server autentikasi. Pastikan server aktif.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setIsGoogleSubmitting(true);
    try {
      // Clear any previous session token so apiFetch uses the Firebase ID token
      setAuthToken(null);
      const credential = await signInWithGoogle();
      const idToken = await credential.user.getIdToken();

      const res = await fetch('/api/auth/status', {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.authenticated || !data?.user) {
        await clearAllAuthSessionState();
        setErrorMsg(data?.error || 'Gagal memverifikasi akun Google Anda di server.');
        return;
      }

      onLoginSuccess({
        token: null,
        user: data.user,
        managedByEnv: Boolean(data.managedByEnv),
        needsOnboarding: Boolean(data.needsOnboarding),
      });
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setErrorMsg('Popup login Google ditutup sebelum selesai.');
      } else if (err?.code === 'auth/popup-blocked') {
        setErrorMsg('Popup browser diblokir. Izinkan popup untuk melanjutkan login Google.');
      } else {
        setErrorMsg(err?.message || 'Gagal masuk dengan akun Google. Coba lagi atau gunakan Email & Sandi.');
      }
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const handleOpenForgotMode = () => {
    setErrorMsg(null);
    setForgotSuccessMsg(null);
    setLocalStatusBanner(null);
    setForgotEmail(email.trim());
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotPassword(false);
    setShowForgotConfirm(false);
    setForgotTab('google');
    setIsForgotMode(true);
  };

  const handleCloseForgotMode = () => {
    setErrorMsg(null);
    setForgotSuccessMsg(null);
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotPassword(false);
    setShowForgotConfirm(false);
    setIsForgotMode(false);
  };

  const handleResetViaGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setForgotSuccessMsg(null);

    if (forgotNewPassword.length < 6 || forgotNewPassword.length > 128) {
      setErrorMsg('Kata sandi baru harus terdiri dari 6 hingga 128 karakter.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok. Pastikan kedua kolom sandi sama.');
      return;
    }

    setIsGoogleSubmitting(true);
    try {
      setAuthToken(null);
      const credential = await signInWithGoogle();
      const idToken = await credential.user.getIdToken();

      const res = await fetch('/api/auth/reset-password-via-google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          newPassword: forgotNewPassword,
          confirmPassword: forgotConfirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      await clearAllAuthSessionState();

      if (!res.ok) {
        setErrorMsg(data?.error || 'Gagal mengatur ulang kata sandi melalui Akun Google.');
        return;
      }

      if (data?.email) {
        setEmail(String(data.email));
      }
      setPassword('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setIsForgotMode(false);
      setLocalStatusBanner(data?.message || 'Kata sandi berhasil diatur ulang. Silakan masuk dengan sandi baru Anda.');
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setErrorMsg('Popup verifikasi Google ditutup sebelum selesai.');
      } else if (err?.code === 'auth/popup-blocked') {
        setErrorMsg('Popup browser diblokir. Izinkan popup untuk melanjutkan verifikasi Google.');
      } else {
        setErrorMsg(err?.message || 'Gagal memverifikasi Akun Google untuk reset kata sandi.');
      }
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setForgotSuccessMsg(null);

    const trimmedEmail = forgotEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email login yang valid.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data?.error || 'Gagal mengirim permintaan reset kata sandi.');
        return;
      }
      setForgotSuccessMsg(
        data?.message || 'Jika email terdaftar di sistem, permintaan reset kata sandi telah diteruskan ke Administrator Utama.'
      );
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server. Pastikan koneksi internet aktif.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!unitName.trim() || !kecamatan.trim() || !kabupaten.trim() || !provinsi.trim()) {
      setErrorMsg('Nama Puskesmas, Kecamatan, Kabupaten, dan Provinsi wajib diisi.');
      return;
    }

    const villageNames = villagesRaw
      .split(/[\n,]+/)
      .map((v) => v.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const res = await apiFetch('/api/puskesmas/register', {
        method: 'POST',
        body: JSON.stringify({
          unitName: unitName.trim(),
          kecamatan: kecamatan.trim(),
          kabupaten: kabupaten.trim(),
          provinsi: provinsi.trim(),
          phone: phone.trim(),
          officerName: officerName.trim(),
          villageNames,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user) {
        setErrorMsg(data?.error || 'Gagal mendaftarkan unit Puskesmas Anda.');
        return;
      }
      onOnboardingComplete?.(data.user);
    } catch {
      setErrorMsg('Gagal terhubung ke server saat menyimpan pendaftaran Puskesmas.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="relative overflow-hidden min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 md:p-8"
      style={{ backgroundColor: theme.canvasBg }}
    >
      {/* Subtle 60%-scaled epidemiology pattern watermark with 70% original color */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-repeat bg-center opacity-[0.14] grayscale-[0.3] contrast-95 mix-blend-multiply"
        style={{
          backgroundImage:
            "url('/assets/aistudio/Glossy_Epidemiology_Science_Icon_Pattern_251dace8.png')",
          backgroundSize: 'clamp(360px, 60vw, 900px) auto',
        }}
      />
      {/* Soft center veil so logo typography and login card stay crisp */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background: `radial-gradient(ellipse 70% 66% at 50% 50%, ${hexToRgba(
            theme.canvasBg,
            0.8
          )} 0%, ${hexToRgba(theme.canvasBg, 0.26)} 58%, transparent 100%)`,
        }}
      />

      <div className="relative z-10 w-full max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-center gap-6 md:gap-9 lg:gap-14">
        {/* Institution Logo — Trimmed for exact optical symmetry beside Auth Card */}
        <div className="flex items-center justify-center shrink-0">
          <img
            src="/siaga-logo.png"
            alt="SIAGA — Sistem Informasi dan Analisis Pencegahan Penyakit"
            className="w-[175px] sm:w-[200px] md:w-[240px] lg:w-[305px] h-auto object-contain select-none"
          />
        </div>

        {/* Symmetrical Vertical Divider on Desktop */}
        <div
          className="hidden md:block w-px h-72 lg:h-80 shrink-0"
          style={{ backgroundColor: hexToRgba(theme.primaryColor, 0.14) }}
        />

        {/* Single-Elevation Auth Card */}
        <div
          className="w-full max-w-md md:w-[370px] lg:w-[430px] shrink-0 rounded-2xl border overflow-hidden shadow-sm"
          style={{
            backgroundColor: isDarkCard ? '#FFFFFF' : theme.cardBg,
            borderColor: '#E2E8F0',
          }}
        >
          {/* Card Top Bar */}
          <div
            className="px-6 py-4 border-b border-slate-200 text-center"
            style={{ backgroundColor: theme.topBarBg, color: getReadableTextOn(theme.topBarBg) }}
          >
            <div className="flex items-center justify-center gap-2">
              {needsOnboarding ? (
                <Building2 className="w-4 h-4 shrink-0" />
              ) : needsInitialSetup || isForgotMode ? (
                <KeyRound className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              )}
              <h2 className="text-base font-bold tracking-tight">
                {needsOnboarding
                  ? 'Daftarkan Unit Puskesmas'
                  : needsInitialSetup
                  ? 'Aktivasi Kata Sandi Admin'
                  : isForgotMode
                  ? 'Pemulihan Kata Sandi'
                  : 'Masuk'}
              </h2>
            </div>
            <p className="text-xs opacity-80 mt-0.5">
              {needsOnboarding
                ? `Lengkapi data unit untuk akun ${onboardingUser?.email || ''}.`
                : needsInitialSetup
                ? 'Tetapkan kata sandi awal administrator.'
                : isForgotMode
                ? 'Atur ulang kata sandi melalui Google atau Dinas Kesehatan.'
                : 'Masuk ke ruang kerja unit Anda.'}
            </p>
          </div>

          {/* Card Body */}
          <div className="p-6 space-y-4">
            {isCheckingAuth ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-600">
                <Loader2 className="w-6 h-6 animate-spin" style={{ color: theme.primaryColor }} />
                <p className="text-xs font-semibold">Memeriksa status autentikasi server...</p>
              </div>
            ) : needsOnboarding ? (
              <>
                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleOnboardingSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nama Unit Puskesmas <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={unitName}
                      onChange={(e) => setUnitName(e.target.value)}
                      placeholder="Contoh: UPT Puskesmas Lawawoi"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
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
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Provinsi <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={provinsi}
                        onChange={(e) => setProvinsi(e.target.value)}
                        placeholder="Contoh: Nama Provinsi"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">No. HP / Call Center</label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="08xx-xxxx-xxxx"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Nama Petugas Surveilans</label>
                    <input
                      type="text"
                      value={officerName}
                      onChange={(e) => setOfficerName(e.target.value)}
                      placeholder="Nama lengkap & gelar"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Desa / Kelurahan Wilayah Kerja (pisahkan koma)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={villagesRaw}
                      onChange={(e) => setVillagesRaw(e.target.value)}
                      placeholder="Contoh: Kelurahan Lawawoi, Kelurahan Bangkai, Desa Carawali"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white focus:ring-2 focus:ring-emerald-600 outline-hidden"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 rounded-xl text-sm font-bold transition-opacity hover:opacity-92 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    style={{ backgroundColor: theme.primaryColor, color: primaryText }}
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Building2 className="w-4 h-4" />}
                    <span>{isSubmitting ? 'Menyimpan Unit...' : 'Aktifkan Ruang Data Puskesmas'}</span>
                  </button>
                </form>

                {onSwitchAccount && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    className="w-full py-2 px-3 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Ganti Akun / Kembali ke Log In</span>
                  </button>
                )}
              </>
            ) : isForgotMode && !needsInitialSetup ? (
              <div className="space-y-4">
                {/* Recovery Method Tabs */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotTab('google');
                      setErrorMsg(null);
                      setForgotSuccessMsg(null);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      forgotTab === 'google'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Via Akun Google
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotTab('admin');
                      setErrorMsg(null);
                      setForgotSuccessMsg(null);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      forgotTab === 'admin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Minta Dinas Kesehatan
                  </button>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {forgotSuccessMsg && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-900 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{forgotSuccessMsg}</span>
                  </div>
                )}

                {forgotTab === 'google' ? (
                  <form onSubmit={handleResetViaGoogle} className="space-y-3.5">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Buat kata sandi baru, lalu verifikasi kepemilikan email melalui popup Akun Google Anda.
                    </p>

                    <div>
                      <label htmlFor="skdr-forgot-new-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                        Kata Sandi Baru
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          id="skdr-forgot-new-password"
                          type={showForgotPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={forgotNewPassword}
                          onChange={(e) => {
                            setForgotNewPassword(e.target.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          placeholder="Minimal 6 karakter..."
                          className="w-full pl-9 pr-10 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 font-mono focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-hidden bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotPassword((v) => !v)}
                          aria-label={showForgotPassword ? 'Sembunyikan kata sandi baru' : 'Lihat kata sandi baru'}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                        >
                          {showForgotPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="skdr-forgot-confirm-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                        Konfirmasi Ulang Kata Sandi Baru
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          id="skdr-forgot-confirm-password"
                          type={showForgotConfirm ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={forgotConfirmPassword}
                          onChange={(e) => {
                            setForgotConfirmPassword(e.target.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          placeholder="Ulangi kata sandi baru..."
                          className={`w-full pl-9 pr-10 py-2 border rounded-lg text-sm text-slate-900 font-mono focus:ring-2 outline-hidden bg-white ${
                            forgotConfirmPassword.length > 0 && forgotNewPassword !== forgotConfirmPassword
                              ? 'border-rose-400 focus:ring-rose-500'
                              : forgotConfirmPassword.length > 0 && forgotNewPassword === forgotConfirmPassword
                              ? 'border-emerald-400 focus:ring-emerald-600'
                              : 'border-slate-300 focus:ring-emerald-600 focus:border-emerald-600'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotConfirm((v) => !v)}
                          aria-label={showForgotConfirm ? 'Sembunyikan konfirmasi kata sandi' : 'Lihat konfirmasi kata sandi'}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                        >
                          {showForgotConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {forgotConfirmPassword.length > 0 && (
                        <p className="mt-1.5 text-xs font-semibold flex items-center gap-1">
                          {forgotNewPassword === forgotConfirmPassword ? (
                            <span className="text-emerald-700 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Kata sandi cocok
                            </span>
                          ) : (
                            <span className="text-rose-600 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5" /> Kata sandi belum cocok
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isGoogleSubmitting || isSubmitting}
                      className="w-full py-2.5 px-4 rounded-xl text-sm font-bold transition-opacity hover:opacity-92 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                      style={{ backgroundColor: theme.primaryColor, color: primaryText }}
                    >
                      {isGoogleSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Memverifikasi Google...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-4 h-4" />
                          <span>Verifikasi Google & Simpan Sandi</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleForgotRequest} className="space-y-3.5">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Jika akun unit Puskesmas tidak memakai Google, kirim permintaan reset sandi agar Admin Utama Dinas Kesehatan menetapkannya melalui menu Kelola Unit &amp; Akun.
                    </p>

                    <div>
                      <label htmlFor="skdr-forgot-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                        Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          id="skdr-forgot-email"
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => {
                            setForgotEmail(e.target.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          placeholder="nama.puskesmas@email.com"
                          className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 font-medium focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-hidden bg-white"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || isGoogleSubmitting}
                      className="w-full py-2.5 px-4 rounded-xl text-sm font-bold transition-opacity hover:opacity-92 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                      style={{ backgroundColor: theme.primaryColor, color: primaryText }}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Mengirim Permintaan...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="w-4 h-4" />
                          <span>Kirim Permintaan Reset</span>
                        </>
                      )}
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={handleCloseForgotMode}
                  className="w-full py-2 px-3 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Halaman Log In</span>
                </button>
              </div>
            ) : (
              <>
                {(localStatusBanner || statusBanner) && !errorMsg && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-900 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{localStatusBanner || statusBanner}</span>
                  </div>
                )}

                {needsInitialSetup && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
                    <strong className="block font-bold mb-0.5">Pengaturan Awal Keamanan:</strong>
                    Belum ada kata sandi server yang terpasang. Tetapkan kata sandi Anda pada form di bawah untuk
                    aktivasi langsung, atau masuk menggunakan akun Google administrator.
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Email Input */}
                  <div>
                    <label htmlFor="skdr-login-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        id="skdr-login-email"
                        type="text"
                        autoComplete="username"
                        required
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder="nama.puskesmas@email.com"
                        className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 font-medium focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-hidden bg-white"
                      />
                    </div>
                  </div>

                  {/* Password Input */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label htmlFor="skdr-login-password" className="block text-xs font-bold text-slate-700">
                        {needsInitialSetup ? 'Buat Kata Sandi Baru' : 'Kata Sandi'}
                      </label>
                      {!needsInitialSetup && (
                        <button
                          type="button"
                          onClick={handleOpenForgotMode}
                          className="text-xs font-bold hover:underline cursor-pointer"
                          style={{ color: theme.primaryColor }}
                        >
                          Lupa kata sandi?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        id="skdr-login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={needsInitialSetup ? 'new-password' : 'current-password'}
                        required
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder={needsInitialSetup ? 'Minimal 6 karakter...' : 'Masukkan kata sandi...'}
                        className="w-full pl-9 pr-10 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 font-mono focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-hidden bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Confirm Password in Setup Mode */}
                  {needsInitialSetup && (
                    <div>
                      <label htmlFor="skdr-setup-confirm" className="block text-xs font-bold text-slate-700 mb-1.5">
                        Konfirmasi Kata Sandi Baru
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          id="skdr-setup-confirm"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          placeholder="Ulangi kata sandi baru..."
                          className="w-full pl-9 pr-10 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 font-mono focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-hidden bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi' : 'Lihat konfirmasi'}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {password && confirmPassword && (
                        <p className="mt-1.5 text-xs font-semibold flex items-center gap-1">
                          {password === confirmPassword ? (
                            <span className="text-emerald-700 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Kata sandi cocok
                            </span>
                          ) : (
                            <span className="text-rose-600 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5" /> Kata sandi belum cocok
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting || isGoogleSubmitting}
                    className="w-full py-2.5 px-4 rounded-xl text-sm font-bold transition-opacity hover:opacity-92 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    style={{
                      backgroundColor: theme.primaryColor,
                      color: primaryText,
                    }}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memverifikasi...</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>{needsInitialSetup ? 'Aktifkan & Masuk' : 'Masuk'}</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Divider */}
                <div className="relative flex py-1 items-center">
                  <div className="grow border-t border-slate-200" />
                  <span className="shrink mx-3 text-[11px] font-semibold uppercase text-slate-400">atau</span>
                  <div className="grow border-t border-slate-200" />
                </div>

                {/* Google Sign-In Button */}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isSubmitting || isGoogleSubmitting}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-sm font-bold transition-colors flex items-center justify-center gap-2.5 cursor-pointer shadow-2xs"
                >
                  {isGoogleSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                      <span>Menghubungkan Google...</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.25 0-6.005-2.19-6.99-5.14H1.01v3.14C3.025 21.18 7.205 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.01 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.01a11.99 11.99 0 0 0 0 10.34l4-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.075 1.19 15.295 0 12 0 7.205 0 3.025 2.82 1.01 6.83l4 3.14C5.995 7.02 8.75 4.75 12 4.75Z"
                        />
                      </svg>
                      <span>Masuk dengan Akun Google</span>
                    </>
                  )}
                </button>

                <div
                  className="pt-3 border-t text-[11px] text-slate-400 text-center"
                  style={{ borderColor: hexToRgba(theme.primaryColor, 0.12) }}
                >
                  {currentUser.kabupaten || 'Dinas Kesehatan Kab. Sidenreng Rappang'}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
