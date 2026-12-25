import React, { useState, useEffect } from 'react';
import {
  Palette,
  X,
  Check,
  RotateCcw,
  Sparkles,
  Sliders,
  Eye,
  Activity,
  AlertTriangle,
  TrendingUp,
  Wand2,
  Sun,
  Moon,
  Shuffle,
} from 'lucide-react';
import {
  DashboardColorTheme,
  ThemePresetCategory,
  DASHBOARD_THEME_PRESETS,
  DEFAULT_DASHBOARD_THEME,
  QUICK_COLOR_SWATCHES,
  generateThemeFromPrimary,
  getMutedTextOn,
  getReadableTextOn,
  hexToRgba,
  isDarkColor,
  saveDashboardTheme,
  resetDashboardTheme,
} from '../utils/dashboardTheme';
import { User } from '../types';
import { getPuskesmasDisplayName } from '../utils/puskesmasFormatter';
import { ConfirmActionModal } from './ConfirmActionModal';

interface DashboardColorModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTheme: DashboardColorTheme;
  currentUser?: User;
}

type EditableColorKey = keyof Omit<
  DashboardColorTheme,
  'presetId' | 'name' | 'description' | 'category'
>;

interface ColorFieldConfig {
  key: EditableColorKey;
  label: string;
  hint: string;
  group: 'surface' | 'data';
}

const COLOR_FIELDS: ColorFieldConfig[] = [
  {
    key: 'primaryColor',
    label: 'Warna Utama & Aksen',
    hint: 'Tombol utama, sorotan menu aktif, ikon & lencana fitur',
    group: 'surface',
  },
  {
    key: 'topBarBg',
    label: 'Bilah Utilitas Atas',
    hint: 'Pita informasi puskesmas paling atas di semua halaman',
    group: 'surface',
  },
  {
    key: 'navbarBg',
    label: 'Navbar & Sidebar Menu',
    hint: 'Latar header navigasi, menu samping kiri, & footer',
    group: 'surface',
  },
  {
    key: 'canvasBg',
    label: 'Latar Belakang Halaman',
    hint: 'Warna dasar area kerja di belakang semua panel & tabel',
    group: 'surface',
  },
  {
    key: 'cardBg',
    label: 'Latar Kartu & Panel',
    hint: 'Warna permukaan kartu, tabel kasus, grafik & form',
    group: 'surface',
  },
  {
    key: 'cardBorder',
    label: 'Garis Tepi & Pembatas',
    hint: 'Warna bingkai kartu, pemisah menu, & garis tabel',
    group: 'surface',
  },
  {
    key: 'bannerBg',
    label: 'Latar Banner Informasi',
    hint: 'Warna dasar banner ICD-10 & banner panduan fitur',
    group: 'surface',
  },
  {
    key: 'bannerBorder',
    label: 'Garis Tepi Banner',
    hint: 'Warna bingkai banner informasi',
    group: 'surface',
  },
  {
    key: 'newCaseColor',
    label: 'Data Kasus Baru (Rutin)',
    hint: 'Grafik Epi-Curve Kasus Baru, kartu W2, & indikator aman',
    group: 'data',
  },
  {
    key: 'alertCaseColor',
    label: 'Data Kasus Alert & NAB',
    hint: 'Grafik Kasus Alert, garis NAB, & peringatan dini KLB',
    group: 'data',
  },
  {
    key: 'coverageColor',
    label: 'Aksen Wilayah & Data Kasus',
    hint: 'KPI cakupan wilayah, kalender SKDR, & aksen sekunder',
    group: 'data',
  },
  {
    key: 'maleColor',
    label: 'Demografi Laki-laki (L)',
    hint: 'Batang proporsi & lencana pasien laki-laki',
    group: 'data',
  },
  {
    key: 'femaleColor',
    label: 'Demografi Perempuan (P)',
    hint: 'Batang proporsi & lencana pasien perempuan',
    group: 'data',
  },
];

const CATEGORY_LABELS: { id: 'all' | ThemePresetCategory; label: string }[] = [
  { id: 'all', label: `Semua (${DASHBOARD_THEME_PRESETS.length})` },
  { id: 'klinis', label: 'Klinis & Medis' },
  { id: 'alam', label: 'Alam & Hangat' },
  { id: 'modern', label: 'Modern & Analitik' },
  { id: 'gelap', label: 'Mode Gelap' },
];

export const DashboardColorModal: React.FC<DashboardColorModalProps> = ({
  isOpen,
  onClose,
  currentTheme,
  currentUser,
}) => {
  const [draft, setDraft] = useState<DashboardColorTheme>(currentTheme);
  const [activeSection, setActiveSection] = useState<'presets' | 'custom'>('presets');
  const [presetCategory, setPresetCategory] = useState<'all' | ThemePresetCategory>('all');
  const [harmonyBaseColor, setHarmonyBaseColor] = useState<string>(currentTheme.primaryColor);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(currentTheme);
      setHarmonyBaseColor(currentTheme.primaryColor);
    }
  }, [isOpen, currentTheme]);

  if (!isOpen) return null;

  const filteredPresets =
    presetCategory === 'all'
      ? DASHBOARD_THEME_PRESETS
      : DASHBOARD_THEME_PRESETS.filter((p) => p.category === presetCategory);

  const handleSelectPreset = (preset: DashboardColorTheme) => {
    setDraft({ ...preset });
    setHarmonyBaseColor(preset.primaryColor);
  };

  const handleColorChange = (key: EditableColorKey, value: string) => {
    const cleaned = value.startsWith('#') ? value.toUpperCase() : `#${value.toUpperCase()}`;
    setDraft((prev) => ({
      ...prev,
      presetId: 'custom',
      name: 'Kombinasi Kustom',
      description: 'Kombinasi warna kustom yang diterapkan ke seluruh tampilan aplikasi.',
      [key]: cleaned,
    }));
    if (key === 'primaryColor' && /^#[0-9A-F]{6}$/.test(cleaned)) {
      setHarmonyBaseColor(cleaned);
    }
  };

  const handleGenerateHarmony = (mode: 'light' | 'dark') => {
    const generated = generateThemeFromPrimary(harmonyBaseColor, mode);
    setDraft(generated);
  };

  const handleShufflePresetOrHarmony = () => {
    const pool = QUICK_COLOR_SWATCHES.filter((c) => c !== '#FFFFFF' && c !== '#0F172A');
    const randomColor = pool[Math.floor(Math.random() * pool.length)] || '#0F766E';
    const mode: 'light' | 'dark' = Math.random() > 0.75 ? 'dark' : 'light';
    setHarmonyBaseColor(randomColor);
    setDraft(generateThemeFromPrimary(randomColor, mode));
  };

  const handleApply = () => {
    saveDashboardTheme(draft);
    onClose();
  };

  const handleReset = () => {
    const restored = resetDashboardTheme();
    setDraft(restored);
    setHarmonyBaseColor(restored.primaryColor);
    setShowResetConfirm(false);
  };

  const previewCardText = getReadableTextOn(draft.cardBg);
  const previewCardMuted = getMutedTextOn(draft.cardBg);
  const previewBannerText = getReadableTextOn(draft.bannerBg);
  const previewPrimaryText = getReadableTextOn(draft.primaryColor);
  const previewTopBarText = getReadableTextOn(draft.topBarBg);
  const previewNavText = getReadableTextOn(draft.navbarBg);
  const previewDarkCard = isDarkColor(draft.cardBg);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="color-manager-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden skdr-print-paper">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shadow-xs shrink-0"
              style={{ backgroundColor: draft.primaryColor, color: previewPrimaryText }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 id="color-manager-title" className="text-base font-extrabold text-slate-900">
                Kelola Kombinasi Warna (Semua Tampilan)
              </h2>
              <p className="text-xs text-slate-500">
                Setiap pilihan warna langsung berlaku untuk Dashboard, Data Kasus, Input Data, AI &amp; EWS, Buletin, Navbar, dan Sidebar.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors cursor-pointer"
            aria-label="Tutup pengaturan warna"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher & Quick Harmony Generator Bar */}
        <div className="px-5 py-3 border-b border-slate-200 bg-white space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveSection('presets')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSection === 'presets'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Pilihan Kombinasi ({DASHBOARD_THEME_PRESETS.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('custom')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSection === 'custom'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Atur Warna Per Elemen (13)</span>
              </button>
            </div>

            <div className="text-xs text-slate-600 flex items-center gap-2">
              <span className="font-semibold">Tema Dipilih:</span>
              <span
                className="px-2.5 py-1 rounded-lg font-bold border text-[11px]"
                style={{
                  backgroundColor: draft.primaryColor,
                  borderColor: draft.primaryColor,
                  color: previewPrimaryText,
                }}
              >
                {draft.name}
              </span>
            </div>
          </div>

          {/* Generator Kombinasi Otomatis dari Warna Utama */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700">
                <Wand2 className="w-3.5 h-3.5 text-slate-600" />
                <span>Generator Harmoni Warna Cepat:</span>
              </span>
              <div className="flex items-center gap-1">
                {QUICK_COLOR_SWATCHES.filter((c) => c !== '#FFFFFF' && c !== '#0F172A').map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setHarmonyBaseColor(hex)}
                    title={`Pilih warna dasar ${hex}`}
                    className={`w-5 h-5 rounded-md border transition-transform cursor-pointer ${
                      harmonyBaseColor === hex
                        ? 'scale-115 ring-2 ring-slate-900 ring-offset-1 border-white'
                        : 'border-slate-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  value={harmonyBaseColor}
                  onChange={(e) => setHarmonyBaseColor(e.target.value.toUpperCase())}
                  className="w-6 h-6 rounded border border-slate-300 cursor-pointer p-0 bg-white ml-1"
                  title="Pilih warna utama bebas"
                />
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleGenerateHarmony('light')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sun className="w-3 h-3 text-amber-500" />
                <span>Buat Tema Terang</span>
              </button>
              <button
                type="button"
                onClick={() => handleGenerateHarmony('dark')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 border border-slate-900 text-white hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Moon className="w-3 h-3 text-sky-300" />
                <span>Buat Tema Gelap</span>
              </button>
              <button
                type="button"
                onClick={handleShufflePresetOrHarmony}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-200/80 border border-slate-300 text-slate-800 hover:bg-slate-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3 h-3" />
                <span>Acak Harmoni</span>
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/50">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Presets or Custom Pickers */}
            <div className="lg:col-span-7 space-y-3.5">
              {activeSection === 'presets' ? (
                <>
                  {/* Category filter buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CATEGORY_LABELS.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setPresetCategory(cat.id)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          presetCategory === cat.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredPresets.map((preset) => {
                      const isSelected = draft.presetId === preset.presetId;
                      return (
                        <button
                          key={preset.presetId}
                          type="button"
                          onClick={() => handleSelectPreset(preset)}
                          className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer relative ${
                            isSelected
                              ? 'bg-white shadow-sm ring-2'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                          style={
                            isSelected
                              ? {
                                  borderColor: preset.primaryColor,
                                  boxShadow: `0 0 0 2px ${hexToRgba(preset.primaryColor, 0.2)}`,
                                }
                              : undefined
                          }
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                                <span>{preset.name}</span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                {preset.description}
                              </p>
                            </div>
                            {isSelected && (
                              <span
                                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: preset.primaryColor,
                                  color: getReadableTextOn(preset.primaryColor),
                                }}
                              >
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>

                          {/* Swatch strip */}
                          <div className="flex items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-100">
                            {[
                              { color: preset.topBarBg, title: 'Bilah Atas' },
                              { color: preset.primaryColor, title: 'Utama' },
                              { color: preset.navbarBg, title: 'Navbar & Sidebar' },
                              { color: preset.canvasBg, title: 'Latar Halaman' },
                              { color: preset.cardBg, title: 'Kartu' },
                              { color: preset.newCaseColor, title: 'Kasus Baru' },
                              { color: preset.alertCaseColor, title: 'Kasus Alert' },
                              { color: preset.coverageColor, title: 'Cakupan Wilayah' },
                            ].map((sw, idx) => (
                              <span
                                key={idx}
                                title={sw.title}
                                className="w-4.5 h-4.5 rounded-md border border-slate-300/80 shadow-2xs"
                                style={{ backgroundColor: sw.color }}
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  {/* Group 1: Surface & Navigation */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      1. Navigasi, Bilah Atas &amp; Permukaan Seluruh Halaman
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {COLOR_FIELDS.filter((f) => f.group === 'surface').map((field) => (
                        <div
                          key={field.key}
                          className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-colors space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-800 truncate">{field.label}</div>
                              <div className="text-[10.5px] text-slate-500 leading-tight mt-0.5">
                                {field.hint}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="color"
                                value={/^#[0-9A-F]{6}$/.test(draft[field.key]) ? draft[field.key] : '#0F766E'}
                                onChange={(e) => handleColorChange(field.key, e.target.value)}
                                className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                                aria-label={field.label}
                              />
                              <input
                                type="text"
                                value={draft[field.key]}
                                maxLength={7}
                                onChange={(e) => handleColorChange(field.key, e.target.value)}
                                className="w-16 text-[10px] font-mono font-bold text-slate-700 bg-white border border-slate-300 rounded px-1.5 py-1 text-center uppercase"
                                aria-label={`Hex ${field.label}`}
                              />
                            </div>
                          </div>

                          {/* Mini quick-pick dots */}
                          <div className="flex items-center gap-1 pt-1 border-t border-slate-200/70">
                            {QUICK_COLOR_SWATCHES.slice(0, 8).map((swatch) => (
                              <button
                                key={swatch}
                                type="button"
                                onClick={() => handleColorChange(field.key, swatch)}
                                className="w-3.5 h-3.5 rounded-sm border border-slate-300 cursor-pointer hover:scale-110 transition-transform"
                                style={{ backgroundColor: swatch }}
                                title={swatch}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Group 2: Data & Charts */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      2. Warna Indikator Data, Grafik &amp; Demografi
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {COLOR_FIELDS.filter((f) => f.group === 'data').map((field) => (
                        <div
                          key={field.key}
                          className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-colors space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-800 truncate">{field.label}</div>
                              <div className="text-[10.5px] text-slate-500 leading-tight mt-0.5">
                                {field.hint}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="color"
                                value={/^#[0-9A-F]{6}$/.test(draft[field.key]) ? draft[field.key] : '#059669'}
                                onChange={(e) => handleColorChange(field.key, e.target.value)}
                                className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                                aria-label={field.label}
                              />
                              <input
                                type="text"
                                value={draft[field.key]}
                                maxLength={7}
                                onChange={(e) => handleColorChange(field.key, e.target.value)}
                                className="w-16 text-[10px] font-mono font-bold text-slate-700 bg-white border border-slate-300 rounded px-1.5 py-1 text-center uppercase"
                                aria-label={`Hex ${field.label}`}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Live Full-App Preview */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 space-y-3 lg:sticky lg:top-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                  <Eye className="w-4 h-4 text-slate-600" />
                  <span>Pratinjau Seluruh Tampilan</span>
                </div>
                <span className="text-[10px] font-mono font-bold text-slate-500">SEMUA HALAMAN</span>
              </div>

              {/* Simulated Full App Frame (TopBar + Navbar + Sidebar + Canvas + Cards) */}
              <div
                className="rounded-xl overflow-hidden border shadow-xs"
                style={{ borderColor: draft.cardBorder, backgroundColor: draft.canvasBg }}
              >
                {/* Simulated TopBar */}
                <div
                  className="px-2.5 py-1 flex items-center justify-between text-[9px] font-bold"
                  style={{ backgroundColor: draft.topBarBg, color: previewTopBarText }}
                >
                  <span>SKDR Online • {getPuskesmasDisplayName(currentUser?.unit)}</span>
                  <span>W38-2026</span>
                </div>

                {/* Simulated Navbar */}
                <div
                  className="px-2.5 py-1.5 border-b flex items-center justify-between"
                  style={{
                    backgroundColor: draft.navbarBg,
                    borderColor: draft.cardBorder,
                    color: previewNavText,
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded bg-white flex items-center justify-center p-0.5">
                      <img src="/sigap-skdr-mark.png" alt="SIGAP SKDR" className="w-full h-full object-contain" />
                    </span>
                    <span className="text-[10px] font-extrabold">
                      SIGAP SKDR {getPuskesmasDisplayName(currentUser?.unit).replace(/^Puskesmas\s+/i, '').trim() || 'Terpadu'}
                    </span>
                  </div>
                  <span
                    className="px-1.5 py-0.5 rounded text-[8.5px] font-bold"
                    style={{
                      backgroundColor: hexToRgba(draft.primaryColor, 0.14),
                      color: isDarkColor(draft.navbarBg) ? '#F8FAFC' : draft.primaryColor,
                    }}
                  >
                    Dashboard
                  </span>
                </div>

                {/* Simulated Sidebar + Main Content */}
                <div className="grid grid-cols-12 min-h-[210px]">
                  {/* Mini Sidebar */}
                  <div
                    className="col-span-4 p-2 border-r space-y-1.5"
                    style={{
                      backgroundColor: draft.navbarBg,
                      borderColor: draft.cardBorder,
                      color: previewNavText,
                    }}
                  >
                    <div
                      className="px-1.5 py-1 rounded text-[9px] font-bold"
                      style={{ backgroundColor: draft.primaryColor, color: previewPrimaryText }}
                    >
                      Dashboard
                    </div>
                    <div className="px-1.5 py-0.5 text-[9px] opacity-75">Data Kasus</div>
                    <div className="px-1.5 py-0.5 text-[9px] opacity-75">Input Data</div>
                    <div className="px-1.5 py-0.5 text-[9px] opacity-75">Analisis AI</div>
                    <div className="px-1.5 py-0.5 text-[9px] opacity-75">Buletin</div>
                    <div
                      className="pt-1.5 mt-1.5 border-t text-[8px] font-bold opacity-70"
                      style={{ borderColor: draft.cardBorder }}
                    >
                      AKSI OPERASIONAL
                      <div
                        className="mt-1 px-1.5 py-1 rounded text-[8.5px]"
                        style={{
                          backgroundColor: hexToRgba(draft.primaryColor, 0.16),
                          color: isDarkColor(draft.navbarBg) ? '#F8FAFC' : draft.primaryColor,
                        }}
                      >
                        Kelola Warna
                      </div>
                    </div>
                  </div>

                  {/* Mini Content Canvas */}
                  <div className="col-span-8 p-2.5 space-y-2" style={{ backgroundColor: draft.canvasBg }}>
                    {/* Banner */}
                    <div
                      className="rounded-md p-1.5 border flex items-center justify-between gap-1"
                      style={{
                        backgroundColor: draft.bannerBg,
                        borderColor: draft.bannerBorder,
                        color: previewBannerText,
                      }}
                    >
                      <span className="text-[9px] font-bold truncate">Standar ICD-10</span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[8px] font-bold shrink-0"
                        style={{ backgroundColor: draft.primaryColor, color: previewPrimaryText }}
                      >
                        Template
                      </span>
                    </div>

                    {/* KPI Cards */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <div
                        className="rounded-md p-1.5 border"
                        style={{ backgroundColor: draft.cardBg, borderColor: draft.cardBorder }}
                      >
                        <div className="text-[8px] font-bold uppercase" style={{ color: previewCardMuted }}>
                          Baru
                        </div>
                        <div className="text-xs font-extrabold font-mono" style={{ color: draft.newCaseColor }}>
                          14
                        </div>
                      </div>
                      <div
                        className="rounded-md p-1.5 border"
                        style={{ backgroundColor: draft.cardBg, borderColor: draft.cardBorder }}
                      >
                        <div className="text-[8px] font-bold uppercase flex items-center gap-0.5" style={{ color: previewCardMuted }}>
                          <AlertTriangle className="w-2 h-2" style={{ color: draft.alertCaseColor }} />
                          <span>Alert</span>
                        </div>
                        <div className="text-xs font-extrabold font-mono" style={{ color: draft.alertCaseColor }}>
                          2
                        </div>
                      </div>
                      <div
                        className="rounded-md p-1.5 border"
                        style={{ backgroundColor: draft.cardBg, borderColor: draft.cardBorder }}
                      >
                        <div className="text-[8px] font-bold uppercase" style={{ color: previewCardMuted }}>
                          Wilayah
                        </div>
                        <div className="text-xs font-extrabold font-mono" style={{ color: draft.coverageColor }}>
                          89%
                        </div>
                      </div>
                    </div>

                    {/* Mini Epi-Curve + Demographics */}
                    <div
                      className="rounded-md p-2 border space-y-1.5"
                      style={{ backgroundColor: draft.cardBg, borderColor: draft.cardBorder }}
                    >
                      <div className="flex items-center justify-between text-[9px] font-bold" style={{ color: previewCardText }}>
                        <span className="flex items-center gap-1">
                          <TrendingUp className="w-2.5 h-2.5" style={{ color: draft.primaryColor }} />
                          <span>Epi-Curve</span>
                        </span>
                        <span style={{ color: draft.alertCaseColor }}>NAB 6</span>
                      </div>

                      <div
                        className="h-10 flex items-end justify-between gap-1.5 px-1.5 pb-1 rounded border"
                        style={{
                          backgroundColor: previewDarkCard ? 'rgba(15,23,42,0.45)' : 'rgba(248,250,252,0.9)',
                          borderColor: draft.cardBorder,
                        }}
                      >
                        {[
                          { newH: 35, alertH: 0 },
                          { newH: 50, alertH: 18 },
                          { newH: 40, alertH: 0 },
                          { newH: 60, alertH: 25 },
                          { newH: 48, alertH: 14 },
                        ].map((b, i) => (
                          <div key={i} className="flex-1 flex flex-col justify-end h-full">
                            {b.alertH > 0 && (
                              <div
                                className="w-full rounded-t-xs"
                                style={{ height: `${b.alertH}%`, backgroundColor: draft.alertCaseColor }}
                              />
                            )}
                            <div
                              className={`w-full ${b.alertH === 0 ? 'rounded-t-xs' : ''}`}
                              style={{ height: `${b.newH}%`, backgroundColor: draft.newCaseColor }}
                            />
                          </div>
                        ))}
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-[8.5px] font-bold">
                          <span style={{ color: draft.maleColor }}>L: 58%</span>
                          <span style={{ color: draft.femaleColor }}>P: 42%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-200/70">
                          <div className="h-full" style={{ width: '58%', backgroundColor: draft.maleColor }} />
                          <div className="h-full" style={{ width: '42%', backgroundColor: draft.femaleColor }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Lembar dokumen cetak resmi Buletin A4 tetap menjaga latar putih bersih agar hasil cetak/PDF resmi Puskesmas tetap standar.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            disabled={draft.presetId === DEFAULT_DASHBOARD_THEME.presetId}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset ke Standar</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: draft.primaryColor,
                color: previewPrimaryText,
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Terapkan ke Semua Tampilan</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmActionModal
        isOpen={showResetConfirm}
        title="Reset Tema Warna ke Standar"
        subtitle="Seluruh Tampilan Aplikasi"
        message="Apakah Anda yakin ingin mengembalikan seluruh kombinasi warna ke tema standar bawaan? Racikan warna yang belum disimpan akan hilang."
        confirmLabel="Ya, Reset Tema"
        tone="warning"
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={handleReset}
      />
    </div>
  );
};
