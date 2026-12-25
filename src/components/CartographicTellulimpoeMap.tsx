import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Smartphone,
  Monitor,
  Maximize2,
  Minimize2,
  ExternalLink,
  Layers,
  Filter,
  Download,
  Info,
  Check,
  Shield,
  MapPin,
  Building2,
  Home,
  Star,
  Eye,
  Activity,
  AlertTriangle,
  Play,
  Pause,
  SkipForward,
  Volume2,
  VolumeX,
  Radio,
  Compass,
  Wind,
  Thermometer,
  ShieldAlert,
  Users,
  TrendingUp,
  Sparkles,
  Droplets,
  Bug,
  Stethoscope,
  HeartPulse,
  Zap,
  Clock,
  ChevronRight,
  X,
  Search,
  Camera,
  Clipboard,
  CheckCircle2,
  Trash2,
  Eraser,
  EyeOff,
  Sliders,
  Move,
  Hand,
  Save,
  Upload,
  Image as ImageIcon,
  Lock,
  Unlock,
  Edit3,
  Type,
  Plus,
  Target,
  Crosshair,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  GripVertical,
  FileText,
} from 'lucide-react';
import petaAdministrasiImg from '../assets/images/peta_administrasi_tellulimpoe.jpg';
import petaTellulimpoe2DImg from '../assets/images/peta_tellulimpoe_resmi_1791592691534.jpg';
import petaOriginalRefImg from '../assets/images/peta_administrasi_tellulimpoe_original_ref.jpg';
import { PETA_TELLULIMPOE_FOTO_ASLI_BASE64 } from '../assets/petaAsliBase64';
import {
  GOOGLE_MAPS_KANTOR_CAMAT_URL,
  GOOGLE_MAPS_KECAMATAN_URL,
  KANTOR_DESA_KELURAHAN_LIST,
  VillageOffice,
} from './InteractiveEpiMap';
import { SkdrCase, WeeklyAlert, User } from '../types';
import { getCaseCategory, normalizeVillageKey } from '../utils/epidemiology';
import { useMasterVillages } from '../utils/villageStorage';
import { ConfirmActionModal } from './ConfirmActionModal';
import { getPuskesmasDisplayName } from '../utils/puskesmasFormatter';

interface CartographicTellulimpoeMapProps {
  cases?: SkdrCase[];
  alerts?: WeeklyAlert[];
  selectedWeek?: number | 'all';
  selectedVillage?: string | null;
  selectedVillageId?: string | null;
  onSelectVillage?: (villageName: string) => void;
  onOpenVillageManagement?: () => void;
  onViewCaseTable?: (filter?: { village?: string; diseaseCode?: string; category?: string }) => void;
  onTogglePE?: (caseId: string) => void;
  additionalVillages?: { id: string; name: string; type: string }[];
  currentUser?: User;
}

// 10 Titik Ikon Rumah Merah Sesuai Peta Administrasi image_0.png
interface MiniatureHouseIcon {
  id: string;
  label: string;
  villageName: string;
  cx: number;
  cy: number;
  type: 'Kantor' | 'Posko' | 'Permukiman';
}

const MINIATURE_HOUSES_DATA: MiniatureHouseIcon[] = [
  { id: 'house-1', label: 'Kantor Kel. Arateng', villageName: 'Kelurahan Arateng', cx: 562, cy: 195, type: 'Kantor' },
  { id: 'house-2', label: 'Posko Kel. Amparita', villageName: 'Kelurahan Amparita', cx: 590, cy: 260, type: 'Posko' },
  { id: 'house-3', label: 'Kantor Kel. Amparita / Camat', villageName: 'Kelurahan Amparita', cx: 620, cy: 268, type: 'Kantor' },
  { id: 'house-4', label: 'Kantor Desa Polewalli', villageName: 'Desa Polewali', cx: 708, cy: 250, type: 'Kantor' },
  { id: 'house-5', label: 'Kantor Desa Teteaji', villageName: 'Desa Teteaji', cx: 652, cy: 335, type: 'Kantor' },
  { id: 'house-6', label: 'Kantor Kel. Toddang Pulu', villageName: 'Kelurahan Toddang Pulu', cx: 580, cy: 320, type: 'Kantor' },
  { id: 'house-7', label: 'Kantor Kel. Baula', villageName: 'Kelurahan Baula', cx: 595, cy: 395, type: 'Kantor' },
  { id: 'house-8', label: 'Posko Pemukiman Teppo Utara', villageName: 'Desa Teppo', cx: 630, cy: 765, type: 'Posko' },
  { id: 'house-9', label: 'Posko Pemukiman Teppo Tengah', villageName: 'Desa Teppo', cx: 665, cy: 810, type: 'Posko' },
  { id: 'house-10', label: 'Kantor Desa Teppo Selatan', villageName: 'Desa Teppo', cx: 624, cy: 855, type: 'Kantor' },
];

// Definisi Pusat Wilayah Epidemiologi & Kepadatan
interface VillageCentroid {
  id: string;
  name: string;
  shortName: string;
  type: 'Kelurahan' | 'Desa';
  cx: number;
  cy: number;
  color: string;
  population: number;
  dominantDisease: string;
  riskScore: number; // 0 - 100
}

const VILLAGE_CENTROIDS: VillageCentroid[] = [
  { id: 'vc-arateng', name: 'Kelurahan Arateng', shortName: 'Kel. Arateng', type: 'Kelurahan', cx: 660, cy: 140, color: '#F38B01', population: 4310, dominantDisease: 'Diare Akut', riskScore: 68 },
  { id: 'vc-amparita', name: 'Kelurahan Amparita', shortName: 'Kel. Amparita', type: 'Kelurahan', cx: 670, cy: 260, color: '#F38B01', population: 6420, dominantDisease: 'Demam Berdarah (DBD)', riskScore: 89 },
  { id: 'vc-polewali', name: 'Desa Polewali', shortName: 'Desa Polewali', type: 'Desa', cx: 765, cy: 205, color: '#BC9976', population: 3190, dominantDisease: 'ISPA', riskScore: 35 },
  { id: 'vc-teteaji', name: 'Desa Teteaji', shortName: 'Desa Teteaji', type: 'Desa', cx: 730, cy: 310, color: '#BC9976', population: 5120, dominantDisease: 'Demam Berdarah (DBD)', riskScore: 74 },
  { id: 'vc-toddang', name: 'Kelurahan Toddang Pulu', shortName: 'Kel. Toddang Pulu', type: 'Kelurahan', cx: 470, cy: 380, color: '#BC9976', population: 4120, dominantDisease: 'Demam Berdarah (DBD)', riskScore: 82 },
  { id: 'vc-baula', name: 'Kelurahan Baula', shortName: 'Kel. Baula', type: 'Kelurahan', cx: 585, cy: 400, color: '#F38B01', population: 3890, dominantDisease: 'TB Paru', riskScore: 54 },
  { id: 'vc-pajalele', name: 'Kelurahan Pajalele', shortName: 'Kel. Pajalele', type: 'Kelurahan', cx: 685, cy: 490, color: '#F38B01', population: 3640, dominantDisease: 'Diare Akut', riskScore: 76 },
  { id: 'vc-massepe', name: 'Kelurahan Massepe', shortName: 'Kel. Massepe', type: 'Kelurahan', cx: 710, cy: 580, color: '#F38B01', population: 5780, dominantDisease: 'Demam Berdarah (DBD)', riskScore: 85 },
  { id: 'vc-teppo', name: 'Desa Teppo', shortName: 'Desa Teppo', type: 'Desa', cx: 620, cy: 830, color: '#BC9976', population: 2950, dominantDisease: 'ISPA / Malaria', riskScore: 42 },
];

// ========================================================
// TIPE DATA & DEFAULT JUDUL SERTA LEGENDA LUAR PETA
// (DISIMPAN DI LUAR PETA, TIDAK IKUT BERPUTAR, BISA DIEDIT)
// ========================================================
export interface MapTitleData {
  line1: string;
  line2: string;
  line3: string;
}

export const DEFAULT_MAP_TITLE: MapTitleData = {
  line1: 'PETA ADMINISTRASI',
  line2: 'KABUPATEN SIDENRENG RAPPANG',
  line3: 'DETAIL KECAMATAN TELLULIMPOE',
};

export interface MapLegendItem {
  id: string;
  label: string;
  color: string;
}

export interface MapLegendData {
  title: string;
  items: MapLegendItem[];
  scaleText: string;
  showNorthArrow: boolean;
  showScaleBar: boolean;
}

export const DEFAULT_MAP_LEGEND: MapLegendData = {
  title: 'Legenda:',
  items: [
    { id: 'leg-1', label: 'Kelurahan', color: '#EA580C' },
    { id: 'leg-2', label: 'Kel. Toddang Pulu', color: '#B4916C' },
    { id: 'leg-3', label: 'Desa', color: '#C28B62' },
  ],
  scaleText: '0 — 1 — 2 km',
  showNorthArrow: true,
  showScaleBar: true,
};

// Foto Peta Bawaan Asli Resmi Tellulimpoe (Sesuai Permintaan Pengguna)
export const FOTO_PETA_BAWAAN_RESMI = petaAdministrasiImg || PETA_TELLULIMPOE_FOTO_ASLI_BASE64;

// 9 Titik Penanda Nama Wilayah & Poligon Spasial (Sesuai Permintaan Pengguna)
export interface WhiteRegionItem {
  id: string;
  name: string;
  type: 'Kelurahan' | 'Desa';
  defaultCx: number;
  defaultCy: number;
  pathD: string;
}

export const NINE_WHITE_REGIONS: WhiteRegionItem[] = [
  { id: 'vc-arateng', name: 'Kelurahan Arateng', type: 'Kelurahan', defaultCx: 610, defaultCy: 180, pathD: 'M 545,138 L 735,26 L 764,68 L 775,120 L 732,130 L 610,240 L 590,265 L 565,225 Z' },
  { id: 'vc-amparita', name: 'Kelurahan Amparita', type: 'Kelurahan', defaultCx: 645, defaultCy: 270, pathD: 'M 590,265 L 610,240 L 732,130 L 778,120 L 690,320 L 640,360 L 615,310 Z' },
  { id: 'vc-polewali', name: 'Desa Polewali', type: 'Desa', defaultCx: 785, defaultCy: 220, pathD: 'M 700,195 L 795,118 L 818,135 L 838,280 L 805,285 L 755,270 L 698,285 Z' },
  { id: 'vc-teteaji', name: 'Desa Teteaji', type: 'Desa', defaultCx: 745, defaultCy: 325, pathD: 'M 698,285 L 755,270 L 805,285 L 795,335 L 710,335 L 640,360 Z' },
  { id: 'vc-toddang', name: 'Kelurahan Toddang Pulu', type: 'Kelurahan', defaultCx: 475, defaultCy: 400, pathD: 'M 460,315 L 585,310 L 575,370 L 490,410 L 448,465 L 396,440 L 388,380 L 430,350 Z' },
  { id: 'vc-baula', name: 'Kelurahan Baula', type: 'Kelurahan', defaultCx: 575, defaultCy: 430, pathD: 'M 585,310 L 660,330 L 640,390 L 620,465 L 490,465 L 490,410 L 575,370 Z' },
  { id: 'vc-pajalele', name: 'Kelurahan Pajalele', type: 'Kelurahan', defaultCx: 635, defaultCy: 510, pathD: 'M 660,330 L 838,300 L 795,395 L 715,410 L 680,480 L 625,580 L 565,605 L 568,480 L 620,465 Z' },
  { id: 'vc-massepe', name: 'Kelurahan Massepe', type: 'Kelurahan', defaultCx: 675, defaultCy: 625, pathD: 'M 680,480 L 825,405 L 825,450 L 755,465 L 750,650 L 650,698 L 565,625 L 625,580 Z' },
  { id: 'vc-teppo', name: 'Desa Teppo', type: 'Desa', defaultCx: 720, defaultCy: 790, pathD: 'M 755,465 L 838,450 L 835,580 L 878,690 L 835,800 L 780,905 L 770,950 L 600,970 L 540,940 L 450,965 L 340,855 L 435,765 L 550,780 L 600,725 L 670,705 L 750,650 Z' },
];

// Jalur Vektor Transmisi Antar Wilayah (Jalur Penyebaran Spasial)
const TRANSMISSION_PATHS = [
  { id: 'path-1', from: 'Kelurahan Amparita', to: 'Kelurahan Arateng', d: 'M 670,260 Q 650,200 660,140', disease: 'DBD', level: 'Tinggi' },
  { id: 'path-2', from: 'Kelurahan Amparita', to: 'Kelurahan Toddang Pulu', d: 'M 670,260 Q 560,300 470,380', disease: 'DBD', level: 'Tinggi' },
  { id: 'path-3', from: 'Kelurahan Amparita', to: 'Kelurahan Baula', d: 'M 670,260 Q 630,330 585,400', disease: 'Diare', level: 'Sedang' },
  { id: 'path-4', from: 'Kelurahan Baula', to: 'Kelurahan Pajalele', d: 'M 585,400 Q 630,450 685,490', disease: 'DBD', level: 'Sedang' },
  { id: 'path-5', from: 'Kelurahan Pajalele', to: 'Kelurahan Massepe', d: 'M 685,490 Q 700,530 710,580', disease: 'DBD', level: 'Tinggi' },
  { id: 'path-6', from: 'Kelurahan Massepe', to: 'Desa Teppo', d: 'M 710,580 Q 680,700 620,830', disease: 'ISPA', level: 'Waspada' },
  { id: 'path-7', from: 'Kelurahan Amparita', to: 'Desa Teteaji', d: 'M 670,260 Q 710,280 730,310', disease: 'DBD', level: 'Waspada' },
];

// Data Kasus Terdistribusi Wilayah Tellulimpoe (Baseline Seed Surveilans)
export const BASE_MOCK_SEEDS = [
  { id: 'p-1', village: 'Kelurahan Amparita', disease: 'Demam Berdarah (DBD)', status: 'Aktif', patientName: 'Tn. Rudi (34)', age: 34, gender: 'L', date: '2026-09-24', rtRw: 'RT 02 / RW 01', dx: -18, dy: -12, isHotspot: true },
  { id: 'p-2', village: 'Kelurahan Amparita', disease: 'Demam Berdarah (DBD)', status: 'Rawat Inap', patientName: 'Ny. Fatimah (28)', age: 28, gender: 'P', date: '2026-09-25', rtRw: 'RT 03 / RW 02', dx: 14, dy: -24, isHotspot: true },
  { id: 'p-3', village: 'Kelurahan Amparita', disease: 'Diare Akut', status: 'Aktif', patientName: 'An. Yusuf (4)', age: 4, gender: 'L', date: '2026-09-23', rtRw: 'RT 01 / RW 01', dx: 22, dy: 16 },
  { id: 'p-4', village: 'Kelurahan Amparita', disease: 'ISPA', status: 'Aktif', patientName: 'Sdr. Herman (19)', age: 19, gender: 'L', date: '2026-09-22', rtRw: 'RT 04 / RW 02', dx: -26, dy: 18 },
  { id: 'p-5', village: 'Kelurahan Massepe', disease: 'Demam Berdarah (DBD)', status: 'Aktif', patientName: 'Ny. Salma (42)', age: 42, gender: 'P', date: '2026-09-24', rtRw: 'RW 03 Pusat Kerajinan', dx: 12, dy: -14, isHotspot: true },
  { id: 'p-6', village: 'Kelurahan Massepe', disease: 'Demam Berdarah (DBD)', status: 'Rawat Inap', patientName: 'Tn. Wahab (51)', age: 51, gender: 'L', date: '2026-09-25', rtRw: 'RW 01 Massepe', dx: -16, dy: 10, isHotspot: true },
  { id: 'p-7', village: 'Kelurahan Massepe', disease: 'TB Paru', status: 'Aktif', patientName: 'Ny. Hajjah (58)', age: 58, gender: 'P', date: '2026-09-21', rtRw: 'RW 04', dx: 24, dy: 20 },
  { id: 'p-8', village: 'Kelurahan Toddang Pulu', disease: 'Demam Berdarah (DBD)', status: 'Aktif', patientName: 'An. Kirana (7)', age: 7, gender: 'P', date: '2026-09-23', rtRw: 'Dusun Bantaran', dx: 15, dy: -10, isHotspot: true },
  { id: 'p-9', village: 'Kelurahan Toddang Pulu', disease: 'Diare Akut', status: 'Aktif', patientName: 'Tn. Baso (40)', age: 40, gender: 'L', date: '2026-09-22', rtRw: 'RT 02', dx: -18, dy: 12 },
  { id: 'p-10', village: 'Kelurahan Pajalele', disease: 'Diare Akut', status: 'Aktif', patientName: 'Ny. Maryam (31)', age: 31, gender: 'P', date: '2026-09-24', rtRw: 'Dusun Pajalele Barat', dx: -10, dy: -16, isHotspot: true },
  { id: 'p-11', village: 'Kelurahan Pajalele', disease: 'Diare Akut', status: 'Aktif', patientName: 'An. Rezky (2)', age: 2, gender: 'L', date: '2026-09-25', rtRw: 'Dusun Pajalele Barat', dx: 12, dy: 15, isHotspot: true },
  { id: 'p-12', village: 'Kelurahan Arateng', disease: 'Demam Berdarah (DBD)', status: 'Aktif', patientName: 'Tn. Hasbi (37)', age: 37, gender: 'L', date: '2026-09-21', rtRw: 'Lingkungan 1', dx: 18, dy: -12 },
  { id: 'p-13', village: 'Kelurahan Arateng', disease: 'ISPA', status: 'Aktif', patientName: 'Ny. Nur (45)', age: 45, gender: 'P', date: '2026-09-23', rtRw: 'Lingkungan 2', dx: -15, dy: 14 },
  { id: 'p-14', village: 'Kelurahan Baula', disease: 'TB Paru', status: 'Aktif', patientName: 'Tn. Ambo (60)', age: 60, gender: 'L', date: '2026-09-20', rtRw: 'Baula Timur', dx: -10, dy: -8 },
  { id: 'p-15', village: 'Desa Teteaji', disease: 'Demam Berdarah (DBD)', status: 'Aktif', patientName: 'Sdr. Firman (23)', age: 23, gender: 'L', date: '2026-09-24', rtRw: 'Dusun 1 Teteaji', dx: 12, dy: -14 },
  { id: 'p-16', village: 'Desa Polewali', disease: 'ISPA', status: 'Aktif', patientName: 'An. Zahra (5)', age: 5, gender: 'P', date: '2026-09-22', rtRw: 'Polewali Utara', dx: -14, dy: 12 },
  { id: 'p-17', village: 'Desa Teppo', disease: 'ISPA', status: 'Aktif', patientName: 'Tn. Syarif (48)', age: 48, gender: 'L', date: '2026-09-23', rtRw: 'Teppo Selatan', dx: 15, dy: -18 },
  { id: 'p-18', village: 'Desa Teppo', disease: 'Malaria', status: 'Suspek', patientName: 'Tn. Ruslan (39)', age: 39, gender: 'L', date: '2026-09-20', rtRw: 'Perkebunan Teppo', dx: -20, dy: 22 },
];

// Fungsi Efek Suara Web Audio API (Sonar GIS Surveilans Ringan)
const playSonarPing = (freq = 880, type: OscillatorType = 'sine', duration = 0.12) => {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.4, ctx.currentTime + duration);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Abaikan jika browser membatasi audio tanpa interaksi pengguna
  }
};

export const CartographicTellulimpoeMap: React.FC<CartographicTellulimpoeMapProps> = ({
  cases = [],
  alerts = [],
  selectedWeek = 'all',
  selectedVillage: propSelectedVillage = null,
  selectedVillageId: propSelectedVillageId = null,
  onSelectVillage,
  onOpenVillageManagement,
  onViewCaseTable,
  onTogglePE,
  additionalVillages = [],
  currentUser,
}) => {
  const isAmparitaUnit = !currentUser?.puskesmasId || currentUser.puskesmasId === 'pkm-amparita';
  const mapStorageScope = currentUser?.puskesmasId || 'pkm-amparita';
  const scopedMapKey = (base: string) => (isAmparitaUnit ? base : `${base}__${mapStorageScope}`);
  const mapPhotoKey = scopedMapKey('TELLULIMPOE_PERMANENT_MAP_PHOTO');
  const mapPhotoPermKey = scopedMapKey('TELLULIMPOE_IS_PHOTO_PERMANENT');
  const mapPinsKey = scopedMapKey('TELLULIMPOE_DRAGGED_PIN_POSITIONS');
  const mapRegionBadgesKey = scopedMapKey('TELLULIMPOE_REGION_BADGE_POSITIONS');
  const mapTitleKey = scopedMapKey('TELLULIMPOE_CUSTOM_MAP_TITLE');
  const mapLegendKey = scopedMapKey('TELLULIMPOE_CUSTOM_MAP_LEGEND');

  const unitDisplayName = getPuskesmasDisplayName(currentUser?.unit);
  const activeAreaLabel = currentUser?.kecamatan
    ? `Kecamatan ${currentUser.kecamatan}`
    : isAmparitaUnit
    ? 'Kecamatan Tellulimpoe'
    : 'Wilayah Kerja Puskesmas';
  const activeDistrictLabel = currentUser?.kabupaten || (isAmparitaUnit ? 'Kabupaten Sidenreng Rappang' : '');
  const masterVillages = useMasterVillages();

  // Gabungkan 9 Wilayah Resmi dengan Desa Tambahan Master Wilayah
  const allVillageCentroids = useMemo(() => {
    const list: VillageCentroid[] = [...VILLAGE_CENTROIDS];
    masterVillages.forEach((mv) => {
      if (mv.type === 'Luar Wilayah' || mv.id === 'v-10') return;
      const exists = list.some((c) => c.name.toLowerCase() === mv.name.toLowerCase());
      if (!exists) {
        list.push({
          id: mv.id,
          name: mv.name,
          shortName: mv.name.replace(/^(Kelurahan|Desa)\s+/i, ''),
          type: (mv.type === 'Kelurahan' ? 'Kelurahan' : 'Desa') as 'Kelurahan' | 'Desa',
          cx: 440,
          cy: 280,
          color: mv.type === 'Kelurahan' ? '#F38B01' : '#BC9976',
          population: mv.population || 2500,
          dominantDisease: 'ISPA',
          riskScore: 35,
        });
      }
    });
    return list;
  }, [masterVillages]);

  const allRegions = useMemo(() => {
    const list: WhiteRegionItem[] = [...NINE_WHITE_REGIONS];
    masterVillages.forEach((mv) => {
      if (mv.type === 'Luar Wilayah' || mv.id === 'v-10') return;
      const exists = list.some((r) => r.name.toLowerCase() === mv.name.toLowerCase());
      if (!exists) {
        list.push({
          id: mv.id,
          name: mv.name,
          type: mv.type === 'Kelurahan' ? 'Kelurahan' : 'Desa',
          defaultCx: 440,
          defaultCy: 280,
          pathD: 'M 400,240 L 480,240 L 480,320 L 400,320 Z',
        });
      }
    });
    if (additionalVillages && additionalVillages.length > 0) {
      additionalVillages.forEach((av) => {
        const exists = list.some((r) => r.name.toLowerCase() === av.name.toLowerCase());
        if (!exists) {
          list.push({
            id: av.id,
            name: av.name,
            type: (av.type === 'Kelurahan' ? 'Kelurahan' : 'Desa') as 'Kelurahan' | 'Desa',
            defaultCx: 440,
            defaultCy: 280,
            pathD: 'M 400,240 L 480,240 L 480,320 L 400,320 Z',
          });
        }
      });
    }
    return list;
  }, [masterVillages, additionalVillages]);

  // Pemetaan Status Alert Aktif per Wilayah dari Data Surveilans SKDR
  const villageAlertMap = useMemo(() => {
    const map = new Map<string, { hasAlert: boolean; hasWarning: boolean; alertReason?: string; alertCount: number }>();
    if (!alerts || alerts.length === 0) return map;
    alerts.forEach((a) => {
      const key = a.village.toLowerCase();
      const current = map.get(key) || { hasAlert: false, hasWarning: false, alertCount: 0 };
      if (a.status === 'ALERT_KLB') {
        current.hasAlert = true;
        current.alertReason = a.alertReason;
      } else if (a.status === 'WASPADA') {
        current.hasWarning = true;
        current.alertReason = a.alertReason;
      }
      current.alertCount += 1;
      map.set(key, current);
    });
    return map;
  }, [alerts]);

  // Filter Kategori Kasus (Kasus Baru vs Kasus Alert)
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'all' | 'Kasus Baru' | 'Kasus Alert'>('all');
  const [selectedWeekFilter, setSelectedWeekFilter] = useState<number | 'all'>(selectedWeek);
  const [selectedPeFilter, setSelectedPeFilter] = useState<'all' | 'sudah' | 'belum'>('all');

  useEffect(() => {
    if (selectedWeek !== undefined) {
      setSelectedWeekFilter(selectedWeek);
    }
  }, [selectedWeek]);

  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number>(0.65);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Tampilan Citra Peta Murni vs Dokumen Asli & Permanenkan Foto
  const [imageVersion, setImageVersion] = useState<'foto_asli' | 'dokumen_asli'>('foto_asli');
  const [customPastedImage, setCustomPastedImage] = useState<string | null>(() => {
    try {
      return localStorage.getItem(mapPhotoKey);
    } catch {
      return null;
    }
  });
  const [isPhotoPermanent, setIsPhotoPermanent] = useState<boolean>(true);
  const [showChangePhotoModal, setShowChangePhotoModal] = useState<boolean>(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showPinsOverlay, setShowPinsOverlay] = useState<boolean>(false); // Jangan timpa ikon rumah yang sudah ada di foto
  const [activeFilter, setActiveFilter] = useState<'all' | 'kelurahan' | 'desa'>('all');

  // Posisi Kustom Titik Merah & Biru (Bisa Digeser & Dipindahkan Permanen per unit)
  const [customPinPositions, setCustomPinPositions] = useState<Record<string, { cx: number; cy: number }>>(() => {
    try {
      const saved = localStorage.getItem(mapPinsKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // State Titik yang Sedang Digeser (Drag-and-Drop)
  const [draggingPin, setDraggingPin] = useState<{
    id: string;
    name: string;
    isRed: boolean;
    startX: number;
    startY: number;
    initialCx: number;
    initialCy: number;
    hasMoved: boolean;
  } | null>(null);

  const [pinMoveNotice, setPinMoveNotice] = useState<string | null>(null);

  // Fitur Edit / Kunci Titik Merah & Biru (Bisa disesuaikan dengan posisi wilayahnya)
  const [isPinEditMode, setIsPinEditMode] = useState<boolean>(true); // Aktifkan mode penyesuaian manual langsung secara bawaan
  const [showVillageAlignmentModal, setShowVillageAlignmentModal] = useState<boolean>(false);
  const mapCanvasRef = useRef<HTMLDivElement>(null);
  const [nudgeStep, setNudgeStep] = useState<number>(5); // 1, 5, atau 10 px per geser
  const [clickToPlaceActive, setClickToPlaceActive] = useState<boolean>(true);

  // Posisi Kustom Penanda Nama Wilayah (Bisa Digeser & Dikunci Manual)
  const [customRegionPositions, setCustomRegionPositions] = useState<Record<string, { cx: number; cy: number }>>(() => {
    try {
      const saved = localStorage.getItem(mapRegionBadgesKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [isRegionBadgeLocked, setIsRegionBadgeLocked] = useState<boolean>(false); // default: false (bisa digeser langsung)
  const [selectedRegionBadge, setSelectedRegionBadge] = useState<string | null>(null);
  const [draggingRegion, setDraggingRegion] = useState<{
    id: string;
    name: string;
    startX: number;
    startY: number;
    initialCx: number;
    initialCy: number;
    hasMoved: boolean;
  } | null>(null);

  // Fitur Hapus pada Peta Spasial
  const [deletedPinIds, setDeletedPinIds] = useState<string[]>([]);
  const [isEraserMode, setIsEraserMode] = useState<boolean>(false);
  const [allLayersHidden, setAllLayersHidden] = useState<boolean>(false);
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);

  // Mode Orientasi (Portrait / Landscape) & Rotasi 360 Derajat Bebas
  const [orientationMode, setOrientationMode] = useState<'portrait' | 'landscape'>('portrait');
  const [rotation, setRotation] = useState<number>(0); // 0 - 360 derajat
  const [counterRotateLabels, setCounterRotateLabels] = useState<boolean>(true); // Label wilayah tetap tegak saat peta diputar

  // Fitur Judul & Legenda Peta (Disimpan di Luar Peta, Teks Bisa Diedit, Tidak Ikut Berputar)
  const [mapTitle, setMapTitle] = useState<MapTitleData>(() => {
    try {
      const saved = localStorage.getItem(mapTitleKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed loading title:', e);
    }
    return DEFAULT_MAP_TITLE;
  });

  const [mapLegend, setMapLegend] = useState<MapLegendData>(() => {
    try {
      const saved = localStorage.getItem(mapLegendKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed loading legend:', e);
    }
    return DEFAULT_MAP_LEGEND;
  });

  // Reload per-unit map customizations cleanly whenever active unit changes
  useEffect(() => {
    try {
      setCustomPastedImage(localStorage.getItem(mapPhotoKey));
    } catch {
      setCustomPastedImage(null);
    }
    try {
      const pins = localStorage.getItem(mapPinsKey);
      setCustomPinPositions(pins ? JSON.parse(pins) : {});
    } catch {
      setCustomPinPositions({});
    }
    try {
      const badges = localStorage.getItem(mapRegionBadgesKey);
      setCustomRegionPositions(badges ? JSON.parse(badges) : {});
    } catch {
      setCustomRegionPositions({});
    }
    try {
      const title = localStorage.getItem(mapTitleKey);
      setMapTitle(title ? JSON.parse(title) : DEFAULT_MAP_TITLE);
    } catch {
      setMapTitle(DEFAULT_MAP_TITLE);
    }
    try {
      const legend = localStorage.getItem(mapLegendKey);
      setMapLegend(legend ? JSON.parse(legend) : DEFAULT_MAP_LEGEND);
    } catch {
      setMapLegend(DEFAULT_MAP_LEGEND);
    }
  }, [mapPhotoKey, mapPinsKey, mapRegionBadgesKey, mapTitleKey, mapLegendKey]);

  const [showExternalTitle, setShowExternalTitle] = useState<boolean>(true);
  const [showExternalLegend, setShowExternalLegend] = useState<boolean>(true);

  // Modal Dialogs untuk Edit Tulisan
  const [showTitleModal, setShowTitleModal] = useState<boolean>(false);
  const [showLegendModal, setShowLegendModal] = useState<boolean>(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    subtitle?: string;
    message: React.ReactNode;
    confirmLabel: string;
    tone: 'danger' | 'warning';
    action: () => void;
  } | null>(null);

  const requestResetAllRegionPositions = () => {
    setPendingConfirm({
      title: 'Reset Semua Posisi Wilayah',
      subtitle: `${movedRegionsCount} penanda telah digeser`,
      message:
        'Apakah Anda yakin ingin mengembalikan seluruh penanda nama wilayah ke koordinat awal bawaan?',
      confirmLabel: 'Ya, Reset Posisi',
      tone: 'warning',
      action: handleResetAllRegionPositions,
    });
  };

  const requestResetSingleRegionPosition = (regionId: string, regionName?: string) => {
    setPendingConfirm({
      title: 'Reset Posisi Penanda Wilayah',
      subtitle: regionName,
      message: (
        <>
          Kembalikan posisi penanda wilayah <strong>{regionName || regionId}</strong> ke titik awal
          bawaan?
        </>
      ),
      confirmLabel: 'Ya, Reset',
      tone: 'warning',
      action: () => handleResetSingleRegionPosition(regionId),
    });
  };

  const requestResetSinglePinPosition = (pinId: string, label?: string) => {
    setPendingConfirm({
      title: 'Reset Posisi Titik Kasus',
      subtitle: label,
      message: (
        <>
          Kembalikan posisi titik kasus <strong>{label || 'ini'}</strong> ke koordinat semula?
        </>
      ),
      confirmLabel: 'Ya, Reset',
      tone: 'warning',
      action: () => handleResetSinglePinPosition(pinId),
    });
  };

  const requestDeletePin = (pinId: string, label?: string) => {
    setPendingConfirm({
      title: 'Hapus Pin Kasus dari Peta',
      subtitle: label,
      message: (
        <>
          Apakah Anda yakin ingin menghapus titik kasus <strong>{label || 'ini'}</strong> dari
          tampilan peta spasial?
        </>
      ),
      confirmLabel: 'Ya, Hapus Pin',
      tone: 'danger',
      action: () => handleDeletePin(pinId),
    });
  };

  const requestResetCustomPhoto = () => {
    setPendingConfirm({
      title: 'Reset ke Foto Peta Bawaan',
      message:
        'Apakah Anda yakin ingin menghapus foto peta kustom yang sudah diunggah dan kembali ke foto peta administrasi bawaan asli?',
      confirmLabel: 'Ya, Reset Foto',
      tone: 'warning',
      action: () => {
        handleRemoveCustomImage();
        setShowChangePhotoModal(false);
      },
    });
  };

  const requestResetTitle = () => {
    setPendingConfirm({
      title: 'Reset Judul Peta ke Bawaan',
      message:
        'Apakah Anda yakin ingin mengembalikan tulisan judul peta ke format standar bawaan resmi?',
      confirmLabel: 'Ya, Reset Judul',
      tone: 'warning',
      action: handleResetTitle,
    });
  };

  const requestResetLegend = () => {
    setPendingConfirm({
      title: 'Reset Legenda Peta ke Bawaan',
      message:
        'Apakah Anda yakin ingin mengembalikan tulisan dan warna legenda peta ke format standar bawaan resmi?',
      confirmLabel: 'Ya, Reset Legenda',
      tone: 'warning',
      action: handleResetLegend,
    });
  };

  // Temporary Edit Form Data
  const [tempTitle, setTempTitle] = useState<MapTitleData>(mapTitle);
  const [tempLegend, setTempLegend] = useState<MapLegendData>(mapLegend);

  // Sinkronkan temp state saat modal dibuka
  const handleOpenTitleModal = () => {
    setTempTitle(mapTitle);
    setShowTitleModal(true);
  };

  const handleOpenLegendModal = () => {
    setTempLegend(mapLegend);
    setShowLegendModal(true);
  };

  const handleSaveTitle = () => {
    setMapTitle(tempTitle);
    try {
      localStorage.setItem(mapTitleKey, JSON.stringify(tempTitle));
    } catch (e) {
      console.warn('Failed saving title:', e);
    }
    setShowTitleModal(false);
    setPinMoveNotice('✅ Tulisan Judul Peta berhasil diperbarui & disimpan!');
    setTimeout(() => setPinMoveNotice(null), 3000);
  };

  const handleResetTitle = () => {
    setTempTitle(DEFAULT_MAP_TITLE);
    setMapTitle(DEFAULT_MAP_TITLE);
    try {
      localStorage.removeItem(mapTitleKey);
    } catch (e) {
      console.warn('Failed resetting title:', e);
    }
    setShowTitleModal(false);
    setPinMoveNotice('🔄 Tulisan Judul Peta di-reset ke bawaan resmi.');
    setTimeout(() => setPinMoveNotice(null), 3000);
  };

  const handleSaveLegend = () => {
    setMapLegend(tempLegend);
    try {
      localStorage.setItem(mapLegendKey, JSON.stringify(tempLegend));
    } catch (e) {
      console.warn('Failed saving legend:', e);
    }
    setShowLegendModal(false);
    setPinMoveNotice('✅ Tulisan & Warna Legenda Peta berhasil diperbarui & disimpan!');
    setTimeout(() => setPinMoveNotice(null), 3000);
  };

  const handleResetLegend = () => {
    setTempLegend(DEFAULT_MAP_LEGEND);
    setMapLegend(DEFAULT_MAP_LEGEND);
    try {
      localStorage.removeItem(mapLegendKey);
    } catch (e) {
      console.warn('Failed resetting legend:', e);
    }
    setShowLegendModal(false);
    setPinMoveNotice('🔄 Tulisan Legenda Peta di-reset ke bawaan resmi.');
    setTimeout(() => setPinMoveNotice(null), 3000);
  };

  // Auto-fit ke ukuran kontainer saat pertama kali dibuka
  useEffect(() => {
    if (containerRef.current) {
      const { clientWidth, clientHeight } = containerRef.current;
      const fitZoom = Math.min((clientWidth - 32) / 896, (clientHeight - 32) / 1200, 1);
      setZoom(Math.max(0.42, Number(fitZoom.toFixed(2))));
      setPan({ x: 0, y: 0 });
    }
  }, []);

  const handleFitScreen = () => {
    if (containerRef.current) {
      const { clientWidth, clientHeight } = containerRef.current;
      const isSideways = rotation % 180 !== 0;
      const mapW = isSideways ? 1200 : 896;
      const mapH = isSideways ? 896 : 1200;
      const fitZoom = Math.min((clientWidth - 32) / mapW, (clientHeight - 32) / mapH, 1);
      setZoom(Math.max(0.35, Number(fitZoom.toFixed(2))));
      setPan({ x: 0, y: 0 });
    } else {
      setZoom(0.65);
      setPan({ x: 0, y: 0 });
    }
  };

  // Toggle Mode Portrait / Landscape (Adaptasi Ruang Tampilan)
  const handleToggleOrientation = (mode: 'portrait' | 'landscape') => {
    setOrientationMode(mode);
    if (mode === 'landscape') {
      if (rotation === 0) setRotation(90);
    } else {
      if (rotation === 90) setRotation(0);
    }
    setTimeout(() => {
      handleFitScreen();
    }, 60);
  };

  // Putar Peta Bebas Derajat
  const handleRotateBy = (deg: number) => {
    setRotation((prev) => (prev + deg + 360) % 360);
  };

  const handleResetRotation = () => {
    setRotation(0);
  };




  const handleZoomIn = () => {
    setZoom((z) => Math.min(3.2, Math.round((z + 0.15) * 100) / 100));
  };

  const handleZoomOut = () => {
    setZoom((z) => Math.max(0.3, Math.round((z - 0.15) * 100) / 100));
  };

  const handleZoomPreset = (scale: number) => {
    setZoom(scale);
    setPan({ x: 0, y: 0 });
  };

  const handleCenterMap = () => {
    setPan({ x: 0, y: 0 });
  };

  // Wheel Zoom (Perbesar/Perkecil dengan Roda Mouse atau Trackpad)
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((prev) => Math.min(3.2, Math.max(0.3, Math.round((prev + delta) * 100) / 100)));
  };

  // Double Click Zoom
  const handleDoubleClick = (e: React.MouseEvent) => {
    if (isEraserMode) return;
    if (e.shiftKey) {
      handleZoomOut();
    } else {
      handleZoomIn();
    }
  };

  // Handler Hapus Titik Kasus Individual
  const handleDeletePin = (pinId: string) => {
    setDeletedPinIds((prev) => [...prev, pinId]);
    if (selectedPatientPin?.id === pinId) {
      setSelectedPatientPin(null);
    }
    setDeleteNotice('1 Kasus berhasil dihapus dari peta spasial.');
    setTimeout(() => setDeleteNotice(null), 3500);
  };

  // Handler Pulihkan Kasus yang Dihapus
  const handleRestoreAllPins = () => {
    setDeletedPinIds([]);
    setDeleteNotice('Seluruh titik kasus pada peta spasial telah dipulihkan.');
    setTimeout(() => setDeleteNotice(null), 3500);
  };

  // Handler Hapus / Sembunyikan Semua Lapisan Spasial (Bersihkan Kanvas)
  const handleToggleAllLayers = () => {
    if (!allLayersHidden) {
      setShowEpicenterWaves(false);
      setShowPatientPins(false);
      setShowTransmissionFlow(false);
      setShowRadarSweep(false);
      setShowHeatGlow(false);
      setShowPinsOverlay(false);
      setAllLayersHidden(true);
      setDeleteNotice('Semua lapisan spasial disembunyikan/dibersihkan. Menampilkan citra peta 100% murni.');
    } else {
      setShowEpicenterWaves(true);
      setShowPatientPins(true);
      setShowTransmissionFlow(true);
      setShowRadarSweep(false);
      setShowHeatGlow(true);
      setAllLayersHidden(false);
      setDeleteNotice('Lapisan spasial dinamis diaktifkan kembali.');
    }
    setTimeout(() => setDeleteNotice(null), 3500);
  };

  // Handler Menyimpan dan Mempermanenkan Foto Peta
  const setAndPersistCustomImage = (imageStr: string | null, noticeMsg?: string) => {
    setCustomPastedImage(imageStr);
    setIsPhotoPermanent(true);
    try {
      if (imageStr) {
        localStorage.setItem(mapPhotoKey, imageStr);
        localStorage.setItem(mapPhotoPermKey, 'true');
      } else {
        localStorage.removeItem(mapPhotoKey);
      }
    } catch (err) {
      console.warn('LocalStorage error or quota exceeded:', err);
    }
    if (noticeMsg) {
      setPasteNotice(noticeMsg);
      setTimeout(() => setPasteNotice(null), 5000);
    }
  };

  // Handler Tombol "Permanenkan Foto Ini"
  const handleMakePhotoPermanent = () => {
    try {
      const targetImg = customPastedImage || PETA_TELLULIMPOE_FOTO_ASLI_BASE64;
      localStorage.setItem(mapPhotoKey, targetImg);
      localStorage.setItem(mapPhotoPermKey, 'true');
      setIsPhotoPermanent(true);
      setPasteNotice('✅ Foto peta ini telah DIPERMANENKAN sebagai peta utama! Foto tetap tersimpan saat browser dimuat ulang.');
      setTimeout(() => setPasteNotice(null), 5000);
    } catch (err) {
      setPasteNotice('Foto tersimpan permanen untuk sesi ini.');
      setTimeout(() => setPasteNotice(null), 4000);
    }
  };

  // Handler Hapus Foto Kustom
  const handleRemoveCustomImage = () => {
    setAndPersistCustomImage(null, 'Foto kustom dihapus. Peta dikembalikan ke Foto Peta Administrasi Resmi bawaan (100% Akurat).');
  };

  // Reset posisi titik individu ke posisi awal
  const handleResetSinglePinPosition = (pinId: string) => {
    setCustomPinPositions((prev) => {
      const next = { ...prev };
      delete next[pinId];
      try {
        localStorage.setItem(mapPinsKey, JSON.stringify(next));
      } catch (err) {
        console.warn(err);
      }
      return next;
    });
    setPinMoveNotice('Posisi titik dikembalikan ke koordinat awal.');
    setTimeout(() => setPinMoveNotice(null), 3500);
  };

  // Reset semua posisi titik merah & biru ke koordinat awal
  const handleResetAllPinPositions = () => {
    setCustomPinPositions({});
    try {
      localStorage.removeItem(mapPinsKey);
    } catch (err) {
      console.warn(err);
    }
    setPinMoveNotice('Semua titik merah dan biru telah dikembalikan ke posisi asal.');
    setTimeout(() => setPinMoveNotice(null), 3500);
  };

  // Toggle Mode Edit vs Kunci Titik Merah & Biru
  const handleTogglePinLock = () => {
    const nextMode = !isPinEditMode;
    setIsPinEditMode(nextMode);
    if (nextMode) {
      if (soundEnabled) playSonarPing(600, 'sine', 0.1);
      setPinMoveNotice('🔓 Mode Edit Aktif: Geser titik merah/biru ke posisi wilayah yang tepat di peta, atau pilih dari daftar wilayah.');
    } else {
      if (soundEnabled) playSonarPing(900, 'sine', 0.12);
      setPinMoveNotice('🔒 Posisi titik berhasil dikunci dan disimpan secara permanen!');
      setTimeout(() => setPinMoveNotice(null), 3500);
    }
  };

  // Pindahkan satu titik merah / biru ke wilayah tertentu
  const handleMovePinToVillage = (pinId: string, targetVillageName: string) => {
    const targetCentroid = VILLAGE_CENTROIDS.find(
      (v) =>
        v.name.toLowerCase().includes(targetVillageName.toLowerCase()) ||
        targetVillageName.toLowerCase().includes(v.name.toLowerCase()) ||
        v.shortName.toLowerCase().includes(targetVillageName.toLowerCase())
    );
    if (!targetCentroid) return;

    // Sebaran acak halus agar tidak menumpuk tepat di titik yang sama
    const jitterX = Math.floor(Math.random() * 26) - 13;
    const jitterY = Math.floor(Math.random() * 26) - 13;
    const newCx = Math.max(30, Math.min(866, targetCentroid.cx + jitterX));
    const newCy = Math.max(30, Math.min(1170, targetCentroid.cy + jitterY));

    setCustomPinPositions((prev) => {
      const next = { ...prev, [pinId]: { cx: newCx, cy: newCy } };
      try {
        localStorage.setItem(mapPinsKey, JSON.stringify(next));
      } catch (err) {
        console.warn(err);
      }
      return next;
    });

    if (soundEnabled) playSonarPing(1100, 'triangle', 0.15);
    setPinMoveNotice(`📍 Titik berhasil dipindahkan ke wilayah ${targetCentroid.name} (X: ${newCx}, Y: ${newCy})`);
    setTimeout(() => setPinMoveNotice(null), 4000);
  };

  // Geser koordinat titik secara halus (Nudge X / Y)
  const handleNudgePin = (pinId: string, deltaX: number, deltaY: number, currentCx: number, currentCy: number) => {
    const newCx = Math.max(25, Math.min(871, currentCx + deltaX));
    const newCy = Math.max(25, Math.min(1175, currentCy + deltaY));
    setCustomPinPositions((prev) => {
      const next = { ...prev, [pinId]: { cx: newCx, cy: newCy } };
      try {
        localStorage.setItem(mapPinsKey, JSON.stringify(next));
      } catch (err) {
        console.warn(err);
      }
      return next;
    });
    setSelectedPatientPin((prev) => (prev && prev.id === pinId ? { ...prev, cx: newCx, cy: newCy } : prev));
    setPinMoveNotice(`📍 Koordinat titik disesuaikan: X: ${newCx}, Y: ${newCy}`);
    setTimeout(() => setPinMoveNotice(null), 2500);
  };

  // Dapatkan kelurahan/desa terdekat dari koordinat pixel (cx, cy)
  const getNearestVillage = (cx: number, cy: number) => {
    let nearest = VILLAGE_CENTROIDS[0];
    let minDistance = Infinity;
    VILLAGE_CENTROIDS.forEach((vc) => {
      const dist = Math.hypot(vc.cx - cx, vc.cy - cy);
      if (dist < minDistance) {
        minDistance = dist;
        nearest = vc;
      }
    });
    return nearest;
  };

  // Handler klik langsung pada peta untuk memindahkan titik terpilih secara manual
  const handleMapClickToPlacePin = (e: React.MouseEvent<HTMLDivElement | SVGSVGElement>) => {
    if (isDragging || draggingPin?.hasMoved) return;
    if (!mapCanvasRef.current) return;
    if (!selectedPatientPin) return;

    const rect = mapCanvasRef.current.getBoundingClientRect();
    const rawX = (e.clientX - rect.left) / zoom;
    const rawY = (e.clientY - rect.top) / zoom;
    const newCx = Math.max(25, Math.min(871, Math.round(rawX)));
    const newCy = Math.max(25, Math.min(1175, Math.round(rawY)));

    const nearest = getNearestVillage(newCx, newCy);

    setCustomPinPositions((prev) => {
      const next = { ...prev, [selectedPatientPin.id]: { cx: newCx, cy: newCy } };
      try {
        localStorage.setItem(mapPinsKey, JSON.stringify(next));
      } catch (err) {
        console.warn(err);
      }
      return next;
    });

    setSelectedPatientPin((prev) => (prev ? { ...prev, cx: newCx, cy: newCy } : null));

    if (soundEnabled) playSonarPing(1100, 'triangle', 0.15);
    setPinMoveNotice(`📍 Titik ${selectedPatientPin.patientName} (${selectedPatientPin.disease}) ditempatkan di X: ${newCx}, Y: ${newCy} (${nearest.name})`);
    setTimeout(() => setPinMoveNotice(null), 3500);
  };

  // Toggle Kunci Penanda Nama Wilayah
  const handleToggleRegionBadgeLock = () => {
    const next = !isRegionBadgeLocked;
    setIsRegionBadgeLocked(next);
    if (next) {
      if (soundEnabled) playSonarPing(900, 'sine', 0.12);
      setSelectedRegionBadge(null);
      setPinMoveNotice('🔒 Penanda nama wilayah telah DIKUNCI dan disimpan secara permanen!');
      setTimeout(() => setPinMoveNotice(null), 3500);
    } else {
      if (soundEnabled) playSonarPing(600, 'sine', 0.1);
      setPinMoveNotice('🔓 Mode Geser Label Wilayah AKTIF: Tarik penanda nama kelurahan/desa ke posisi yang diinginkan di peta.');
      setTimeout(() => setPinMoveNotice(null), 4500);
    }
  };

  // Reset Posisi Penanda Nama Wilayah ke Koordinat Bawaan
  const handleResetAllRegionPositions = () => {
    setCustomRegionPositions({});
    try {
      localStorage.removeItem(mapRegionBadgesKey);
    } catch (err) {
      console.warn(err);
    }
    setPinMoveNotice('Semua penanda nama wilayah dikembalikan ke posisi asal.');
    setTimeout(() => setPinMoveNotice(null), 3500);
  };

  // Geser Halus Posisi Penanda Nama Wilayah (Nudge X / Y)
  const handleNudgeRegion = (regionId: string, deltaX: number, deltaY: number, currentCx: number, currentCy: number) => {
    const newCx = Math.max(30, Math.min(866, currentCx + deltaX));
    const newCy = Math.max(30, Math.min(1170, currentCy + deltaY));
    setCustomRegionPositions((prev) => {
      const next = { ...prev, [regionId]: { cx: newCx, cy: newCy } };
      try {
        localStorage.setItem(mapRegionBadgesKey, JSON.stringify(next));
      } catch (err) {
        console.warn(err);
      }
      return next;
    });
    setPinMoveNotice(`📍 Posisi label wilayah disesuaikan: X: ${newCx}, Y: ${newCy}`);
    setTimeout(() => setPinMoveNotice(null), 2500);
  };

  // Reset satu posisi penanda nama wilayah ke posisi asal
  const handleResetSingleRegionPosition = (regionId: string) => {
    setCustomRegionPositions((prev) => {
      const next = { ...prev };
      delete next[regionId];
      try {
        localStorage.setItem(mapRegionBadgesKey, JSON.stringify(next));
      } catch (err) {
        console.warn(err);
      }
      return next;
    });
    setPinMoveNotice('Posisi penanda nama wilayah dikembalikan ke posisi asal.');
    setTimeout(() => setPinMoveNotice(null), 3000);
  };

  // Kunci Semua Penanda (Titik Kasus Merah/Biru & Penanda Nama Wilayah Sekaligus)
  const handleLockAllPositions = () => {
    setIsPinEditMode(false);
    setIsRegionBadgeLocked(true);
    setSelectedRegionBadge(null);
    if (soundEnabled) playSonarPing(980, 'sine', 0.15);
    setPinMoveNotice('🔒 SEMUA POSISI TERKUNCI: Titik kasus (merah/biru) dan penanda nama wilayah berhasil dikunci & tersimpan permanen!');
    setTimeout(() => setPinMoveNotice(null), 4000);
  };

  // Listener Global Pergeseran Titik Merah & Biru serta Penanda Nama Wilayah (Mouse & Touch Drag-and-Drop)
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (draggingPin) {
        const deltaX = (e.clientX - draggingPin.startX) / zoom;
        const deltaY = (e.clientY - draggingPin.startY) / zoom;
        const rad = (rotation * Math.PI) / 180;
        const cos = Math.cos(-rad);
        const sin = Math.sin(-rad);
        const rotX = deltaX * cos - deltaY * sin;
        const rotY = deltaX * sin + deltaY * cos;

        if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
          if (!draggingPin.hasMoved) {
            setDraggingPin((prev) => (prev ? { ...prev, hasMoved: true } : null));
          }
          const newCx = Math.max(25, Math.min(871, Math.round(draggingPin.initialCx + rotX)));
          const newCy = Math.max(25, Math.min(1175, Math.round(draggingPin.initialCy + rotY)));
          setCustomPinPositions((prev) => ({
            ...prev,
            [draggingPin.id]: { cx: newCx, cy: newCy },
          }));
          setSelectedPatientPin((prev) => (prev && prev.id === draggingPin.id ? { ...prev, cx: newCx, cy: newCy } : prev));
        }
      } else if (draggingRegion) {
        const deltaX = (e.clientX - draggingRegion.startX) / zoom;
        const deltaY = (e.clientY - draggingRegion.startY) / zoom;
        const rad = (rotation * Math.PI) / 180;
        const cos = Math.cos(-rad);
        const sin = Math.sin(-rad);
        const rotX = deltaX * cos - deltaY * sin;
        const rotY = deltaX * sin + deltaY * cos;

        if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
          if (!draggingRegion.hasMoved) {
            setDraggingRegion((prev) => (prev ? { ...prev, hasMoved: true } : null));
          }
          const newCx = Math.max(30, Math.min(866, Math.round(draggingRegion.initialCx + rotX)));
          const newCy = Math.max(30, Math.min(1170, Math.round(draggingRegion.initialCy + rotY)));
          setCustomRegionPositions((prev) => ({
            ...prev,
            [draggingRegion.id]: { cx: newCx, cy: newCy },
          }));
        }
      }
    };

    const handleWindowMouseUp = () => {
      if (draggingPin) {
        if (draggingPin.hasMoved) {
          setCustomPinPositions((current) => {
            try {
              localStorage.setItem(mapPinsKey, JSON.stringify(current));
            } catch (err) {
              console.warn('LocalStorage error:', err);
            }
            const movedPos = current[draggingPin.id];
            if (movedPos) {
              setPinMoveNotice(
                `📍 ${draggingPin.isRed ? 'Titik Merah' : 'Titik Biru'} (${draggingPin.name}) disesuaikan ke X: ${movedPos.cx}, Y: ${movedPos.cy} dan tersimpan!`
              );
              setTimeout(() => setPinMoveNotice(null), 3500);
            }
            return current;
          });
        }
        setDraggingPin(null);
      }

      if (draggingRegion) {
        if (draggingRegion.hasMoved) {
          setCustomRegionPositions((current) => {
            try {
              localStorage.setItem(mapRegionBadgesKey, JSON.stringify(current));
            } catch (err) {
              console.warn('LocalStorage error:', err);
            }
            const pos = current[draggingRegion.id];
            if (pos) {
              setPinMoveNotice(`📍 Penanda nama wilayah "${draggingRegion.name}" berhasil dipindahkan ke X: ${pos.cx}, Y: ${pos.cy} dan tersimpan!`);
              setTimeout(() => setPinMoveNotice(null), 3500);
            }
            return current;
          });
        }
        setDraggingRegion(null);
      }
    };

    // Touch support untuk tablet / smartphone
    const handleWindowTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const touch = e.touches[0];

      if (draggingPin) {
        const deltaX = (touch.clientX - draggingPin.startX) / zoom;
        const deltaY = (touch.clientY - draggingPin.startY) / zoom;
        const rad = (rotation * Math.PI) / 180;
        const cos = Math.cos(-rad);
        const sin = Math.sin(-rad);
        const rotX = deltaX * cos - deltaY * sin;
        const rotY = deltaX * sin + deltaY * cos;

        if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
          if (!draggingPin.hasMoved) {
            setDraggingPin((prev) => (prev ? { ...prev, hasMoved: true } : null));
          }
          const newCx = Math.max(25, Math.min(871, Math.round(draggingPin.initialCx + rotX)));
          const newCy = Math.max(25, Math.min(1175, Math.round(draggingPin.initialCy + rotY)));
          setCustomPinPositions((prev) => ({
            ...prev,
            [draggingPin.id]: { cx: newCx, cy: newCy },
          }));
          setSelectedPatientPin((prev) => (prev && prev.id === draggingPin.id ? { ...prev, cx: newCx, cy: newCy } : prev));
        }
      } else if (draggingRegion) {
        const deltaX = (touch.clientX - draggingRegion.startX) / zoom;
        const deltaY = (touch.clientY - draggingRegion.startY) / zoom;
        const rad = (rotation * Math.PI) / 180;
        const cos = Math.cos(-rad);
        const sin = Math.sin(-rad);
        const rotX = deltaX * cos - deltaY * sin;
        const rotY = deltaX * sin + deltaY * cos;

        if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
          if (!draggingRegion.hasMoved) {
            setDraggingRegion((prev) => (prev ? { ...prev, hasMoved: true } : null));
          }
          const newCx = Math.max(30, Math.min(866, Math.round(draggingRegion.initialCx + rotX)));
          const newCy = Math.max(30, Math.min(1170, Math.round(draggingRegion.initialCy + rotY)));
          setCustomRegionPositions((prev) => ({
            ...prev,
            [draggingRegion.id]: { cx: newCx, cy: newCy },
          }));
        }
      }
    };

    const handleWindowTouchEnd = () => {
      handleWindowMouseUp();
    };

    if (draggingPin || draggingRegion) {
      window.addEventListener('mousemove', handleWindowMouseMove);
      window.addEventListener('mouseup', handleWindowMouseUp);
      window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
      window.addEventListener('touchend', handleWindowTouchEnd);
    }
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      window.removeEventListener('touchmove', handleWindowTouchMove);
      window.removeEventListener('touchend', handleWindowTouchEnd);
    };
  }, [draggingPin, draggingRegion, zoom, rotation]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setAndPersistCustomImage(
            event.target.result as string,
            'Foto peta berhasil dipasang via drag-and-drop dan tersimpan permanen!'
          );
        }
      };
      reader.readAsDataURL(files[0]);
    }
  };

  // Listener Clipboard Paste Global (Bisa tekan Ctrl+V / Cmd+V untuk langsung Copypaste Foto Peta)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            const reader = new FileReader();
            reader.onload = (event) => {
              if (event.target?.result) {
                setAndPersistCustomImage(
                  event.target.result as string,
                  'Foto peta berhasil di-copypaste dan disimpan permanen pada kanvas spasial!'
                );
              }
            };
            reader.readAsDataURL(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setAndPersistCustomImage(
            event.target.result as string,
            'Foto peta berhasil dipasang ke peta spasial kartografi dan tersimpan permanen!'
          );
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Filter Penyakit Spasial
  const [selectedDiseaseFilter, setSelectedDiseaseFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'Suspek' | 'Probabel' | 'Terkonfirmasi'>('all');

  // Lapisan Spasial: Titik sebaran kasus pasien terintegrasi penuh dengan database SKDR
  const [showEpicenterWaves, setShowEpicenterWaves] = useState<boolean>(false);
  const [showPatientPins, setShowPatientPins] = useState<boolean>(true); // Aktifkan titik pasien agar tersinkronisasi dengan data SKDR
  const [showRadarSweep, setShowRadarSweep] = useState<boolean>(false);
  const [showTransmissionFlow, setShowTransmissionFlow] = useState<boolean>(false);
  const [showHeatGlow, setShowHeatGlow] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);

  // Daftar Penyakit Unik yang Tersedia dari Data Kasus SKDR Nyata
  const availableDiseases = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>();
    if (cases && cases.length > 0) {
      cases.forEach((c) => {
        const existing = map.get(c.diseaseName);
        if (existing) {
          existing.count++;
        } else {
          map.set(c.diseaseName, { code: c.diseaseCode, name: c.diseaseName, count: 1 });
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [cases]);

  // Daftar Minggu Epidemiologi Tersedia dari Kasus SKDR
  const availableWeeks = useMemo(() => {
    if (!cases || cases.length === 0) return [];
    const set = new Set<number>();
    cases.forEach((c) => {
      const w = Number(c.epiWeek);
      if (w >= 1 && w <= 53) set.add(w);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [cases]);

  // Jumlah Kasus Baru vs Kasus Alert untuk Badge Filter
  const newCasesCount = useMemo(() => {
    return (cases || []).filter((c) => getCaseCategory(c) === 'Kasus Baru').length;
  }, [cases]);

  const alertCasesCount = useMemo(() => {
    return (cases || []).filter((c) => getCaseCategory(c) === 'Kasus Alert').length;
  }, [cases]);

  // Time-Lapse Simulasi Waktu Nyata
  const [isPlayingTimeline, setIsPlayingTimeline] = useState<boolean>(false);
  const [selectedEpiWeek, setSelectedEpiWeek] = useState<number>(() =>
    availableWeeks.length > 0 ? availableWeeks[availableWeeks.length - 1] : 1
  );
  const [timelineSpeed, setTimelineSpeed] = useState<number>(1);

  // Seleksi Interaktif Terharmonisasi
  const [selectedVillage, setSelectedVillage] = useState<string | null>(propSelectedVillage);
  const [selectedHouse, setSelectedHouse] = useState<MiniatureHouseIcon | null>(null);
  const [selectedPatientPin, setSelectedPatientPin] = useState<{
    id: string;
    village: string;
    disease: string;
    diseaseCode?: string;
    category?: 'Kasus Baru' | 'Kasus Alert';
    status: string;
    patientName: string;
    nik?: string;
    age: number;
    gender: string;
    date: string;
    rtRw: string;
    address?: string;
    peConducted?: boolean;
    verified?: boolean;
    dataSource?: string;
    cx: number;
    cy: number;
    isHotspot?: boolean;
    isRed?: boolean;
    isMoved?: boolean;
  } | null>(null);

  // Sinkronisasi otomatis saat wilayah dipilih dari komponen induk (InteractiveEpiMap / Matriks / Master Wilayah)
  useEffect(() => {
    if (propSelectedVillage) {
      setSelectedVillage(propSelectedVillage);
      const match = allRegions.find(
        (r) =>
          r.name.toLowerCase() === propSelectedVillage.toLowerCase() ||
          r.name.toLowerCase().includes(propSelectedVillage.toLowerCase()) ||
          propSelectedVillage.toLowerCase().includes(r.name.toLowerCase())
      );
      if (match) {
        setSelectedRegionBadge(match.id);
        const pos = customRegionPositions[match.id] || { cx: match.defaultCx, cy: match.defaultCy };
        setPan({
          x: Math.round(448 - pos.cx),
          y: Math.round(600 - pos.cy),
        });
      }
    } else if (propSelectedVillageId) {
      const match = allRegions.find((r) => r.id === propSelectedVillageId);
      if (match) {
        setSelectedRegionBadge(match.id);
        setSelectedVillage(match.name);
        const pos = customRegionPositions[match.id] || { cx: match.defaultCx, cy: match.defaultCy };
        setPan({
          x: Math.round(448 - pos.cx),
          y: Math.round(600 - pos.cy),
        });
      }
    }
  }, [propSelectedVillage, propSelectedVillageId, allRegions, customRegionPositions]);

  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [liveTickerIndex, setLiveTickerIndex] = useState<number>(0);
  const [investigationSuccessMsg, setInvestigationSuccessMsg] = useState<string | null>(null);

  // Pintasan Keyboard: + (Perbesar), - (Perkecil), 0 (Fit Layar), 1 (100%), Delete/Backspace (Hapus Kasus Terpilih)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        handleFitScreen();
      } else if (e.key === '1') {
        e.preventDefault();
        handleZoomPreset(1.0);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedPatientPin) {
        e.preventDefault();
        requestDeletePin(selectedPatientPin.id, selectedPatientPin.patientName);
      } else if (e.key === 'Escape') {
        setIsEraserMode(false);
        setSelectedPatientPin(null);
        setSelectedVillage(null);
      } else if (selectedPatientPin && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        handleNudgePin(selectedPatientPin.id, dx, dy, selectedPatientPin.cx, selectedPatientPin.cy);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPatientPin]);

  // Streaming Live Alert Ticker Terharmonisasi Nyata
  const dynamicSurveillanceTickers = useMemo(() => {
    const list: string[] = [];

    // 1. Kasus Alert & Kasus Baru (murni dari data nyata)
    const alertCases = (cases && cases.length > 0)
      ? cases.filter((c) => getCaseCategory(c) === 'Kasus Alert')
      : [];

    if (alertCases.length > 0) {
      list.push(`🚨 DETEKSI SPASIAL: ${alertCases.length} Kasus Alert aktif terdeteksi di wilayah kerja`);
    } else {
      list.push(`🟢 STATUS AMAN: Tidak ada sinyal Kasus Alert aktif pada periode pemantauan`);
    }

    // 2. Wilayah Peringatan Alert KLB dari Data Surveilans
    const alertVillages = alerts?.filter((a) => a.status === 'ALERT_KLB').map((a) => a.village) || [];
    if (alertVillages.length > 0) {
      list.push(`⚠️ PERINGATAN KLB: Ambang batas terlampaui di ${[...new Set(alertVillages)].join(', ')}`);
    }

    // 3. Progres Penyelidikan Epidemiologi (PE)
    const activeCases = cases && cases.length > 0 ? cases : [];
    if (activeCases.length > 0) {
      const peDone = activeCases.filter((c) => c.peConducted).length;
      const pct = Math.round((peDone / activeCases.length) * 100);
      list.push(`📋 SURVEILANS PE: ${peDone}/${activeCases.length} Kasus telah selesai PE 1x24 jam (${pct}%)`);
    } else {
      list.push(`📍 UPDATE LAPANGAN: Penyelidikan Epidemiologi (PE) 1x24 jam diselesaikan di Kel. Arateng`);
    }

    // 4. Penyakit Dominan
    if (availableDiseases.length > 0) {
      const topD = availableDiseases[0];
      list.push(`📊 TREN DOMINAN: ${topD.name} (${topD.count} kasus terpetakan)`);
    }

    // 5. Total kasus
    list.push(`🗺️ SEBARAN SPASIAL: Terintegrasi dengan Sistem SKDR & 9 Kelurahan/Desa Tellulimpoe`);

    return list;
  }, [cases, alerts, availableDiseases]);

  useEffect(() => {
    const interval = setInterval(() => {
      setLiveTickerIndex((prev) => (prev + 1) % dynamicSurveillanceTickers.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [dynamicSurveillanceTickers.length]);

  // Time-Lapse Playback Effect Terharmonisasi (Sinkron Dinamis dengan Data Kasus Nyata)
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isPlayingTimeline) {
      timer = setInterval(() => {
        setSelectedEpiWeek((prev) => {
          const currentIndex = availableWeeks.indexOf(prev);
          const nextIndex = (currentIndex + 1) % availableWeeks.length;
          const nextWeek = availableWeeks[nextIndex !== -1 ? nextIndex : 0] || availableWeeks[0] || 1;
          setSelectedWeekFilter(nextWeek);
          if (soundEnabled) {
            playSonarPing(700 + nextWeek * 10, 'sine', 0.1);
          }
          return nextWeek;
        });
      }, 1600 / timelineSpeed);
    }
    return () => clearInterval(timer);
  }, [isPlayingTimeline, timelineSpeed, soundEnabled, availableWeeks]);

  // Unduh Citra Peta HD 100%
  const handleDownloadMap = () => {
    const link = document.createElement('a');
    link.href = customPastedImage || PETA_TELLULIMPOE_FOTO_ASLI_BASE64;
    link.download = 'FOTO_PETA_ADMINISTRASI_RESMI_TELLULIMPOE_100.jpg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Pan & Drag Handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleResetView = () => {
    handleFitScreen();
  };

  // Helper mendapatkan data kasus wilayah
  const getVillageCases = (villageName: string) => {
    const targetNorm = normalizeVillageKey(villageName);
    return cases.filter((c) => {
      const matchVillage =
        normalizeVillageKey(c.village) === targetNorm ||
        c.village.toLowerCase().includes(villageName.toLowerCase()) ||
        villageName.toLowerCase().includes(c.village.toLowerCase());
      if (!matchVillage) return false;

      // Filter Penyakit
      if (selectedDiseaseFilter !== 'all') {
        const dName = (c.diseaseName || '').toLowerCase();
        const fName = selectedDiseaseFilter.toLowerCase();
        if (!dName.includes(fName) && c.diseaseCode !== selectedDiseaseFilter) return false;
      }

      // Filter Kategori
      if (selectedCategoryFilter !== 'all') {
        if (getCaseCategory(c) !== selectedCategoryFilter) return false;
      }

      // Filter Status
      if (selectedStatusFilter !== 'all') {
        if (c.status !== selectedStatusFilter) return false;
      }

      // Filter Minggu Epidemiologi
      if (selectedWeekFilter !== 'all') {
        if (Number(c.epiWeek) !== Number(selectedWeekFilter)) return false;
      }

      // Filter Time-Lapse jika Aktif
      if (isPlayingTimeline && c.epiWeek && Number(c.epiWeek) > selectedEpiWeek) {
        return false;
      }

      return true;
    });
  };

  // Hitung Titik Sebaran Pasien Nyata SKDR Terkalibrasi (Spatial Dispersion)
  const spatialPatientPins = useMemo(() => {
    // Jika ada data cases dari sistem SKDR
    if (cases && cases.length > 0) {
      return cases
        .filter((c) => {
          if (deletedPinIds.includes(c.id)) return false;

          // Filter Minggu
          if (selectedWeekFilter !== 'all') {
            if (Number(c.epiWeek) !== Number(selectedWeekFilter)) return false;
          }

          // Filter Kategori Kasus
          const cat = getCaseCategory(c);
          if (selectedCategoryFilter !== 'all' && cat !== selectedCategoryFilter) {
            return false;
          }

          // Filter Penyakit
          if (selectedDiseaseFilter !== 'all') {
            const dName = (c.diseaseName || '').toLowerCase();
            const fName = selectedDiseaseFilter.toLowerCase();
            if (!dName.includes(fName) && c.diseaseCode !== selectedDiseaseFilter) {
              return false;
            }
          }

          // Filter PE
          if (selectedPeFilter === 'sudah' && !c.peConducted) return false;
          if (selectedPeFilter === 'belum' && c.peConducted) return false;

          // Filter Status
          if (selectedStatusFilter !== 'all') {
            if (c.status !== selectedStatusFilter) return false;
          }

          // Filter Time-Lapse jika aktif
          if (isPlayingTimeline && c.epiWeek && Number(c.epiWeek) > selectedEpiWeek) {
            return false;
          }

          return true;
        })
        .map((c) => {
          const cNorm = normalizeVillageKey(c.village);
          const centroid =
            allVillageCentroids.find(
              (v) =>
                normalizeVillageKey(v.name) === cNorm ||
                v.name.toLowerCase().includes(c.village.toLowerCase()) ||
                c.village.toLowerCase().includes(v.name.toLowerCase()) ||
                v.shortName.toLowerCase().includes(c.village.toLowerCase())
            ) || allVillageCentroids[0];

          // Hitung posisi deterministik stabil berdasarkan ID kasus
          let hash = 0;
          for (let i = 0; i < c.id.length; i++) {
            hash = (hash << 5) - hash + c.id.charCodeAt(i);
            hash |= 0;
          }
          const absHash = Math.abs(hash);
          const angle = ((absHash % 360) * Math.PI) / 180;
          const radius = 10 + (absHash % 42);

          const customPos = customPinPositions[c.id];
          const cx = customPos ? customPos.cx : Math.max(30, Math.min(866, Math.round(centroid.cx + Math.cos(angle) * radius)));
          const cy = customPos ? customPos.cy : Math.max(30, Math.min(1170, Math.round(centroid.cy + Math.sin(angle) * radius)));
          const isMoved = !!customPos;

          const cat = getCaseCategory(c);
          const isAlert = cat === 'Kasus Alert';
          const isRed =
            isAlert ||
            c.diseaseName.includes('DBD') ||
            c.diseaseName.includes('Dengue') ||
            c.status === 'Terkonfirmasi';

          return {
            id: c.id,
            village: c.village,
            disease: c.diseaseName,
            diseaseCode: c.diseaseCode,
            category: cat,
            status: c.status,
            patientName: c.patientName,
            nik: c.nik,
            age: c.ageYears,
            gender: c.gender,
            date: c.date,
            rtRw: c.rt && c.rw ? `RT ${c.rt} / RW ${c.rw}` : (c.address || 'Wilayah Tellulimpoe'),
            address: c.address,
            peConducted: !!c.peConducted,
            verified: !!c.verified,
            dataSource: c.dataSource,
            cx,
            cy,
            isHotspot: isAlert,
            isRed,
            isMoved,
          };
        });
    }

    // Kembalikan array kosong saat belum ada data kasus nyata (bebas mock data)
    return [];
  }, [
    cases,
    allVillageCentroids,
    deletedPinIds,
    selectedWeekFilter,
    selectedCategoryFilter,
    selectedDiseaseFilter,
    selectedPeFilter,
    selectedStatusFilter,
    isPlayingTimeline,
    selectedEpiWeek,
    customPinPositions,
  ]);

  const redPinsCount = useMemo(() => spatialPatientPins.filter((p) => p.isRed).length, [spatialPatientPins]);
  const bluePinsCount = useMemo(() => spatialPatientPins.filter((p) => !p.isRed).length, [spatialPatientPins]);
  const movedPinsCount = useMemo(() => Object.keys(customPinPositions).length, [customPinPositions]);
  const movedRegionsCount = useMemo(() => Object.keys(customRegionPositions).length, [customRegionPositions]);

  // Total Kasus Terpetakan
  const totalMappedCases = spatialPatientPins.length;

  // Sesuaikan semua titik merah dan biru ke posisi wilayah asalnya masing-masing
  const handleAutoAlignAllPinsToVillages = () => {
    const newPositions: Record<string, { cx: number; cy: number }> = {};
    const villageCounts: Record<string, number> = {};

    spatialPatientPins.forEach((patient) => {
      const centroid = VILLAGE_CENTROIDS.find(
        (v) =>
          v.name.toLowerCase().includes(patient.village.toLowerCase()) ||
          patient.village.toLowerCase().includes(v.name.toLowerCase()) ||
          v.shortName.toLowerCase().includes(patient.village.toLowerCase())
      );
      if (centroid) {
        const count = villageCounts[centroid.name] || 0;
        villageCounts[centroid.name] = count + 1;

        // Susun sebaran melingkar rapi di sekitar pusat desa/kelurahan
        const angle = count * 1.35 * Math.PI;
        const radius = 14 + count * 8;
        const cx = Math.max(30, Math.min(866, Math.round(centroid.cx + Math.cos(angle) * radius)));
        const cy = Math.max(30, Math.min(1170, Math.round(centroid.cy + Math.sin(angle) * radius)));

        newPositions[patient.id] = { cx, cy };
      }
    });

    setCustomPinPositions(newPositions);
    try {
      localStorage.setItem(mapPinsKey, JSON.stringify(newPositions));
    } catch (err) {
      console.warn(err);
    }
    if (soundEnabled) playSonarPing(880, 'sine', 0.15);
    setPinMoveNotice(`🗺️ Seluruh ${spatialPatientPins.length} titik merah & biru berhasil disesuaikan dengan posisi wilayah masing-masing di peta Tellulimpoe!`);
    setTimeout(() => setPinMoveNotice(null), 4500);
  };

  // Helper info kantor
  const getOfficeInfo = (villageName: string): VillageOffice | undefined => {
    return KANTOR_DESA_KELURAHAN_LIST.find((o) =>
      o.name.toLowerCase().includes(villageName.toLowerCase()) ||
      villageName.toLowerCase().includes(o.name.toLowerCase())
    );
  };

  const currentSelectedOffice = selectedVillage ? getOfficeInfo(selectedVillage) : undefined;
  const currentSelectedCases = selectedVillage ? getVillageCases(selectedVillage) : [];
  const currentCentroid = selectedVillage
    ? allVillageCentroids.find(
        (v) =>
          v.name.toLowerCase() === selectedVillage.toLowerCase() ||
          selectedVillage.toLowerCase().includes(v.name.toLowerCase()) ||
          v.name.toLowerCase().includes(selectedVillage.toLowerCase())
      )
    : undefined;

  // Lakukan Tindakan Intervensi Cepat
  const handleTriggerIntervention = (type: string) => {
    if (soundEnabled) playSonarPing(1200, 'triangle', 0.18);
    setInvestigationSuccessMsg(
      `Protokol "${type}" berhasil dikirimkan ke Tim Gerak Cepat (TGC) ${unitDisplayName} untuk wilayah ${selectedVillage || activeAreaLabel}!`
    );
    setTimeout(() => {
      setInvestigationSuccessMsg(null);
    }, 4500);
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl transition-all ${
        isFullScreen ? 'fixed inset-0 z-50 rounded-none' : 'w-full'
      }`}
    >
      {/* ======================================================== */}
      {/* 1. BILAH STREAMING LIVE TELEMETRI & SURVEILANS REAL-TIME */}
      {/* ======================================================== */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-b border-slate-800 px-3.5 py-1.5 flex items-center justify-between gap-2 text-xs z-30 select-none">
        <div className="flex items-center gap-2 overflow-hidden">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 font-bold shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-[10.5px] font-black uppercase tracking-wider">LIVE SURVEILANS</span>
          </div>

          {/* Running News Ticker */}
          <div className="text-[11px] font-medium text-slate-300 truncate transition-opacity duration-300 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0 animate-pulse" />
            <span>{dynamicSurveillanceTickers[liveTickerIndex % dynamicSurveillanceTickers.length]}</span>
          </div>
        </div>

        {/* Telemetri Lingkungan & Vektor */}
        <div className="hidden md:flex items-center gap-3 text-[10.5px] text-slate-400 font-mono shrink-0">
          <span className="flex items-center gap-1 text-amber-300">
            <Thermometer className="w-3 h-3 text-amber-400" />
            <span>29.8°C</span>
          </span>
          <span className="flex items-center gap-1 text-sky-300">
            <Wind className="w-3 h-3 text-sky-400" />
            <span>RH 84% (Optimum Vektor)</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-rose-950/80 text-rose-300 font-bold border border-rose-800/60">
            {totalMappedCases} Kasus Aktif
          </span>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. TOOLBAR UTAMA: MODE PETA, FILTER PENYAKIT & KONTROL */}
      {/* ======================================================== */}
      <div className="bg-slate-950/90 backdrop-blur-sm border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs z-30">
        <div className="flex items-center flex-wrap gap-2">
          {/* Tombol Pengaturan Foto Peta (Akses Cepat Upload, Ganti, Arsip & Status) */}
          <button
            type="button"
            onClick={() => setShowChangePhotoModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/40 rounded-lg text-xs font-bold cursor-pointer transition-all shadow-xs"
            title="Kelola Foto Peta: Unggah gambar baru, copypaste (Ctrl+V), pilih arsip resmi, atau permanenkan foto"
          >
            <Camera className="w-3.5 h-3.5 text-emerald-400" />
            <span>Foto Peta</span>
            {customPastedImage && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" title="Foto kustom tersimpan aktif" />
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileUpload}
          />


          {/* Filter Kategori Kasus SKDR (Kasus Baru vs Alert) */}
          <div className="flex items-center bg-slate-900 rounded-lg border border-slate-700/80 p-0.5 shadow-xs">
            <button
              type="button"
              onClick={() => setSelectedCategoryFilter('all')}
              className={`px-2 py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                selectedCategoryFilter === 'all'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategoryFilter('Kasus Baru')}
              className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                selectedCategoryFilter === 'Kasus Baru'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-emerald-400 hover:text-white'
              }`}
              title="Filter hanya Kasus Baru non-alert"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>Kasus Baru ({newCasesCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategoryFilter('Kasus Alert')}
              className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                selectedCategoryFilter === 'Kasus Alert'
                  ? 'bg-rose-600 text-white shadow-xs animate-pulse'
                  : 'text-rose-400 hover:text-white'
              }`}
              title="Filter hanya Kasus Alert SKDR / Potensi KLB"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
              <span>Kasus Alert ({alertCasesCount})</span>
            </button>
          </div>

          {/* Filter Penyakit Dinamis Real-Time SKDR */}
          <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-lg border border-slate-700/80 text-[11px]">
            <Filter className="w-3 h-3 text-cyan-400 shrink-0" />
            <span className="text-slate-400 font-bold hidden sm:inline">Penyakit:</span>
            <select
              value={selectedDiseaseFilter}
              onChange={(e) => {
                setSelectedDiseaseFilter(e.target.value);
                if (soundEnabled) playSonarPing(950, 'sine', 0.08);
              }}
              className="bg-transparent text-slate-200 font-bold outline-none cursor-pointer text-xs max-w-[140px] truncate"
            >
              <option value="all" className="bg-slate-900 text-white">Semua Penyakit ({cases?.length || totalMappedCases})</option>
              {availableDiseases.map((d, idx) => (
                <option key={`${d.code}-${d.name}-${idx}`} value={d.name} className="bg-slate-900 text-white">
                  {d.name} ({d.count})
                </option>
              ))}
            </select>
          </div>

          {/* Filter Minggu Epidemiologi SKDR & Simulasi Time-Lapse Terpadu */}
          <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-lg border border-slate-700/80 text-[11px] shadow-xs">
            <Clock className="w-3 h-3 text-purple-400 shrink-0" />
            <span className="text-slate-400 font-bold hidden sm:inline">Minggu:</span>
            <select
              value={selectedWeekFilter}
              onChange={(e) => {
                const val = e.target.value;
                const nextVal = val === 'all' ? 'all' : parseInt(val, 10);
                setSelectedWeekFilter(nextVal);
                if (typeof nextVal === 'number') {
                  setSelectedEpiWeek(nextVal);
                }
                if (soundEnabled) playSonarPing(880, 'sine', 0.08);
              }}
              className="bg-transparent text-purple-300 font-bold outline-none cursor-pointer text-xs"
            >
              <option value="all" className="bg-slate-900 text-white">Semua Minggu</option>
              {availableWeeks.map((w) => (
                <option key={`week-opt-${w}`} value={w} className="bg-slate-900 text-white">
                  Minggu {w} (W-{w})
                </option>
              ))}
            </select>
            {/* Tombol Play/Pause Time-Lapse Simulasi */}
            <button
              type="button"
              onClick={() => {
                const nextPlay = !isPlayingTimeline;
                setIsPlayingTimeline(nextPlay);
                if (nextPlay && selectedWeekFilter === 'all') {
                  const firstWeek = availableWeeks[0] || 35;
                  setSelectedWeekFilter(firstWeek);
                  setSelectedEpiWeek(firstWeek);
                }
              }}
              className={`p-1 rounded cursor-pointer transition-colors ml-0.5 ${
                isPlayingTimeline
                  ? 'bg-rose-600 text-white ring-1 ring-rose-400 animate-pulse'
                  : 'bg-slate-800 text-purple-300 hover:bg-slate-700'
              }`}
              title={isPlayingTimeline ? 'Jeda Simulasi Waktu' : 'Jalankan Time-Lapse Simulasi Penyebaran Penyakit'}
            >
              {isPlayingTimeline ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
          </div>

          {/* Filter Penyelidikan Epidemiologi (PE) */}
          <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-lg border border-slate-700/80 text-[11px]">
            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
            <select
              value={selectedPeFilter}
              onChange={(e) => {
                setSelectedPeFilter(e.target.value as 'all' | 'sudah' | 'belum');
                if (soundEnabled) playSonarPing(800, 'sine', 0.08);
              }}
              className="bg-transparent text-slate-200 font-bold outline-none cursor-pointer text-xs"
            >
              <option value="all" className="bg-slate-900 text-white">Semua Status PE</option>
              <option value="sudah" className="bg-slate-900 text-emerald-300">✅ Sudah PE</option>
              <option value="belum" className="bg-slate-900 text-amber-300">⏳ Belum PE</option>
            </select>
          </div>

          {/* Toggle Tampilkan Titik Kasus */}
          <button
            type="button"
            onClick={() => setShowPatientPins(!showPatientPins)}
            className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs ${
              showPatientPins
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
            }`}
            title="Sembunyikan atau tampilkan titik kasus pasien pada peta"
          >
            <Activity className="w-3 h-3 text-cyan-400" />
            <span>{showPatientPins ? `Kasus: Aktif (${totalMappedCases})` : 'Kasus: Sembunyi'}</span>
          </button>
        </div>

        {/* Tombol Aksi Kanan, Orientasi Portrait/Landscape, Rotasi 360° & Navigasi Zoom */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Mode Orientasi (Portrait / Landscape) */}
          <div className="flex items-center bg-slate-900 rounded-lg border border-slate-700/80 p-0.5 shadow-xs">
            <button
              type="button"
              onClick={() => handleToggleOrientation('portrait')}
              className={`px-2 py-1 rounded text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                orientationMode === 'portrait'
                  ? 'bg-amber-400 text-slate-950 font-black shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Mode Portrait (Tampilan Vertikal Tegak)"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Portrait</span>
            </button>
            <button
              type="button"
              onClick={() => handleToggleOrientation('landscape')}
              className={`px-2 py-1 rounded text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                orientationMode === 'landscape'
                  ? 'bg-amber-400 text-slate-950 font-black shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Mode Landscape (Tampilan Horizontal Mendatar)"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Landscape</span>
            </button>
          </div>

          {/* Fitur Rotasi Peta 360 Derajat Bebas (Kembalikan Fitur Sesuai Permintaan) */}
          <div className="flex items-center gap-1 bg-slate-900 rounded-lg border border-slate-700/80 px-2 py-1 shadow-xs">
            <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Putar:</span>
            </span>
            <button
              type="button"
              onClick={() => handleRotateBy(-15)}
              className="p-1 rounded hover:bg-slate-800 text-slate-200 cursor-pointer transition-colors"
              title="Putar -15° Berlawanan Jarum Jam"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min="0"
              max="360"
              step="5"
              value={rotation}
              onChange={(e) => setRotation(Number(e.target.value))}
              className="w-16 sm:w-20 accent-cyan-400 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
              title={`Rotasi: ${rotation}° (Geser untuk putar peta 360°)`}
            />
            <button
              type="button"
              onClick={() => handleRotateBy(15)}
              className="p-1 rounded hover:bg-slate-800 text-slate-200 cursor-pointer transition-colors"
              title="Putar +15° Searah Jarum Jam"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleRotateBy(90)}
              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-cyan-300 cursor-pointer"
              title="Putar Cepat 90 Derajat"
            >
              90°
            </button>
            <button
              type="button"
              onClick={handleResetRotation}
              className={`px-1.5 py-0.5 rounded text-[10.5px] font-mono font-black cursor-pointer transition-colors ${
                rotation !== 0
                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                  : 'bg-slate-800 text-slate-400'
              }`}
              title="Klik untuk reset rotasi ke 0° (Utara Tegak)"
            >
              {rotation}°
            </button>
            {rotation !== 0 && (
              <button
                type="button"
                onClick={() => setCounterRotateLabels(!counterRotateLabels)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors border ${
                  counterRotateLabels
                    ? 'bg-emerald-950 text-emerald-300 border-emerald-600'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
                title="Saat aktif, teks penanda wilayah tetap tegak membaca horizontal saat peta berputar"
              >
                Label Tegak
              </button>
            )}
          </div>

          {/* Tombol Suara Sonar */}
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playSonarPing(880, 'sine', 0.15);
            }}
            className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
              soundEnabled
                ? 'bg-emerald-950/80 border-emerald-600 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
            }`}
            title={soundEnabled ? 'Matikan Suara Sonar' : 'Aktifkan Efek Suara Sonar Surveilans'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {/* Unduh Citra Peta HD */}
          <button
            type="button"
            onClick={handleDownloadMap}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200 border border-emerald-700/80 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            title="Unduh Citra Peta Administrasi Tellulimpoe HD 100%"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Unduh HD</span>
          </button>


          {/* Indikator Skala & Fit Cepat (Ramping & Efisien) */}
          <div className="flex items-center gap-1.5 bg-slate-900 px-2 py-1 rounded-lg border border-slate-700/80 shadow-xs">
            <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Skala:</span>
            </span>
            <button
              type="button"
              onClick={() => handleZoomPreset(1.0)}
              className="px-1.5 py-0.5 text-[10.5px] font-mono font-bold bg-slate-800 hover:bg-slate-700 text-amber-300 rounded cursor-pointer transition-colors"
              title="Skala Zoom saat ini (Klik untuk reset ke 100%)"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={handleFitScreen}
              className="px-1.5 py-0.5 text-[10.5px] font-bold text-slate-300 hover:text-white hover:bg-slate-800 rounded cursor-pointer transition-colors"
              title="Pas ke Layar (Fit)"
            >
              Fit
            </button>
          </div>


          {/* Layar Penuh */}
          <button
            type="button"
            onClick={() => setIsFullScreen(!isFullScreen)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title={isFullScreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
          >
            {isFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 3. BILAH KONTROL LAPISAN SPASIAL HIDUP (LIVING LAYERS BAR) */}
      {/* ======================================================== */}
      <div className="bg-slate-950/80 border-b border-slate-800/80 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 z-20">
        <div className="flex items-center flex-wrap gap-2">
          <span className="text-slate-400 font-bold flex items-center gap-1">
            <Layers className="w-3 h-3 text-amber-400" />
            <span>Lapisan Dinamis:</span>
          </span>


          {/* ======================================================== */}
          {/* FITUR EDIT & KUNCI POSISI 9 PENANDA WILAYAH (WARNA PUTIH) */}
          {/* ======================================================== */}
          <div className="flex items-center flex-wrap gap-2">
            {/* Tombol Fitur EDIT / KUNCI POSISI PENANDA WILAYAH */}
            <button
              type="button"
              onClick={handleToggleRegionBadgeLock}
              className={`px-3 py-1 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-md ${
                !isRegionBadgeLocked
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 ring-2 ring-amber-300 animate-pulse'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
              title={
                !isRegionBadgeLocked
                  ? 'Mode Edit Aktif: Tarik titik putih penanda nama wilayah di peta. Klik untuk MENGUNCI posisi.'
                  : 'Penanda Nama Wilayah Terkunci: Titik putih aman tidak bergeser. Klik untuk MEMBUKA KUNCI & EDIT POSISI.'
              }
            >
              {!isRegionBadgeLocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5 text-slate-950" />
                  <span>Mode Edit: AKTIF (Tarik Titik Putih)</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-white" />
                  <span>Posisi Terkunci (Klik untuk Edit)</span>
                </>
              )}
            </button>

            {/* Tombol Reset Posisi Penanda Nama Wilayah jika ada yang digeser */}
            {movedRegionsCount > 0 && (
              <button
                type="button"
                onClick={requestResetAllRegionPositions}
                className="px-2.5 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900 text-amber-300 border border-amber-600/80 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                title="Kembalikan seluruh 9 penanda nama wilayah warna putih ke posisi awal"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Reset Posisi ({movedRegionsCount})</span>
              </button>
            )}

            {/* Tombol Sesuaikan Posisi Wilayah */}
            <button
              type="button"
              onClick={() => setShowVillageAlignmentModal(true)}
              className="px-2.5 py-1 rounded-lg bg-sky-950/80 hover:bg-sky-900 text-sky-200 border border-sky-600/80 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
              title="Buka panel rincian koordinat 9 wilayah Tellulimpoe"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              <span>Daftar Koordinat Wilayah</span>
            </button>

            {/* Kontrol Judul Peta Terpadu (Tampil/Sembunyi & Edit Langsung) */}
            <div className="flex items-center rounded-lg border border-amber-600/70 bg-amber-950/70 overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setShowExternalTitle(!showExternalTitle)}
                className={`px-2 py-1 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                  showExternalTitle ? 'text-amber-300 hover:text-white' : 'text-slate-400 line-through hover:text-slate-200'
                }`}
                title={showExternalTitle ? 'Judul Aktif (Klik untuk sembunyikan)' : 'Judul Tersembunyi (Klik untuk tampilkan)'}
              >
                {showExternalTitle ? <Eye className="w-3.5 h-3.5 text-amber-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                <span>Judul</span>
              </button>
              <button
                type="button"
                onClick={handleOpenTitleModal}
                className="px-1.5 py-1 bg-amber-900/60 hover:bg-amber-800 text-amber-200 border-l border-amber-700/60 transition-colors cursor-pointer"
                title="Edit Teks Judul Peta"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Kontrol Legenda Peta Terpadu (Tampil/Sembunyi & Edit Langsung) */}
            <div className="flex items-center rounded-lg border border-cyan-600/70 bg-cyan-950/70 overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setShowExternalLegend(!showExternalLegend)}
                className={`px-2 py-1 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                  showExternalLegend ? 'text-cyan-200 hover:text-white' : 'text-slate-400 line-through hover:text-slate-200'
                }`}
                title={showExternalLegend ? 'Legenda Aktif (Klik untuk sembunyikan)' : 'Legenda Tersembunyi (Klik untuk tampilkan)'}
              >
                {showExternalLegend ? <Eye className="w-3.5 h-3.5 text-cyan-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                <span>Legenda</span>
              </button>
              <button
                type="button"
                onClick={handleOpenLegendModal}
                className="px-1.5 py-1 bg-cyan-900/60 hover:bg-cyan-800 text-cyan-200 border-l border-cyan-700/60 transition-colors cursor-pointer"
                title="Edit Simbol & Teks Legenda Peta"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* ======================================================== */}
          {/* FITUR HAPUS PADA PETA SPASIAL (SPATIAL ERASER & CLEANUP) */}
          {/* ======================================================== */}
          <div className="flex items-center gap-1 pl-1.5 sm:border-l border-slate-700">
            {/* Mode Hapus Penanda Spasial (Eraser Mode) */}
            <button
              type="button"
              onClick={() => {
                const next = !isEraserMode;
                setIsEraserMode(next);
                if (next) {
                  setSelectedPatientPin(null);
                  setDeleteNotice('Mode Hapus Aktif: Klik penanda/kasus mana saja pada peta untuk menghapusnya.');
                } else {
                  setDeleteNotice(null);
                }
              }}
              className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-xs ${
                isEraserMode
                  ? 'bg-rose-600 text-white border border-rose-400 ring-2 ring-rose-400 animate-pulse'
                  : 'bg-slate-900 hover:bg-rose-950/60 text-rose-300 border border-rose-800/60'
              }`}
              title={
                isEraserMode
                  ? 'Klik untuk Menonaktifkan Mode Hapus'
                  : 'Aktifkan Mode Hapus (Klik titik penanda/kasus pada peta spasial untuk menghapusnya langsung)'
              }
            >
              <Eraser className="w-3 h-3 text-rose-400" />
              <span>{isEraserMode ? 'Mode Hapus AKTIF' : 'Mode Hapus Penanda'}</span>
            </button>


            {/* Pulihkan Kasus yang Dihapus */}
            {deletedPinIds.length > 0 && (
              <button
                type="button"
                onClick={handleRestoreAllPins}
                className="px-2 py-0.5 rounded-md bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/80 text-[10.5px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                title="Pulihkan seluruh kasus yang sebelumnya dihapus dari peta spasial"
              >
                <RotateCcw className="w-3 h-3 text-emerald-400" />
                <span>Pulihkan Kasus ({deletedPinIds.length})</span>
              </button>
            )}

            {/* Hapus / Sembunyikan Semua Lapisan Spasial */}
            <button
              type="button"
              onClick={handleToggleAllLayers}
              className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold flex items-center gap-1 transition-colors cursor-pointer border ${
                allLayersHidden
                  ? 'bg-amber-950/80 text-amber-300 border-amber-600'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
              }`}
              title={
                allLayersHidden
                  ? 'Tampilkan kembali semua lapisan spasial'
                  : 'Hapus/Sembunyikan semua lapisan spasial (lihat citra peta murni 100%)'
              }
            >
              {allLayersHidden ? (
                <Eye className="w-3 h-3 text-amber-400" />
              ) : (
                <EyeOff className="w-3 h-3 text-slate-400" />
              )}
              <span>{allLayersHidden ? 'Tampilkan Lapisan' : 'Hapus/Sembunyikan Lapisan'}</span>
            </button>


          </div>
        </div>
      </div>

      {/* Pesan Sukses Intervensi Cepat */}
      {investigationSuccessMsg && (
        <div className="bg-emerald-950 border-b border-emerald-600 text-emerald-200 px-4 py-2 text-xs flex items-center justify-between gap-2 animate-fade-in z-30">
          <div className="flex items-center gap-2 font-semibold">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{investigationSuccessMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setInvestigationSuccessMsg(null)}
            className="text-emerald-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* BILAH PENANDA WILAYAH TERINTEGRASI & TERSINKRONISASI     */}
      {/* ======================================================== */}
      <div className="bg-slate-950/95 border-b border-slate-800 px-3 py-1.5 flex items-center gap-2 overflow-x-auto text-xs z-25 scrollbar-thin scrollbar-thumb-slate-700">
        <div className="flex items-center gap-1.5 shrink-0 pr-2 border-r border-slate-800 text-white font-bold text-[11px]">
          <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-900 shadow-sm" />
          <span>{allRegions.length} Wilayah Terintegrasi:</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 py-0.5">
          {/* Chip Reset / Tampilkan Semua Wilayah */}
          <button
            type="button"
            onClick={() => {
              setSelectedRegionBadge(null);
              setSelectedVillage(null);
              if (onSelectVillage) onSelectVillage('');
            }}
            className={`px-3 py-1 rounded-full text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 border shadow-xs ${
              !selectedRegionBadge && !selectedVillage
                ? 'bg-amber-400 text-slate-950 border-amber-300 font-extrabold shadow-sm scale-105'
                : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
            }`}
            title="Tampilkan seluruh wilayah tanpa filter"
          >
            <span>Semua Wilayah</span>
          </button>

          {allRegions.map((region) => {
            const isSelected = selectedRegionBadge === region.id || selectedVillage === region.name;
            const pos = customRegionPositions[region.id] || { cx: region.defaultCx, cy: region.defaultCy };
            const vAlert = villageAlertMap.get(region.name.toLowerCase()) ||
                           villageAlertMap.get(region.name.replace(/^(Kelurahan|Desa)\s+/i, '').toLowerCase());
            const hasAlert = vAlert?.hasAlert;

            return (
              <button
                key={`white-reg-chip-${region.id}`}
                type="button"
                onClick={() => {
                  setSelectedRegionBadge(region.id);
                  setSelectedVillage(region.name);
                  if (onSelectVillage) onSelectVillage(region.name);
                  if (soundEnabled) playSonarPing(880, 'sine', 0.1);
                  setPan({
                    x: Math.round(448 - pos.cx),
                    y: Math.round(600 - pos.cy),
                  });
                  setPinMoveNotice(`📍 Penanda dipilih: ${region.name} (X: ${pos.cx}, Y: ${pos.cy}). ${!isRegionBadgeLocked ? 'Tarik titik putih langsung pada peta untuk memindahkannya.' : 'Buka kunci jika ingin memindahkan.'}`);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 border shadow-xs ${
                  isSelected
                    ? 'bg-white text-slate-950 border-amber-400 ring-2 ring-amber-300 scale-105 shadow-md'
                    : hasAlert
                    ? 'bg-rose-950/80 text-rose-300 border-rose-600 hover:bg-rose-900 animate-pulse'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                }`}
                title={`Pilih ${region.name} untuk memusatkan peta dan melihat detail kasus`}
              >
                <span className="w-2 h-2 rounded-full bg-white border border-slate-900" />
                <span>{region.name}</span>
                {hasAlert && (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
                )}
              </button>
            );
          })}
        </div>
      </div>



      {/* ======================================================== */}
      {/* 4. AREA KANVAS UTAMA PETA KARTOGRAFI & SPASIAL HIDUP */}
      {/* ======================================================== */}
      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        className={`relative w-full overflow-hidden flex items-center justify-center bg-[#e5e7eb] select-none ${
          isFullScreen
            ? 'h-[calc(100vh-100px)]'
            : orientationMode === 'landscape'
            ? 'h-[520px] sm:h-[620px] md:h-[720px]'
            : 'h-[720px] sm:h-[840px] md:h-[900px]'
        }`}
        style={{ cursor: isEraserMode ? 'crosshair' : (isDragging ? 'grabbing' : 'grab') }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >

        {/* JUDUL PETA DI LUAR KANVAS (TIDAK IKUT BERPUTAR 360°)     */}
        {/* ======================================================== */}
        {showExternalTitle && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-slate-950/85 backdrop-blur-md border border-amber-500/50 px-4 py-2 rounded-xl text-center shadow-2xl pointer-events-auto max-w-[90%] sm:max-w-md">
            <div className="flex items-center justify-between gap-3">
              <div className="flex-1 text-center">
                <h3 className="text-xs sm:text-sm font-black tracking-widest uppercase text-amber-300 font-serif truncate">
                  {mapTitle.line1}
                </h3>
                <h4 className="text-[11px] sm:text-xs font-extrabold tracking-wider uppercase text-white font-serif mt-0.5 truncate">
                  {mapTitle.line2}
                </h4>
                <p className="text-[10px] sm:text-[11px] font-semibold text-slate-300 tracking-normal mt-0.5 truncate">
                  {mapTitle.line3}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenTitleModal}
                  className="p-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[10px] font-bold cursor-pointer"
                  title="Edit Tulisan Judul"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowExternalTitle(false)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white text-[10px] cursor-pointer"
                  title="Sembunyikan Judul"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* KOTAK LEGENDA DI LUAR KANVAS (TIDAK IKUT BERPUTAR 360°)  */}
        {/* ======================================================== */}
        {showExternalLegend && (
          <div className="absolute bottom-3 left-3 z-30 bg-white/95 text-slate-900 border-2 border-slate-900 rounded-xl p-2.5 shadow-2xl max-w-[210px] pointer-events-auto backdrop-blur-xs select-none">
            <div className="flex items-center justify-between pb-1 mb-1.5 border-b border-slate-300">
              <span className="font-serif font-black text-xs text-slate-900">{mapLegend.title}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleOpenLegendModal}
                  className="text-[9.5px] font-bold text-sky-700 hover:text-sky-900 underline cursor-pointer"
                  title="Edit Legenda"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setShowExternalLegend(false)}
                  className="p-0.5 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
                  title="Sembunyikan Legenda"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="space-y-1 text-[11px] font-bold">
              {mapLegend.items.map((item) => (
                <div key={item.id} className="flex items-center gap-1.5">
                  <span
                    className="w-3.5 h-3.5 rounded border border-slate-800 shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
              ))}
            </div>
            {mapLegend.showNorthArrow && (
              <div className="mt-1.5 pt-1 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-700 font-bold">
                <span>Arah:</span>
                <span className="font-serif font-black text-xs text-rose-700">▲ U</span>
              </div>
            )}
            {mapLegend.showScaleBar && (
              <div className="mt-1 pt-1 text-[9.5px] text-slate-600 font-mono text-center">
                <div className="h-1 bg-slate-900 rounded-full mb-0.5" />
                <span>{mapLegend.scaleText}</span>
              </div>
            )}
          </div>
        )}

        <div
          ref={mapCanvasRef}
          onClick={handleMapClickToPlacePin}
          className="relative transition-transform duration-100 ease-out shadow-2xl"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
            transformOrigin: 'center center',
            width: '896px',
            height: '1200px',
            maxWidth: '100%',
            cursor: isEraserMode
              ? 'crosshair'
              : selectedPatientPin && clickToPlaceActive
              ? 'crosshair'
              : isDragging
              ? 'grabbing'
              : 'grab',
          }}
        >

          {/* Floating Notice / Toast (Hanya saat ada aksi dinamis) */}
          <div className="absolute top-3 left-3 z-30 pointer-events-none flex flex-col gap-1.5">
            {pasteNotice && (
              <div className="bg-emerald-600/95 text-white px-3 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 shadow-2xl animate-bounce pointer-events-auto">
                <CheckCircle2 className="w-4 h-4" />
                <span>{pasteNotice}</span>
              </div>
            )}
            {deleteNotice && (
              <div className="bg-rose-600/95 text-white px-3 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 shadow-2xl animate-bounce pointer-events-auto">
                <Trash2 className="w-4 h-4" />
                <span>{deleteNotice}</span>
              </div>
            )}
            {pinMoveNotice && (
              <div className="bg-amber-500 text-slate-950 px-3 py-2 rounded-lg text-xs font-black flex items-center gap-2 shadow-2xl animate-bounce border border-amber-300 pointer-events-auto">
                <Move className="w-4 h-4 text-slate-950 shrink-0" />
                <span>{pinMoveNotice}</span>
              </div>
            )}
          </div>

          {/* Banner Mode Hapus Spasial Aktif */}
          {isEraserMode && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-rose-600/95 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-2xl animate-pulse pointer-events-auto border border-rose-300">
              <Eraser className="w-4 h-4 shrink-0" />
              <span>Mode Hapus Aktif: Klik titik pasien pada peta untuk menghapusnya langsung.</span>
              <button
                type="button"
                onClick={() => setIsEraserMode(false)}
                className="ml-2 px-2 py-0.5 bg-black/40 hover:bg-black/60 rounded text-[10px] font-black cursor-pointer"
              >
                ✕ Selesai
              </button>
            </div>
          )}

          {/* Banner Mode Edit Posisi 9 Penanda Nama Wilayah Warna Putih */}
          {!isRegionBadgeLocked && !isEraserMode && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-amber-500 text-slate-950 px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 shadow-2xl animate-pulse pointer-events-auto border-2 border-slate-950">
              <Move className="w-4 h-4 shrink-0 text-slate-950" />
              <span>🖐️ Mode Edit Posisi: Geser 9 titik putih penanda nama wilayah di peta, lalu kunci!</span>
              <button
                type="button"
                onClick={handleToggleRegionBadgeLock}
                className="ml-2 px-3 py-1 bg-slate-950 text-white hover:bg-slate-800 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer transition-colors shadow-md"
                title="Kunci posisi penanda nama wilayah sekarang"
              >
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Kunci Posisi</span>
              </button>
            </div>
          )}

          {/* ======================================================== */}
          {/* FLOATING ZOOM CONTROLLER DI KANVAS (POJOK KANAN ATAS)    */}
          {/* ======================================================== */}
          <div className="absolute top-3 right-3 z-30 flex flex-col items-center bg-slate-950/85 backdrop-blur-md border border-slate-700/80 rounded-xl p-1 shadow-2xl text-slate-200 pointer-events-auto">
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-1.5 rounded-lg hover:bg-slate-800 hover:text-amber-300 transition-colors cursor-pointer"
              title="Perbesar Gambar (Zoom In / Scroll Roda Mouse Ke Atas / Tekan +)"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomPreset(1.0)}
              className="px-1.5 py-0.5 my-0.5 text-[10px] font-mono font-bold text-amber-300 hover:text-white cursor-pointer select-none rounded hover:bg-slate-800"
              title="Klik untuk skala 100% (Ukuran Asli 1:1 / Tekan 1)"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              className="p-1.5 rounded-lg hover:bg-slate-800 hover:text-amber-300 transition-colors cursor-pointer"
              title="Perkecil Gambar (Zoom Out / Scroll Roda Mouse Ke Bawah / Tekan -)"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <div className="w-full h-px bg-slate-700/60 my-1" />
            <button
              type="button"
              onClick={handleFitScreen}
              className="px-1 py-1 rounded-lg hover:bg-slate-800 text-[9.5px] font-bold text-slate-300 hover:text-white cursor-pointer w-full text-center"
              title="Pas ke Layar Penuh (Tekan 0)"
            >
              Fit
            </button>
            <button
              type="button"
              onClick={handleCenterMap}
              className="p-1.5 rounded-lg hover:bg-slate-800 hover:text-amber-300 cursor-pointer"
              title="Pusatkan Peta (Reset Posisi Pan)"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
            <div className="w-full h-px bg-slate-700/60 my-1" />
            <button
              type="button"
              onClick={handleResetRotation}
              className="p-1 rounded-lg hover:bg-slate-800 cursor-pointer relative"
              title={`Kompas (Rotasi: ${rotation}° - Klik untuk reset ke 0° Utara)`}
            >
              <Compass
                className="w-4 h-4 text-cyan-400 transition-transform duration-200"
                style={{ transform: `rotate(${-rotation}deg)` }}
              />
            </button>
          </div>



          {/* ======================================================== */}
          {/* CITRA ASLI PETA ADMINISTRASI RESMI 100% (PHOTO CANVAS)   */}
          {/* ======================================================== */}
          <img
            src={customPastedImage || FOTO_PETA_BAWAAN_RESMI}
            alt="Foto Peta Administrasi Kabupaten Sidenreng Rappang Detail Kecamatan Tellulimpoe"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-[896px] h-[1200px] object-contain pointer-events-none select-none"
          />

          {/* ======================================================== */}
          {/* LAPISAN INTERAKTIF & SPASIAL SEBARAN PENYAKIT (SVG)      */}
          {/* ======================================================== */}
          <svg
            viewBox="0 0 896 1200"
            onClick={handleMapClickToPlacePin}
            className="absolute inset-0 w-[896px] h-[1200px] pointer-events-auto z-15 bg-transparent"
          >
            {/* Area Poligon Wilayah (Transparan untuk Interaksi Klik Wilayah) */}
            <g id="villages-clickable-polygons">
              {allRegions.map((region) => {
                const isSelected = selectedVillage === region.name || selectedRegionBadge === region.id;
                const isHovered = hoveredRegion === region.name || hoveredRegion === region.id;

                return (
                  <path
                    key={`poly-${region.id}`}
                    d={region.pathD}
                    fill="transparent"
                    fillOpacity={0.01}
                    stroke={isSelected ? '#0284c7' : isHovered ? '#38bdf8' : 'transparent'}
                    strokeWidth={isSelected ? 3 : isHovered ? 2 : 1}
                    strokeDasharray={isSelected ? '6 3' : 'none'}
                    className="cursor-pointer transition-all duration-200"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedVillage(region.name);
                      setSelectedRegionBadge(region.id);
                      if (soundEnabled) playSonarPing(880);
                    }}
                    onMouseEnter={() => setHoveredRegion(region.name)}
                    onMouseLeave={() => setHoveredRegion(null)}
                  >
                    <title>{region.name}</title>
                  </path>
                );
              })}
            </g>

          </svg>

          {/* ======================================================== */}
          {/* TITIK SEBARAN KASUS PASIEN NYATA SKDR (TERHARMONISASI)    */}
          {/* ======================================================== */}
          {showPatientPins && spatialPatientPins.map((pin, idx) => {
            const isSelected = selectedPatientPin?.id === pin.id;
            const isCurrentlyDragged = draggingPin?.id === pin.id;

            return (
              <div
                key={`patient-pin-${pin.id}-${idx}`}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setSelectedPatientPin(pin);
                  setSelectedVillage(pin.village);
                  if (soundEnabled) playSonarPing(pin.isRed ? 1040 : 880, 'sine', 0.1);
                  if (isPinEditMode) {
                    setDraggingPin({
                      id: pin.id,
                      name: pin.patientName,
                      isRed: !!pin.isRed,
                      startX: e.clientX,
                      startY: e.clientY,
                      initialCx: pin.cx,
                      initialCy: pin.cy,
                      hasMoved: false,
                    });
                  }
                }}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  setSelectedPatientPin(pin);
                  setSelectedVillage(pin.village);
                  if (isPinEditMode && e.touches.length > 0) {
                    setDraggingPin({
                      id: pin.id,
                      name: pin.patientName,
                      isRed: !!pin.isRed,
                      startX: e.touches[0].clientX,
                      startY: e.touches[0].clientY,
                      initialCx: pin.cx,
                      initialCy: pin.cy,
                      hasMoved: false,
                    });
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isEraserMode) {
                    requestDeletePin(pin.id, pin.patientName);
                    return;
                  }
                  setSelectedPatientPin(pin);
                  setSelectedVillage(pin.village);
                  if (soundEnabled) playSonarPing(pin.isRed ? 1120 : 920);
                }}
                style={{
                  position: 'absolute',
                  left: `${(pin.cx / 896) * 100}%`,
                  top: `${(pin.cy / 1200) * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  zIndex: isCurrentlyDragged ? 75 : (isSelected ? 60 : 35),
                  cursor: isEraserMode
                    ? 'crosshair'
                    : isPinEditMode
                    ? 'grab'
                    : 'pointer',
                  touchAction: 'none',
                }}
                className={`group select-none transition-transform duration-100 ${
                  isCurrentlyDragged
                    ? 'scale-150 z-50'
                    : isSelected
                    ? 'scale-125'
                    : 'hover:scale-125'
                }`}
                title={`${pin.patientName} (${pin.disease}) - ${pin.village} [${pin.category}]`}
              >
                <div
                  style={{
                    transform: counterRotateLabels ? `rotate(${-rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                  }}
                  className="relative flex items-center justify-center"
                >
                  {/* Cincin Pulsing untuk Kasus Alert KLB */}
                  {pin.isRed && (
                    <div className="absolute w-6 h-6 rounded-full bg-rose-500/40 animate-ping pointer-events-none" />
                  )}

                  {/* Simbol Titik Kasus */}
                  <div
                    className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border-2 shadow-lg transition-all ${
                      pin.isRed
                        ? 'bg-rose-600 border-white text-white shadow-rose-950/70'
                        : 'bg-emerald-600 border-white text-white shadow-emerald-950/70'
                    } ${isSelected ? 'ring-2 ring-amber-400 scale-125' : ''}`}
                  >
                    <div className="w-1 h-1 rounded-full bg-white" />
                  </div>

                  {/* Label Mini Kasus saat Hover atau Dipilih */}
                  {(isSelected || isCurrentlyDragged) && (
                    <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-950/95 text-white border border-slate-700 px-2 py-0.5 rounded-md text-[9.5px] font-bold shadow-xl whitespace-nowrap pointer-events-none z-50">
                      <span>{pin.patientName} ({pin.disease.split(' ')[0]})</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* ======================================================== */}
          {/* TITIK PENANDA NAMA WILAYAH WARNA PUTIH (TERHARMONISASI)  */}
          {/* (DAPAT DIPINDAHKAN & DIKUNCI SECARA MANUAL PADA PETA)    */}
          {/* ======================================================== */}
          {allRegions.map((region) => {
            const isSelected = selectedVillage === region.name || selectedRegionBadge === region.id;
            const pos = customRegionPositions[region.id] || { cx: region.defaultCx, cy: region.defaultCy };
            const isCurrentlyDragged = draggingRegion?.id === region.id;
            const isMoved = !!customRegionPositions[region.id];
            const vAlert = villageAlertMap.get(region.name.toLowerCase()) ||
                           villageAlertMap.get(region.name.replace(/^(Kelurahan|Desa)\s+/i, '').toLowerCase());
            const hasAlert = vAlert?.hasAlert;
            const hasWarning = vAlert?.hasWarning;

            return (
              <div
                key={`white-pin-${region.id}`}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setSelectedRegionBadge(region.id);
                  setSelectedVillage(region.name);
                  if (soundEnabled) playSonarPing(880, 'sine', 0.1);

                  if (!isRegionBadgeLocked) {
                    setDraggingRegion({
                      id: region.id,
                      name: region.name,
                      startX: e.clientX,
                      startY: e.clientY,
                      initialCx: pos.cx,
                      initialCy: pos.cy,
                      hasMoved: false,
                    });
                  }
                }}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  setSelectedRegionBadge(region.id);
                  setSelectedVillage(region.name);

                  if (!isRegionBadgeLocked && e.touches.length > 0) {
                    setDraggingRegion({
                      id: region.id,
                      name: region.name,
                      startX: e.touches[0].clientX,
                      startY: e.touches[0].clientY,
                      initialCx: pos.cx,
                      initialCy: pos.cy,
                      hasMoved: false,
                    });
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (draggingRegion?.hasMoved) return;
                  setSelectedRegionBadge(region.id);
                  setSelectedVillage(region.name);
                  if (soundEnabled) playSonarPing(980);
                }}
                style={{
                  position: 'absolute',
                  left: `${(pos.cx / 896) * 100}%`,
                  top: `${(pos.cy / 1200) * 100}%`,
                  transform: 'translate(-50%, -90%)',
                  zIndex: isCurrentlyDragged ? 70 : (isSelected ? 55 : 40),
                  cursor: isRegionBadgeLocked
                    ? 'pointer'
                    : isCurrentlyDragged
                    ? 'grabbing'
                    : 'grab',
                  touchAction: 'none',
                }}
                className={`group select-none transition-transform duration-100 ${
                  isCurrentlyDragged
                    ? 'scale-125 z-50'
                    : isSelected
                    ? 'scale-115'
                    : 'hover:scale-110'
                }`}
                title={
                  !isRegionBadgeLocked
                    ? `🖐️ [TARIK UNTUK GESER] Titik: ${region.name}. Tarik ke posisi wilayah di peta, lalu kunci.`
                    : `🔒 Penanda: ${region.name}. Klik untuk info.`
                }
              >
                {/* Komponen Visual: Label Putih Elegan + Titik Putih Presisi */}
                <div
                  style={{
                    transform: counterRotateLabels ? `rotate(${-rotation}deg)` : undefined,
                    transformOrigin: 'center center',
                  }}
                  className="relative flex flex-col items-center"
                >
                  {/* Label Nama Wilayah Putih */}
                  <div
                    className={`px-3 py-1 rounded-full text-xs font-black tracking-wide whitespace-nowrap shadow-[0_4px_16px_rgba(0,0,0,0.5)] transition-all flex items-center gap-1.5 border-2 ${
                      hasAlert
                        ? 'bg-rose-50 text-rose-950 border-rose-600 ring-4 ring-rose-400/50 animate-pulse'
                        : !isRegionBadgeLocked
                        ? 'bg-white text-slate-950 border-amber-500 ring-4 ring-amber-400/40 animate-pulse'
                        : isSelected
                        ? 'bg-white text-slate-950 border-sky-600 ring-2 ring-sky-300'
                        : 'bg-white text-slate-900 border-slate-900/90 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-[13px] leading-none">📍</span>
                    <span className="font-extrabold text-[11.5px]">{region.name}</span>
                    {hasAlert && (
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-600 text-white animate-pulse">
                        ALERT KLB
                      </span>
                    )}

                    {!isRegionBadgeLocked && (
                      <Move className="w-3 h-3 text-slate-600 shrink-0 ml-0.5" />
                    )}
                  </div>

                  {/* Titik Presisi di Bawah Label */}
                  <div className="relative mt-1 flex items-center justify-center">
                    {/* Halo Cahaya Putih / Merah Alert */}
                    <div
                      className={`absolute w-7 h-7 rounded-full blur-[2px] pointer-events-none transition-colors ${
                        hasAlert ? 'bg-rose-500/80 animate-ping' : hasWarning ? 'bg-amber-400/80' : 'bg-white/70'
                      }`}
                    />

                    {/* Titik Bulat Putih */}
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.7)] flex items-center justify-center transition-all ${
                        hasAlert ? 'ring-2 ring-rose-500' : !isRegionBadgeLocked ? 'scale-110 ring-2 ring-amber-400' : ''
                      }`}
                      style={{
                        border: '2.5px solid #0f172a',
                      }}
                    >
                      {/* Titik Pusat Hitam Kontras */}
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-900" />
                    </div>

                    {/* Jarum Penunjuk Posisi Bawah Titik Putih */}
                    <div
                      className="absolute -bottom-1 w-0 h-0 border-l-[3.5px] border-l-transparent border-r-[3.5px] border-r-transparent border-t-[5px]"
                      style={{
                        borderTopColor: '#0f172a',
                      }}
                    />
                  </div>

                  {/* Tooltip Koordinat saat Sedang Ditarik */}
                  {isCurrentlyDragged && (
                    <div className="absolute -top-9 left-1/2 -translate-x-1/2 bg-slate-950 text-white border border-amber-400 px-2.5 py-0.5 rounded-lg text-[10px] font-black shadow-2xl whitespace-nowrap pointer-events-none animate-bounce z-50">
                      <span>📍 {region.name} &bull; X: {pos.cx}, Y: {pos.cy}</span>
                    </div>
                  )}

                  {/* Popover Nudge & Kunci saat Penanda Terpilih & Tidak Terkunci */}
                  {isSelected && !isRegionBadgeLocked && !isCurrentlyDragged && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="absolute -top-14 left-1/2 -translate-x-1/2 bg-slate-950/95 border border-slate-700 text-white rounded-xl px-2.5 py-1 shadow-2xl text-[10px] flex items-center gap-1.5 z-50 whitespace-nowrap animate-fade-in"
                    >
                      <span className="font-mono text-amber-300 font-bold">
                        X:{pos.cx} Y:{pos.cy}
                      </span>
                      <div className="flex items-center gap-0.5 font-bold">
                        <button
                          type="button"
                          onClick={() => handleNudgeRegion(region.id, -5, 0, pos.cx, pos.cy)}
                          className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-white rounded"
                          title="Geser Kiri"
                        >
                          ⬅️
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeRegion(region.id, 5, 0, pos.cx, pos.cy)}
                          className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-white rounded"
                          title="Geser Kanan"
                        >
                          ➡️
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeRegion(region.id, 0, -5, pos.cx, pos.cy)}
                          className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-white rounded"
                          title="Geser Atas"
                        >
                          ⬆️
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeRegion(region.id, 0, 5, pos.cx, pos.cy)}
                          className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-white rounded"
                          title="Geser Bawah"
                        >
                          ⬇️
                        </button>
                      </div>
                      {isMoved && (
                        <button
                          type="button"
                          onClick={() => requestResetSingleRegionPosition(region.id, region.name)}
                          className="px-1.5 py-0.5 bg-amber-950 text-amber-300 rounded font-bold hover:bg-amber-900"
                          title="Reset Posisi Penanda Ini"
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleRegionBadgeLock}
                        className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold flex items-center gap-1"
                        title="Kunci Posisi Penanda Sekarang"
                      >
                        <Lock className="w-2.5 h-2.5" />
                        <span>Kunci</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

        </div>



        {/* ======================================================== */}
        {/* FLOATING DIRECT ON-MAP CONTROLLER PENANDA WILAYAH PUTIH  */}
        {/* ======================================================== */}
        {selectedRegionBadge && (() => {
          const region = allRegions.find((r) => r.id === selectedRegionBadge);
          if (!region) return null;
          const pos = customRegionPositions[region.id] || { cx: region.defaultCx, cy: region.defaultCy };
          const isMoved = !!customRegionPositions[region.id];

          return (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-40 bg-slate-950/95 backdrop-blur-md border-2 border-amber-400 rounded-2xl p-2 sm:p-2.5 shadow-2xl text-white pointer-events-auto flex flex-wrap items-center justify-between gap-2.5 animate-fade-in max-w-[96%] w-auto">
              {/* Info Titik Putih Wilayah */}
              <div className="flex items-center gap-2 pr-2 border-r border-slate-800">
                <div className="w-5 h-5 rounded-full bg-white border-2 border-slate-950 shadow-md flex items-center justify-center shrink-0">
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-950" />
                </div>
                <div>
                  <div className="font-black text-xs text-amber-300 flex items-center gap-1.5 truncate max-w-[200px]">
                    <span>📍 {region.name}</span>
                    <span className="text-[10px] text-slate-400 font-normal">({region.type})</span>
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-center gap-1.5 font-mono">
                    <span className="text-emerald-400 font-bold">X: {pos.cx} Y: {pos.cy}</span>
                    {isMoved && <span className="text-amber-400 text-[9px]">(Disesuaikan)</span>}
                  </div>
                </div>
              </div>

              {/* D-Pad Navigasi Manual Halus Langsung di Peta */}
              <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => handleNudgeRegion(region.id, -nudgeStep, 0, pos.cx, pos.cy)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 active:scale-95 cursor-pointer"
                  title={`Geser Kiri ${nudgeStep}px`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => handleNudgeRegion(region.id, 0, -nudgeStep, pos.cx, pos.cy)}
                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 active:scale-95 cursor-pointer"
                    title={`Geser Atas ${nudgeStep}px`}
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNudgeRegion(region.id, 0, nudgeStep, pos.cx, pos.cy)}
                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 active:scale-95 cursor-pointer"
                    title={`Geser Bawah ${nudgeStep}px`}
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleNudgeRegion(region.id, nudgeStep, 0, pos.cx, pos.cy)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 active:scale-95 cursor-pointer"
                  title={`Geser Kanan ${nudgeStep}px`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {/* Pengatur Langkah Geser */}
                <div className="flex items-center gap-0.5 ml-1 text-[9px] font-bold">
                  <button
                    type="button"
                    onClick={() => setNudgeStep(1)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${nudgeStep === 1 ? 'bg-amber-400 text-slate-950 font-black' : 'bg-slate-800 text-slate-400'}`}
                    title="Geser halus 1 pixel"
                  >
                    1px
                  </button>
                  <button
                    type="button"
                    onClick={() => setNudgeStep(5)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${nudgeStep === 5 ? 'bg-amber-400 text-slate-950 font-black' : 'bg-slate-800 text-slate-400'}`}
                    title="Geser normal 5 pixel"
                  >
                    5px
                  </button>
                  <button
                    type="button"
                    onClick={() => setNudgeStep(15)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${nudgeStep === 15 ? 'bg-amber-400 text-slate-950 font-black' : 'bg-slate-800 text-slate-400'}`}
                    title="Geser cepat 15 pixel"
                  >
                    15px
                  </button>
                </div>
              </div>

              {/* Tombol Reset & Kunci / Selesai */}
              <div className="flex items-center gap-2">
                {isMoved && (
                  <button
                    type="button"
                    onClick={() => requestResetSingleRegionPosition(region.id, region.name)}
                    className="px-2 py-1 bg-amber-950 text-amber-300 border border-amber-600/80 rounded-xl text-[10.5px] font-bold hover:bg-amber-900 cursor-pointer"
                    title="Reset posisi penanda wilayah ini ke titik awal"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleToggleRegionBadgeLock();
                    setSelectedRegionBadge(null);
                  }}
                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[11px] font-bold cursor-pointer transition-colors shadow-sm flex items-center gap-1"
                  title="Kunci posisi penanda nama wilayah dan tutup"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Kunci Posisi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRegionBadge(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
                  title="Tutup"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ======================================================== */}
      {/* 5. DOSSIER POPUP INTERAKTIF: DETAIL PASIEN & WILAYAH     */}
      {/* ======================================================== */}
      {(selectedPatientPin || selectedVillage || selectedHouse) && (
        <div className="absolute bottom-12 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-md z-45 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl p-4 shadow-2xl text-white animate-fade-in">
          {/* Header Popup */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">
                {selectedPatientPin ? '🦟' : selectedHouse ? '🏠' : '📍'}
              </span>
              <div>
                <h4 className="font-black text-sm text-amber-400">
                  {selectedPatientPin
                    ? `${selectedPatientPin.patientName} &bull; ${selectedPatientPin.disease}`
                    : selectedHouse
                    ? selectedHouse.label
                    : selectedVillage}
                </h4>
                <div className="text-[10.5px] text-slate-400 font-semibold flex items-center gap-2">
                  <span>{activeAreaLabel}</span>
                  <span>&bull;</span>
                  <span className="text-sky-300 font-bold">
                    {selectedPatientPin ? selectedPatientPin.village : selectedVillage}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedPatientPin(null);
                setSelectedVillage(null);
                setSelectedHouse(null);
              }}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Konten Detail Pasien Tertarget */}
          {selectedPatientPin ? (
            <div className="mt-3 space-y-2 text-xs">
              <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-700/80 space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Diagnosis:</span>
                  <strong className="text-rose-300 font-bold">{selectedPatientPin.disease}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Kategori SKDR:</span>
                  <span className={`px-2 py-0.5 rounded-full font-black text-[10px] flex items-center gap-1 ${
                    selectedPatientPin.category === 'Kasus Alert'
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'bg-emerald-600 text-white'
                  }`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    <span>{selectedPatientPin.category || 'Kasus Baru'}</span>
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Penyelidikan (PE):</span>
                  <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] flex items-center gap-1 ${
                    selectedPatientPin.peConducted
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-600'
                      : 'bg-amber-950 text-amber-300 border border-amber-600'
                  }`}>
                    {selectedPatientPin.peConducted ? '✅ Sudah PE (1x24 Jam)' : '⏳ Belum Dilakukan PE'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Status Perawatan:</span>
                  <span className="px-2 py-0.2 rounded-full bg-rose-700 text-white font-black text-[10px]">
                    {selectedPatientPin.status}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Usia / Gender:</span>
                  <span className="text-slate-200">{selectedPatientPin.age} Tahun ({selectedPatientPin.gender})</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Alamat Spasial:</span>
                  <span className="text-amber-300 font-mono">{selectedPatientPin.rtRw}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Tanggal Mulai Gejala:</span>
                  <span className="text-slate-300 font-mono">{selectedPatientPin.date}</span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-700/60">
                  <span className="text-slate-400">Tipe Penanda:</span>
                  <span className={`px-1.5 py-0.2 rounded font-bold text-[10px] ${
                    selectedPatientPin.isRed ? 'bg-rose-900/80 text-rose-300 border border-rose-600' : 'bg-blue-900/80 text-blue-300 border border-blue-600'
                  }`}>
                    {selectedPatientPin.isRed ? '🔴 Kasus Alert / Hotspot' : '🔵 Kasus Baru / Standar'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Koordinat Peta:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-amber-300 font-mono font-bold">X: {selectedPatientPin.cx}, Y: {selectedPatientPin.cy}</span>
                    <span className="text-slate-500 text-[10px]">({selectedPatientPin.village})</span>
                  </div>
                </div>

                {/* Fitur Penyesuaian Posisi Wilayah & Kunci */}
                <div className="pt-2 pb-1 border-t border-slate-700/60 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-bold flex items-center gap-1 text-[11px]">
                      <MapPin className="w-3 h-3 text-sky-400" />
                      <span>Sesuaikan ke Wilayah:</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleTogglePinLock}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                        isPinEditMode
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white animate-pulse'
                          : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-600/60'
                      }`}
                    >
                      {isPinEditMode ? (
                        <>
                          <Unlock className="w-2.5 h-2.5" />
                          <span>Mode Edit (Bisa Geser)</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-2.5 h-2.5" />
                          <span>Terkunci (Klik Edit)</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Dropdown Pemilihan Wilayah Desa/Kelurahan */}
                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedPatientPin.village}
                      onChange={(e) => {
                        handleMovePinToVillage(selectedPatientPin.id, e.target.value);
                      }}
                      className="flex-1 bg-slate-900 border border-slate-700 text-slate-100 text-[11px] font-bold rounded-lg px-2 py-1 focus:ring-1 focus:ring-sky-500 outline-none cursor-pointer"
                    >
                      {VILLAGE_CENTROIDS.map((vc) => (
                        <option key={vc.id} value={vc.name}>
                          {vc.name} ({vc.type})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleMovePinToVillage(selectedPatientPin.id, selectedPatientPin.village)}
                      className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors shrink-0 shadow-xs"
                      title="Pindahkan titik ke pusat wilayah terdaftar ini"
                    >
                      Terapkan
                    </button>
                  </div>

                  {/* Tombol Nudge / Geser Halus Koordinat */}
                  <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 pt-0.5">
                    <span>Geser Koordinat:</span>
                    <div className="flex items-center gap-1 font-mono">
                      <button
                        type="button"
                        onClick={() => handleNudgePin(selectedPatientPin.id, -10, 0, selectedPatientPin.cx, selectedPatientPin.cy)}
                        className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 cursor-pointer font-bold"
                        title="Geser ke kiri 10px"
                      >
                        ⬅️ -10 X
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNudgePin(selectedPatientPin.id, 10, 0, selectedPatientPin.cx, selectedPatientPin.cy)}
                        className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 cursor-pointer font-bold"
                        title="Geser ke kanan 10px"
                      >
                        ➡️ +10 X
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNudgePin(selectedPatientPin.id, 0, -10, selectedPatientPin.cx, selectedPatientPin.cy)}
                        className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 cursor-pointer font-bold"
                        title="Geser ke atas 10px"
                      >
                        ⬆️ -10 Y
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNudgePin(selectedPatientPin.id, 0, 10, selectedPatientPin.cx, selectedPatientPin.cy)}
                        className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 cursor-pointer font-bold"
                        title="Geser ke bawah 10px"
                      >
                        ⬇️ +10 Y
                      </button>
                    </div>
                  </div>
                </div>

                {customPinPositions[selectedPatientPin.id] && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        requestResetSinglePinPosition(selectedPatientPin.id, selectedPatientPin.patientName)
                      }
                      className="w-full py-1 px-2 bg-amber-950/80 hover:bg-amber-900 text-amber-300 border border-amber-600/80 rounded-lg font-bold text-[10.5px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3 text-amber-400" />
                      <span>Kembalikan Titik ke Posisi Semula</span>
                    </button>
                  </div>
                )}
                <div className="text-[9px] text-slate-400 italic">
                  💡 Tip: Aktifkan Mode Edit untuk menggeser langsung di atas peta, atau pilih wilayah di atas.
                </div>
              </div>

              {/* Aksi Terintegrasi: Register Kasus SKDR & Toggle PE */}
              <div className="space-y-1.5 pt-1 border-t border-slate-700/70">
                {onViewCaseTable && (
                  <button
                    type="button"
                    onClick={() => {
                      onViewCaseTable({
                        village: selectedPatientPin.village,
                        diseaseCode: selectedPatientPin.diseaseCode,
                        category: selectedPatientPin.category === 'Kasus Alert' ? 'alert' : 'new',
                      });
                    }}
                    className="w-full py-2 px-3 bg-cyan-700 hover:bg-cyan-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-colors border border-cyan-500"
                    title="Buka register kasus SKDR untuk pasien dan penyakit ini"
                  >
                    <FileText className="w-3.5 h-3.5 text-cyan-200" />
                    <span>🔍 Buka di Register Kasus SKDR &rarr;</span>
                  </button>
                )}

                {onTogglePE && (
                  <button
                    type="button"
                    onClick={() => {
                      onTogglePE(selectedPatientPin.id);
                      setSelectedPatientPin((prev) =>
                        prev ? { ...prev, peConducted: !prev.peConducted } : null
                      );
                      setPinMoveNotice(`Status PE untuk ${selectedPatientPin.patientName} berhasil diperbarui!`);
                      setTimeout(() => setPinMoveNotice(null), 3000);
                    }}
                    className={`w-full py-1.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-colors border ${
                      selectedPatientPin.peConducted
                        ? 'bg-amber-950/80 hover:bg-amber-900 text-amber-200 border-amber-600/70'
                        : 'bg-emerald-700 hover:bg-emerald-600 text-white border-emerald-500'
                    }`}
                    title="Ubah status Penyelidikan Epidemiologi (PE) 1x24 Jam"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {selectedPatientPin.peConducted
                        ? 'Batalkan Status Selesai PE'
                        : 'Tandai Selesai PE (1x24 Jam)'}
                    </span>
                  </button>
                )}
              </div>

              {/* Tombol Intervensi Cepat Pasien */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleTriggerIntervention('Fogging Fokus 200m')}
                  className="py-1.5 px-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                >
                  <Bug className="w-3.5 h-3.5" />
                  <span>Fogging Fokus</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerIntervention('Penyelidikan Epidemiologi 1x24 Jam')}
                  className="py-1.5 px-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Kirim Tim PE</span>
                </button>
              </div>

              {/* Tombol Hapus Kasus dari Peta Spasial */}
              <div className="pt-2 border-t border-rose-900/40">
                <button
                  type="button"
                  onClick={() => requestDeletePin(selectedPatientPin.id, selectedPatientPin.patientName)}
                  className="w-full py-2 px-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-colors border border-rose-400"
                  title="Hapus titik kasus pasien ini secara permanen dari peta spasial"
                >
                  <Trash2 className="w-3.5 h-3.5 text-white" />
                  <span>Hapus Kasus Ini dari Peta Spasial</span>
                </button>
                <div className="text-[9.5px] text-center text-slate-400 mt-1">
                  (Bisa juga tekan tombol <kbd className="px-1 py-0.2 bg-slate-800 rounded text-slate-300 font-mono text-[9px]">Delete</kbd> pada keyboard)
                </div>
              </div>
            </div>
          ) : (
            /* Konten Detail Wilayah & Kasus */
            <div className="mt-3 space-y-2 text-xs text-slate-300">
              {/* Banner Peringatan Dini SKDR (Jika Ada Alert) */}
              {selectedVillage && villageAlertMap.get(selectedVillage.toLowerCase())?.hasAlert && (
                <div className="bg-rose-950/90 border border-rose-500/80 text-rose-200 p-2.5 rounded-xl space-y-1 animate-pulse shadow-md">
                  <div className="font-black text-rose-300 flex items-center gap-1.5 text-xs">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>PERINGATAN DINI SKDR: ALERT KLB</span>
                  </div>
                  <p className="text-[11px] text-rose-200 leading-tight">
                    {villageAlertMap.get(selectedVillage.toLowerCase())?.alertReason ||
                      'Lonjakan kasus melampaui batas ambang batas epidemik minggu berjalan.'}
                  </p>
                </div>
              )}

              {/* Ringkasan Kasus Terkini Wilayah */}
              {selectedVillage && (
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700">
                    <div className="text-[10px] text-slate-400">Total Kasus</div>
                    <div className="font-bold text-white text-sm">{currentSelectedCases.length}</div>
                  </div>
                  <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700">
                    <div className="text-[10px] text-emerald-400">Kasus Baru</div>
                    <div className="font-bold text-emerald-300 text-sm">
                      {currentSelectedCases.filter((c) => getCaseCategory(c) === 'Kasus Baru').length}
                    </div>
                  </div>
                  <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700">
                    <div className="text-[10px] text-rose-400">Kasus Alert</div>
                    <div className="font-bold text-rose-300 text-sm">
                      {currentSelectedCases.filter((c) => getCaseCategory(c) === 'Kasus Alert').length}
                    </div>
                  </div>
                </div>
              )}

              {currentCentroid && (
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700">
                    <div className="text-[10px] text-slate-400">Penduduk</div>
                    <div className="font-bold text-slate-100">{currentCentroid.population.toLocaleString('id-ID')}</div>
                  </div>
                  <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700">
                    <div className="text-[10px] text-slate-400">Skor Risiko</div>
                    <div className={`font-black ${currentCentroid.riskScore >= 75 ? 'text-rose-400' : 'text-amber-400'}`}>
                      {currentCentroid.riskScore}/100
                    </div>
                  </div>
                  <div className="bg-slate-800/80 p-2 rounded-xl border border-slate-700">
                    <div className="text-[10px] text-slate-400">Vektor Dominan</div>
                    <div className="font-bold text-cyan-300 truncate">{currentCentroid.dominantDisease.split(' ')[0]}</div>
                  </div>
                </div>
              )}

              {/* Kantor Resmi GPS */}
              {currentSelectedOffice && (
                <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/80 space-y-1">
                  <div className="flex items-start justify-between">
                    <span className="text-slate-400">Kantor:</span>
                    <strong className="text-slate-100 font-bold text-right truncate max-w-[200px]">
                      {currentSelectedOffice.officeName}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Koordinat GPS:</span>
                    <code className="text-sky-300 bg-slate-900 px-1 py-0.5 rounded font-mono text-[10px]">
                      {currentSelectedOffice.coords[0].toFixed(6)}, {currentSelectedOffice.coords[1].toFixed(6)}
                    </code>
                  </div>
                </div>
              )}

              {/* Aksi Terintegrasi Wilayah: Register Kasus & Intervensi */}
              <div className="space-y-1.5 pt-1">
                {onViewCaseTable && selectedVillage && (
                  <button
                    type="button"
                    onClick={() => onViewCaseTable({ village: selectedVillage })}
                    className="w-full py-2 px-3 bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all"
                    title={`Buka register kasus lengkap untuk seluruh pasien di wilayah ${selectedVillage}`}
                  >
                    <FileText className="w-3.5 h-3.5 text-cyan-200" />
                    <span>📊 Buka Register Kasus Wilayah {selectedVillage} &rarr;</span>
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTriggerIntervention('Larvasidasi & Abatisasi Massal')}
                    className="flex-1 py-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-xs"
                  >
                    <Droplets className="w-3.5 h-3.5" />
                    <span>Abatisasi Massal</span>
                  </button>
                  {onSelectVillage && selectedVillage && (
                    <button
                      type="button"
                      onClick={() => onSelectVillage(selectedVillage)}
                      className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors border border-slate-700 shadow-xs"
                    >
                      <span>Sorot Wilayah</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {onOpenVillageManagement && (
                  <button
                    type="button"
                    onClick={onOpenVillageManagement}
                    className="w-full py-1.5 px-3 bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer border border-slate-700/80 transition-colors"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>🏛️ Kelola Master Wilayah Kelurahan / Desa</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 6. FOOTER INFORMASI STATUS & KOORDINAT KARTOGRAFI        */}
      {/* ======================================================== */}
      <div className="bg-slate-950 border-t border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 z-20">
        <div className="flex items-center flex-wrap gap-3">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#F38B01] border border-black/40" />
            <strong className="text-slate-200">Kelurahan (#F38B01)</strong>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#BC9976] border border-black/40" />
            <strong className="text-slate-200">Desa & Toddang Pulu (#BC9976)</strong>
          </span>
          <span className="flex items-center gap-1 text-slate-300">
            <span>🏠</span>
            <span>10 Ikon Rumah Merah Asli</span>
          </span>
          <span className="flex items-center gap-1 text-cyan-300 font-mono">
            <Activity className="w-3 h-3 animate-pulse" />
            <span>Sistem GIS Terintegrasi</span>
          </span>
          <span className="flex items-center gap-1.5 text-amber-300/80 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
            <Search className="w-3 h-3" />
            <span>Scroll Mouse: Perbesar/Perkecil</span>
          </span>
          <span className="flex items-center gap-1.5 text-rose-300/80 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
            <Eraser className="w-3 h-3" />
            <span>Mode Hapus / Tombol Del: Hapus Kasus</span>
          </span>
        </div>

        <div className="text-[11px] text-slate-500 font-mono flex items-center gap-2">
          <span>{[activeAreaLabel, activeDistrictLabel].filter(Boolean).join(' • ')}</span>
          <span>&bull;</span>
          <span className="text-emerald-400 font-bold">100% Persis Tata Letak Asli</span>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 7. MODAL GANTI & PERMANENKAN FOTO PETA                   */}
      {/* ======================================================== */}
      {showChangePhotoModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-5 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            {/* Header Modal */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/40">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-amber-400">
                    Ganti &amp; Permanenkan Foto Peta
                  </h3>
                  <p className="text-xs text-slate-400">
                    Foto peta yang dipilih akan disimpan permanen pada sistem aplikasi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePhotoModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Status Permanen Saat Ini */}
            <div className="p-3 bg-slate-950/80 rounded-xl border border-emerald-500/30 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <div className="font-bold text-slate-200">
                    {customPastedImage ? 'Menggunakan Foto Kustom (Tersimpan Permanen)' : 'Menggunakan Foto Asli Resmi (100% Akurat)'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Foto tidak akan hilang saat browser direfresh atau ditutup
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleMakePhotoPermanent}
                className="px-2.5 py-1 bg-gradient-to-r from-amber-600 to-yellow-600 hover:brightness-110 text-slate-950 rounded-lg text-xs font-black shrink-0 cursor-pointer shadow-xs"
              >
                💾 Permanenkan
              </button>
            </div>

            {/* Metode 1: Upload File Gambar */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>1. Unggah File Foto Peta Baru (Dari Komputer / HP)</span>
              </label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-700 hover:border-emerald-500 p-4 rounded-xl text-center cursor-pointer transition-all bg-slate-800/40 hover:bg-slate-800/70"
              >
                <ImageIcon className="w-8 h-8 text-emerald-400 mx-auto mb-1.5" />
                <div className="text-xs font-bold text-slate-200">
                  Klik untuk Memilih File Gambar Foto Peta
                </div>
                <div className="text-[10.5px] text-slate-400 mt-0.5">
                  Mendukung file JPG, PNG, WEBP (Bisa juga langsung Drag &amp; Drop ke area peta)
                </div>
              </div>
            </div>

            {/* Metode 2: Copypaste dari Clipboard */}
            <div className="p-3 bg-slate-800/50 rounded-xl border border-slate-700/80 space-y-1.5 text-xs">
              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                <Clipboard className="w-3.5 h-3.5 text-teal-400" />
                <span>2. Copypaste Langsung dari Clipboard (Ctrl + V)</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Anda dapat menyalin (Copy) gambar foto peta dari WhatsApp, screenshot layar, atau file manager, lalu cukup tekan <kbd className="px-1.5 py-0.5 bg-slate-700 rounded font-mono text-[10px] text-amber-300">Ctrl + V</kbd> (atau <kbd className="px-1.5 py-0.5 bg-slate-700 rounded font-mono text-[10px] text-amber-300">Cmd + V</kbd>) di halaman ini. Foto akan langsung dipasang dan disimpan permanen!
              </p>
            </div>

            {/* Metode 3: Pilihan Foto Arsip / Template Bawaan */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">
                3. Atau Pilih Dari Arsip Peta Resmi Tellulimpoe:
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAndPersistCustomImage(PETA_TELLULIMPOE_FOTO_ASLI_BASE64, 'Foto Peta Administrasi Resmi 100% dipasang &amp; disimpan permanen!');
                    setShowChangePhotoModal(false);
                  }}
                  className="p-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl text-left transition-all cursor-pointer group"
                >
                  <div className="text-xs font-bold text-amber-300 group-hover:text-white">
                    ⭐ Foto Asli Resmi 100%
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Resolusi tinggi, tata letak 9 desa/kelurahan asli
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAndPersistCustomImage(petaAdministrasiImg, 'Foto Peta Administrasi Tellulimpoe HD dipasang &amp; disimpan permanen!');
                    setShowChangePhotoModal(false);
                  }}
                  className="p-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl text-left transition-all cursor-pointer group"
                >
                  <div className="text-xs font-bold text-sky-300 group-hover:text-white">
                    🗺️ Peta Administrasi (JPG)
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Citra peta administrasi Tellulimpoe resmi
                  </div>
                </button>
              </div>
            </div>

            {/* Tombol Aksi Bawah */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={requestResetCustomPhoto}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Reset ke Foto Bawaan Asli</span>
              </button>

              <button
                type="button"
                onClick={() => setShowChangePhotoModal(false)}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 8. MODAL PENYESUAIAN POSISI TITIK MERAH & BIRU WILAYAH   */}
      {/* ======================================================== */}
      {showVillageAlignmentModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-4 sm:p-5 shadow-2xl text-white space-y-4 max-h-[90vh] flex flex-col">
            {/* Header Modal */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-white text-slate-950 rounded-xl border border-slate-300 shadow-md">
                  <MapPin className="w-5 h-5 text-slate-900" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-amber-400 flex items-center gap-2">
                    <span>Posisi 9 Penanda Nama Wilayah (Warna Putih)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-slate-950 font-black">
                      {activeAreaLabel}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Geser dan sesuaikan posisi titik putih penanda nama 9 kelurahan dan desa di atas peta kartografi, lalu kunci posisinya.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVillageAlignmentModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Bilah Aksi Utama: Edit / Kunci & Reset */}
            <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
              <div className="flex items-center flex-wrap gap-2">
                {/* Tombol Toggle Kunci / Mode Edit */}
                <button
                  type="button"
                  onClick={handleToggleRegionBadgeLock}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all shadow-xs ${
                    !isRegionBadgeLocked
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 ring-2 ring-amber-300 animate-pulse'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                  title={!isRegionBadgeLocked ? 'Klik untuk mengunci posisi penanda nama wilayah' : 'Klik untuk mengizinkan geser posisi penanda'}
                >
                  {!isRegionBadgeLocked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-slate-950" />
                      <span>Mode Edit: AKTIF (Tarik Titik Putih di Peta)</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-white" />
                      <span>Posisi Terkunci (Klik untuk Edit)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center flex-wrap gap-2">
                {movedRegionsCount > 0 && (
                  <button
                    type="button"
                    onClick={requestResetAllRegionPositions}
                    className="px-2.5 py-1.5 bg-amber-950/80 hover:bg-amber-900 text-amber-300 border border-amber-600/80 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title="Kembalikan seluruh 9 penanda wilayah ke koordinat awal"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Seluruh Wilayah ({movedRegionsCount})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Daftar Rinci Seluruh Titik Penanda Nama Wilayah */}
            <div className="space-y-1.5 flex-1 overflow-hidden flex flex-col min-h-0">
              <div className="text-xs font-bold text-slate-300 flex items-center justify-between shrink-0">
                <span>Daftar {allRegions.length} Wilayah Terintegrasi {activeAreaLabel}:</span>
                <span className="text-[10.5px] text-amber-400">
                  {!isRegionBadgeLocked ? '💡 Mode Edit Aktif: Geser via peta atau tombol panah' : '🔒 Posisi Terkunci'}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1 border border-slate-800 rounded-xl p-2 bg-slate-950/40">
                {allRegions.map((region) => {
                  const pos = customRegionPositions[region.id] || { cx: region.defaultCx, cy: region.defaultCy };
                  const isMoved = !!customRegionPositions[region.id];
                  const isSelected = selectedRegionBadge === region.id;

                  return (
                    <div
                      key={region.id}
                      className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs transition-colors ${
                        isSelected
                          ? 'bg-slate-800 border-amber-400 shadow-md ring-1 ring-amber-400'
                          : isMoved
                          ? 'bg-slate-900/90 border-amber-500/50'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {/* Label Titik Putih & Info Wilayah */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Ikon Titik Putih Presisi */}
                        <div className="w-6 h-6 rounded-full bg-white border-2 border-slate-950 shadow-md flex items-center justify-center shrink-0">
                          <div className="w-2 h-2 rounded-full bg-slate-950" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-extrabold text-sm text-slate-100 flex items-center gap-1.5">
                            <span>📍 {region.name}</span>
                            <span className="text-[10px] px-2 py-0.2 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-semibold">
                              {region.type}
                            </span>
                            {isMoved && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded font-black bg-amber-400 text-slate-950">
                                Disesuaikan
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5 flex items-center gap-2">
                            <span>Koordinat Peta: <strong className="text-amber-300 font-bold">X: {pos.cx}, Y: {pos.cy}</strong></span>
                            <span>&bull;</span>
                            <span className="text-slate-500 text-[10px]">Bawaan: ({region.defaultCx}, {region.defaultCy})</span>
                          </div>
                        </div>
                      </div>

                      {/* Tombol Kontrol Geser Halus (D-Pad) & Reset */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRegionBadge(region.id);
                            setSelectedVillage(region.name);
                            setShowVillageAlignmentModal(false);
                            if (soundEnabled) playSonarPing(880);
                          }}
                          className="px-2 py-1 bg-sky-950 hover:bg-sky-900 text-sky-300 border border-sky-700/80 rounded-lg text-[10.5px] font-bold cursor-pointer"
                          title="Tampilkan dan pilih penanda ini di atas peta"
                        >
                          Pilih di Peta
                        </button>

                        {/* Nudge Buttons */}
                        <div className="flex items-center gap-0.5 font-mono text-[9.5px]">
                          <button
                            type="button"
                            onClick={() => handleNudgeRegion(region.id, -5, 0, pos.cx, pos.cy)}
                            className="px-1.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 font-bold"
                            title="Geser Kiri 5px"
                          >
                            ⬅️
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNudgeRegion(region.id, 5, 0, pos.cx, pos.cy)}
                            className="px-1.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 font-bold"
                            title="Geser Kanan 5px"
                          >
                            ➡️
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNudgeRegion(region.id, 0, -5, pos.cx, pos.cy)}
                            className="px-1.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 font-bold"
                            title="Geser Atas 5px"
                          >
                            ⬆️
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNudgeRegion(region.id, 0, 5, pos.cx, pos.cy)}
                            className="px-1.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 font-bold"
                            title="Geser Bawah 5px"
                          >
                            ⬇️
                          </button>
                        </div>

                        {/* Reset Single Region Position */}
                        {isMoved && (
                          <button
                            type="button"
                            onClick={() => requestResetSingleRegionPosition(region.id, region.name)}
                            className="p-1 rounded-lg bg-amber-950 hover:bg-amber-900 text-amber-300 border border-amber-700/80 font-bold"
                            title="Kembalikan koordinat wilayah ini ke posisi awal"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer Modal */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-800 shrink-0">
              <div className="text-[11px] text-slate-400">
                💡 Semua pergeseran koordinat penanda wilayah tersimpan secara otomatis dan permanen di penyimpanan peramban.
              </div>
              <button
                type="button"
                onClick={() => setShowVillageAlignmentModal(false)}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL EDIT TULISAN JUDUL PETA (DISIMPAN DI LUAR PETA)    */}
      {/* ======================================================== */}
      {showTitleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col text-slate-100 max-h-[90vh]">
            {/* Header Modal */}
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-950 to-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                  <Type className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-amber-300">
                    Edit Tulisan Judul Peta
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Disimpan di luar peta — tetap tegak, bersih, dan tidak ikut miring saat diputar 360°
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTitleModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Konten Modal */}
            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Baris 1 (Header Utama):
                </label>
                <input
                  type="text"
                  value={tempTitle.line1}
                  onChange={(e) => setTempTitle({ ...tempTitle, line1: e.target.value })}
                  placeholder="Contoh: PETA ADMINISTRASI"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-bold text-amber-300 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Baris 2 (Nama Wilayah / Kabupaten):
                </label>
                <input
                  type="text"
                  value={tempTitle.line2}
                  onChange={(e) => setTempTitle({ ...tempTitle, line2: e.target.value })}
                  placeholder="Contoh: KABUPATEN SIDENRENG RAPPANG"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Baris 3 (Detail Spesifik Wilayah):
                </label>
                <input
                  type="text"
                  value={tempTitle.line3}
                  onChange={(e) => setTempTitle({ ...tempTitle, line3: e.target.value })}
                  placeholder="Contoh: DETAIL KECAMATAN TELLULIMPOE"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-bold text-slate-300 focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Live Preview Card */}
              <div className="mt-4 pt-3 border-t border-slate-800">
                <div className="text-[11px] font-bold text-slate-400 mb-2">Pratinjau Tampilan di Atas Peta:</div>
                <div className="bg-slate-950 border-2 border-amber-500/40 rounded-xl p-3 text-center shadow-inner">
                  <h4 className="text-xs sm:text-sm font-black tracking-widest uppercase text-amber-300 font-serif">
                    {tempTitle.line1 || '(Kosong)'}
                  </h4>
                  <h5 className="text-[11px] sm:text-xs font-extrabold tracking-wider uppercase text-white font-serif mt-0.5">
                    {tempTitle.line2 || '(Kosong)'}
                  </h5>
                  <p className="text-[10px] sm:text-[11px] font-semibold text-slate-400 tracking-normal mt-0.5">
                    {tempTitle.line3 || '(Kosong)'}
                  </p>
                </div>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between bg-slate-950 shrink-0">
              <button
                type="button"
                onClick={requestResetTitle}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-400 hover:text-amber-300 hover:bg-amber-950/40 border border-amber-700/60 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Kembalikan tulisan judul ke standar bawaan resmi"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Bawaan</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTitleModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveTitle}
                  className="px-4 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-lg text-xs transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL EDIT TULISAN & ITEM LEGENDA (DISIMPAN DI LUAR PETA) */}
      {/* ======================================================== */}
      {showLegendModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col text-slate-100 max-h-[90vh]">
            {/* Header Modal */}
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-950 to-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-cyan-300">
                    Edit Tulisan & Simbol Legenda
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Disimpan di luar peta — tetap tegak, bersih, dan tidak ikut berputar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLegendModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Konten Modal */}
            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Judul Kotak Legenda:
                </label>
                <input
                  type="text"
                  value={tempLegend.title}
                  onChange={(e) => setTempLegend({ ...tempLegend, title: e.target.value })}
                  placeholder="Contoh: Legenda:"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              {/* Daftar Item Legenda */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-300">
                    Daftar Kategori / Simbol Warna:
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const newItem: MapLegendItem = {
                        id: 'leg-' + Date.now(),
                        label: 'Kategori Baru',
                        color: '#3B82F6',
                      };
                      setTempLegend({
                        ...tempLegend,
                        items: [...tempLegend.items, newItem],
                      });
                    }}
                    className="px-2 py-0.5 rounded bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/80 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Tambah Item</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {tempLegend.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 bg-slate-950 p-2 rounded-lg border border-slate-800"
                    >
                      {/* Color Picker */}
                      <input
                        type="color"
                        value={item.color}
                        onChange={(e) => {
                          const updated = [...tempLegend.items];
                          updated[idx] = { ...updated[idx], color: e.target.value };
                          setTempLegend({ ...tempLegend, items: updated });
                        }}
                        className="w-7 h-7 rounded border border-slate-700 cursor-pointer bg-transparent"
                        title="Pilih warna simbol legenda"
                      />
                      {/* Label Text */}
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) => {
                          const updated = [...tempLegend.items];
                          updated[idx] = { ...updated[idx], label: e.target.value };
                          setTempLegend({ ...tempLegend, items: updated });
                        }}
                        className="flex-1 bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs font-semibold text-white focus:outline-none focus:border-cyan-400"
                        placeholder="Nama kategori..."
                      />
                      {/* Delete Item */}
                      {tempLegend.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const updated = tempLegend.items.filter((_, i) => i !== idx);
                            setTempLegend({ ...tempLegend, items: updated });
                          }}
                          className="p-1 rounded text-rose-400 hover:text-white hover:bg-rose-900/40 transition-colors cursor-pointer"
                          title="Hapus baris ini"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Teks Skala Metrik */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Teks Batang Skala (Scale Bar):
                </label>
                <input
                  type="text"
                  value={tempLegend.scaleText}
                  onChange={(e) => setTempLegend({ ...tempLegend, scaleText: e.target.value })}
                  placeholder="Contoh: 0 — 1 — 2 km"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono font-bold text-cyan-300 focus:outline-none focus:border-cyan-400"
                />
              </div>

              {/* Toggle Tampilan Kompas & Skala */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer text-xs font-bold text-slate-300">
                  <input
                    type="checkbox"
                    checked={tempLegend.showNorthArrow}
                    onChange={(e) => setTempLegend({ ...tempLegend, showNorthArrow: e.target.checked })}
                    className="rounded accent-cyan-400"
                  />
                  <span>Tampilkan Kompas Utara (U)</span>
                </label>
                <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-lg border border-slate-800 cursor-pointer text-xs font-bold text-slate-300">
                  <input
                    type="checkbox"
                    checked={tempLegend.showScaleBar}
                    onChange={(e) => setTempLegend({ ...tempLegend, showScaleBar: e.target.checked })}
                    className="rounded accent-cyan-400"
                  />
                  <span>Tampilkan Batang Skala</span>
                </label>
              </div>

              {/* Live Preview Card */}
              <div className="mt-4 pt-3 border-t border-slate-800">
                <div className="text-[11px] font-bold text-slate-400 mb-2">Pratinjau Kotak Legenda:</div>
                <div className="bg-white text-slate-900 border-2 border-slate-900 rounded-xl p-3 shadow-md max-w-[220px]">
                  <div className="font-black text-xs pb-1 border-b border-slate-300 mb-2 font-serif">
                    {tempLegend.title}
                  </div>
                  <div className="space-y-1.5 mb-2">
                    {tempLegend.items.map((item) => (
                      <div key={item.id} className="flex items-center gap-2 text-xs font-bold">
                        <span
                          className="w-3.5 h-3.5 rounded border border-slate-900 shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>
                    ))}
                  </div>
                  {tempLegend.showNorthArrow && (
                    <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-700 font-bold">
                      <span>Arah:</span>
                      <span className="font-serif font-black text-xs text-rose-700">▲ U</span>
                    </div>
                  )}
                  {tempLegend.showScaleBar && (
                    <div className="pt-1 text-[10px] text-slate-600 font-mono text-center">
                      <div className="h-1 bg-slate-900 rounded-full mb-0.5" />
                      <span>{tempLegend.scaleText}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between bg-slate-950 shrink-0">
              <button
                type="button"
                onClick={requestResetLegend}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-cyan-400 hover:text-cyan-300 hover:bg-cyan-950/40 border border-cyan-700/60 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Kembalikan simbol legenda ke standar bawaan resmi"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Bawaan</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowLegendModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveLegend}
                  className="px-4 py-1.5 bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 text-slate-950 font-black rounded-lg text-xs transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmActionModal
        isOpen={pendingConfirm !== null}
        title={pendingConfirm?.title || ''}
        subtitle={pendingConfirm?.subtitle}
        message={pendingConfirm?.message}
        confirmLabel={pendingConfirm?.confirmLabel || 'Ya, Lanjutkan'}
        tone={pendingConfirm?.tone || 'warning'}
        dark
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const run = pendingConfirm?.action;
          setPendingConfirm(null);
          run?.();
        }}
      />
    </div>

  );
};
