import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Download,
  CheckCircle2,
  X,
  Share2,
  Sparkles,
  ShieldCheck,
  ExternalLink,
  Copy,
  Laptop,
  Apple,
  QrCode,
  Info,
  AlertTriangle,
  Globe,
  Monitor,
  Maximize2
} from 'lucide-react';
import QRCode from 'qrcode';
import { usePWAInstall } from '../utils/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'sidebar' | 'banner';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'navbar' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isDesktop, isInIframe, appUrl, install } =
    usePWAInstall();
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [installSuccess, setInstallSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<'desktop' | 'android' | 'ios'>('desktop');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Set initial tab based on device detection
  useEffect(() => {
    if (isIOS) {
      setActiveTab('ios');
    } else if (isAndroid) {
      setActiveTab('android');
    } else {
      setActiveTab('desktop');
    }
  }, [isIOS, isAndroid]);

  // Generate QR Code for easy phone scanning
  useEffect(() => {
    const targetUrl = typeof window !== 'undefined' ? window.location.href : appUrl;
    if (targetUrl) {
      QRCode.toDataURL(targetUrl, {
        width: 220,
        margin: 1,
        color: {
          dark: '#064e3b',
          light: '#ffffff'
        }
      })
        .then((url: string) => setQrCodeDataUrl(url))
        .catch((err: Error) => console.warn('QR Code generation failed:', err));
    }
  }, [appUrl]);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome) {
        setInstallSuccess(true);
        setTimeout(() => setInstallSuccess(false), 4000);
      }
    } else {
      setShowInfoModal(true);
    }
  };

  const copyAppUrlToClipboard = () => {
    const targetUrl = typeof window !== 'undefined' ? window.location.href : appUrl;
    navigator.clipboard.writeText(targetUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    });
  };

  const downloadDesktopShortcut = () => {
    const targetUrl = typeof window !== 'undefined' ? window.location.href : appUrl;
    const shortcutContent = `[InternetShortcut]\r\nURL=${targetUrl}\r\nIconIndex=0\r\n`;
    const blob = new Blob([shortcutContent], { type: 'application/internet-shortcut' });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = 'SIGAP SKDR.url';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(downloadUrl);
    setInstallSuccess(true);
    setTimeout(() => setInstallSuccess(false), 5000);
  };

  // If already installed and running standalone
  if (isInstalled) {
    if (variant === 'sidebar') {
      return (
        <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 text-emerald-800 rounded-xl border border-emerald-200 text-xs font-semibold shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <div className="flex flex-col">
            <span className="font-bold">Aplikasi SKDR Terpasang</span>
            <span className="text-[10px] text-emerald-600 font-normal">Mode Standalone Aktif</span>
          </div>
        </div>
      );
    }
    return (
      <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        <span>APK Aktif</span>
      </span>
    );
  }

  return (
    <>
      {variant === 'navbar' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs font-bold rounded-xl shadow-xs hover:shadow-sm border border-emerald-500/50 transition-all cursor-pointer group"
          title="Petunjuk Lengkap & Cara Pasang APK SKDR di Laptop atau HP"
        >
          <Smartphone className="w-3.5 h-3.5 text-emerald-200 group-hover:scale-110 transition-transform" />
          <span className="hidden sm:inline">Pasang APK</span>
          <span className="sm:hidden">APK</span>
        </button>
      )}

      {variant === 'sidebar' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full flex items-center justify-between px-3 py-2.5 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-emerald-500/25 hover:from-emerald-500/25 hover:to-teal-500/35 text-emerald-950 rounded-xl border border-emerald-300 text-xs font-bold transition-all cursor-pointer group shadow-2xs"
        >
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Download className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
            </div>
            <div className="text-left">
              <span className="block font-bold text-slate-900 leading-tight">Pasang APK SKDR</span>
              <span className="block text-[10px] text-emerald-700 font-medium">Laptop & HP Android</span>
            </div>
          </div>
          <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-black uppercase">
            PWA
          </span>
        </button>
      )}

      {/* Modal Panduan Detail Pasang APK / PWA */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0 shadow-inner">
                  <Smartphone className="w-6 h-6 text-emerald-200" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <span>Panduan Pasang APK WEB SKDR</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-400 text-emerald-950 uppercase tracking-wider">
                      Resmi
                    </span>
                  </h3>
                  <p className="text-xs text-emerald-200">
                    SIGAP SKDR &bull; Beroperasi Standalone &amp; Bisa Offline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Device Tabs */}
            <div className="bg-slate-100 p-2 border-b border-slate-200 flex items-center gap-1 shrink-0 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('desktop')}
                className={`flex-1 min-w-[120px] py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'desktop'
                    ? 'bg-white text-emerald-800 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Laptop className="w-4 h-4 text-emerald-600" />
                <span>Laptop / Komputer</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('android')}
                className={`flex-1 min-w-[120px] py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'android'
                    ? 'bg-white text-emerald-800 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Smartphone className="w-4 h-4 text-teal-600" />
                <span>HP Android (APK)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('ios')}
                className={`flex-1 min-w-[120px] py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'ios'
                    ? 'bg-white text-emerald-800 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Apple className="w-4 h-4 text-slate-700" />
                <span>iPhone / iPad</span>
              </button>
            </div>

            {/* Content Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-slate-700">
              {/* TAB 1: LAPTOP / DESKTOP INSTRUCTION */}
              {activeTab === 'desktop' && (
                <div className="space-y-4">
                  {/* OPSI 1: UNDUH FILE PINTASAN DESKTOP LANGSUNG */}
                  <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 shadow-sm space-y-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                        <Download className="w-4 h-4" />
                      </div>
                      <div>
                        <strong className="text-sm font-black text-emerald-950 block">
                          Pilihan Tercepat 1: Unduh Pintasan Desktop Laptop Langsung (.URL)
                        </strong>
                        <span className="text-[11px] text-emerald-800">
                          Satu klik, berkas pintasan resmi langsung terunduh ke laptop Anda.
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={downloadDesktopShortcut}
                      className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-black rounded-xl shadow-md transition-all text-xs flex items-center justify-center gap-2 cursor-pointer group"
                    >
                      <Download className="w-4 h-4 text-emerald-200 group-hover:translate-y-0.5 transition-transform" />
                      <span>Unduh File Pintasan Desktop (.URL) Langsung ke Laptop</span>
                    </button>
                    <p className="text-[10.5px] text-slate-600 pl-1 leading-relaxed">
                      💡 Setelah diunduh, buka folder <strong>Downloads</strong> di laptop Anda, lalu klik dua kali pada berkas <strong>SIGAP SKDR.url</strong> (atau tarik ke Desktop). Aplikasi langsung berjalan!
                    </p>
                  </div>

                  {/* OPSI 2: LAYAR PENUH LANGSUNG SEPERTI APK */}
                  <div className="bg-white border-2 border-teal-400 rounded-2xl p-4 shadow-xs space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                        <Maximize2 className="w-4 h-4" />
                      </div>
                      <div>
                        <strong className="text-xs font-bold text-slate-900 block">
                          Pilihan Tercepat 2: Buka Mode Layar Penuh Detik Ini (Seperti APK)
                        </strong>
                        <span className="text-[11px] text-slate-600">
                          Menghilangkan seluruh bilah peramban dan editor.
                        </span>
                      </div>
                    </div>

                    <div className="pt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!document.fullscreenElement) {
                            document.documentElement.requestFullscreen().catch(() => {});
                          } else {
                            document.exitFullscreen().catch(() => {});
                          }
                          setShowInfoModal(false);
                        }}
                        className="flex-1 py-2.5 px-3 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Maximize2 className="w-4 h-4" />
                        <span>Buka Layar Penuh Sekarang</span>
                      </button>

                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all border border-slate-300 flex items-center justify-center gap-1.5 cursor-pointer"
                        title="Buka di Tab Baru Google Chrome"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Buka Tab Baru</span>
                      </a>
                    </div>
                  </div>

                  {/* CARA RESMI INSTAL LEWAT GOOGLE CHROME DI LAPTOP */}
                  <div className="border-2 border-emerald-500/50 bg-white rounded-2xl p-4 space-y-3 shadow-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-emerald-700 text-white font-black text-xs flex items-center justify-center">
                        ✓
                      </span>
                      <h4 className="font-bold text-slate-900 text-sm">
                        Cara Instal Langsung di Google Chrome Laptop:
                      </h4>
                    </div>

                    <div className="space-y-2.5 pl-8">
                      <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50 flex items-start gap-2.5">
                        <span className="font-black text-emerald-700 text-xs">1.</span>
                        <div className="text-[11px] leading-relaxed">
                          Lihat di <strong>pojok kanan paling atas Google Chrome Anda</strong> (di sebelah foto/huruf profil akun <strong className="text-emerald-700">E</strong>), klik tombol <strong>titik tiga (⋮)</strong>.
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50 flex items-start gap-2.5">
                        <span className="font-black text-emerald-700 text-xs">2.</span>
                        <div className="text-[11px] leading-relaxed">
                          Arahkan kursor ke menu <strong>&quot;Simpan dan bagikan&quot; (Save and share)</strong>.
                          <div className="mt-1 text-red-600 font-medium">
                            ⚠️ <em>Jangan klik &quot;Simpan halaman sebagai...&quot; (karena itu hanya men-download file kode HTML seperti yang tadi).</em>
                          </div>
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50 flex items-start gap-2.5">
                        <span className="font-black text-emerald-700 text-xs">3.</span>
                        <div className="text-[11px] leading-relaxed">
                          Pilih salah satu dari 2 opsi ini yang muncul di menu Anda:
                          <ul className="list-disc list-inside mt-1 space-y-1 text-slate-800">
                            <li>
                              Opsi A: Klik <strong>&quot;Instal SIGAP SKDR...&quot;</strong>, lalu klik <strong>&quot;Instal&quot;</strong>.
                            </li>
                            <li>
                              Opsi B: Atau klik <strong>&quot;Buat pintasan...&quot; (Create shortcut...)</strong> ➔ centang kotak <strong>☑ &quot;Buka sebagai jendela&quot; (Open as window)</strong> ➔ klik <strong>&quot;Buat&quot;</strong>.
                            </li>
                          </ul>
                        </div>
                      </div>

                      <div className="border border-emerald-200 rounded-xl p-2.5 bg-emerald-50 text-emerald-900 flex items-start gap-2.5">
                        <span className="font-black text-emerald-700 text-xs">4.</span>
                        <div className="text-[11px] leading-relaxed">
                          <strong>Selesai!</strong> Ikon resmi aplikasi akan langsung muncul di Desktop & Taskbar laptop Anda, dan ketika dibuka akan langsung berjalan di layar penuh mandiri layaknya software APK komputer!
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Direct Native Trigger if available */}
                  {isInstallable && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await install();
                        if (res) {
                          setShowInfoModal(false);
                          setInstallSuccess(true);
                        }
                      }}
                      className="w-full py-3 bg-gradient-to-r from-teal-600 to-emerald-700 hover:from-teal-700 hover:to-emerald-800 text-white font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
                    >
                      <Download className="w-4 h-4" />
                      <span>Pasang Sekarang Langsung ke Laptop Ini</span>
                    </button>
                  )}
                </div>
              )}

              {/* TAB 2: HP ANDROID (APK WEB) */}
              {activeTab === 'android' && (
                <div className="space-y-4">
                  {/* PEMBERITAHUAN MENGAPA ERROR SCAN TADI */}
                  <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3.5 text-amber-950 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-xs font-bold block text-amber-950">
                          Penyebab Muncul Error Saat Scan Barcode di HP:
                        </strong>
                        <p className="mt-1 text-[11px] text-slate-700 leading-relaxed">
                          Tautan aplikasi yang sedang terbuka saat ini (<code>ais-dev-...</code>) adalah <strong>server pengembang privat</strong> yang dikunci hanya untuk akun pengembang yang terdaftar.
                          Oleh karena itu, jika dibuka di HP yang belum login atau belum dipublikasikan, Google Cloud Run menolak aksesnya (*403 Forbidden*).
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* CARA MEMBUKA DI HP AGAR TIDAK ERROR */}
                  <div className="border border-emerald-300 bg-emerald-50/50 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-emerald-700" />
                      <h4 className="font-bold text-slate-900 text-xs">
                        2 Cara Agar HP Anda Bisa Membuka Tanpa Error:
                      </h4>
                    </div>

                    <div className="space-y-2 text-[11px]">
                      <div className="p-3 bg-white rounded-xl border border-slate-200">
                        <strong className="text-emerald-900 block font-bold mb-1">
                          Cara 1: Publikasikan Aplikasi (Paling Mudah & Resmi)
                        </strong>
                        <p className="text-slate-600 leading-relaxed">
                          Di layar laptop Anda (pada tab ke-3 Google AI Studio), perhatikan di <strong>pojok kanan atas</strong> ada tombol <strong>[ Publish ]</strong> (di sebelah tombol [ Share ]).
                          Klik tombol <strong>[ Publish ]</strong> tersebut. Setelah di-publish, aplikasi akan memiliki tautan publik resmi yang bisa discan dan dibuka oleh HP Android maupun iPhone siapa saja tanpa perlu login!
                        </p>
                      </div>

                      <div className="p-3 bg-white rounded-xl border border-slate-200">
                        <strong className="text-emerald-900 block font-bold mb-1">
                          Cara 2: Login Akun Google yang Sama di HP
                        </strong>
                        <p className="text-slate-600 leading-relaxed">
                          Buka Google Chrome di HP Anda, lalu pastikan Anda sudah login menggunakan akun Google yang memiliki akses ke aplikasi. Setelah login, scan ulang barcode di bawah ini.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Scan QR Code or Copy Link */}
                  <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50 flex flex-col sm:flex-row items-center gap-4">
                    {qrCodeDataUrl ? (
                      <div className="p-2 bg-white rounded-xl shadow-xs border border-slate-200 shrink-0 text-center">
                        <img
                          src={qrCodeDataUrl}
                          alt="QR Code Aplikasi SKDR"
                          className="w-24 h-24 mx-auto"
                        />
                        <span className="text-[10px] font-bold text-slate-500 block mt-1">
                          QR Code Aplikasi
                        </span>
                      </div>
                    ) : (
                      <div className="w-24 h-24 bg-slate-200 rounded-xl flex items-center justify-center shrink-0">
                        <QrCode className="w-7 h-7 text-slate-400" />
                      </div>
                    )}

                    <div className="space-y-2 text-center sm:text-left flex-1">
                      <h4 className="font-bold text-slate-900 text-xs">
                        Salin Tautan Aplikasi:
                      </h4>
                      <p className="text-[11px] text-slate-600">
                        Salin link ini untuk dikirim ke WhatsApp HP Anda:
                      </p>
                      <button
                        type="button"
                        onClick={copyAppUrlToClipboard}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          copiedLink
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 shadow-2xs'
                        }`}
                      >
                        {copiedLink ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-white" />
                            <span>Tautan Berhasil Disalin!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 text-emerald-700" />
                            <span>Salin Tautan Aplikasi</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: IPHONE / IPAD */}
              {activeTab === 'ios' && (
                <div className="space-y-4">
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-amber-950 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block font-bold text-xs">
                        Catatan Akses untuk iPhone / iOS:
                      </strong>
                      <p className="mt-0.5 text-[11px] text-slate-700 leading-relaxed">
                        Sama halnya dengan Android, agar Safari di iPhone dapat membuka aplikasi tanpa error otentikasi Google, pastikan Anda telah menekan tombol <strong>[ Publish ]</strong> di pojok kanan atas AI Studio pada laptop Anda.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="border border-slate-200 rounded-xl p-3 flex items-start gap-3 bg-white">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-800 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div>
                        <p className="font-bold text-slate-900 text-xs">Buka dengan Safari</p>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          Buka tautan website ini menggunakan browser Safari di iPhone.
                        </p>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3 flex items-start gap-3 bg-white">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-800 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div>
                        <p className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                          <span>Ketuk Tombol Bagikan</span>
                          <span className="inline-flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-300 text-[10px]">
                            <Share2 className="w-3 h-3 text-slate-700" /> Share
                          </span>
                        </p>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          Ikon kotak dengan tanda panah mengarah ke atas di bagian bawah layar Safari.
                        </p>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3 flex items-start gap-3 bg-white">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-800 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div>
                        <p className="font-bold text-slate-900 text-xs">
                          Pilih &quot;Tambah ke Layar Utama (Add to Home Screen)&quot;
                        </p>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          Ikon Aplikasi SIGAP SKDR akan langsung terpasang di layar utama iPhone Anda.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Action */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={copyAppUrlToClipboard}
                className="py-2.5 px-3 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-xl border border-slate-300 text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Salin Tautan"
              >
                <Copy className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden sm:inline">
                  {copiedLink ? 'Tautan Disalin!' : 'Salin Link'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="py-2.5 px-6 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl transition-colors text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer ml-auto"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Tutup Panduan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Notification Banner */}
      {installSuccess && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-emerald-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-emerald-400 flex items-center gap-2.5 text-xs animate-in fade-in duration-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
          <span className="font-bold">Aplikasi SKDR berhasil dipasang ke perangkat Anda!</span>
        </div>
      )}
    </>
  );
};
