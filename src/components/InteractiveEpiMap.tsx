import React, { useState, useEffect, useRef, useMemo } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  Compass,
  Maximize2,
  Minimize2,
  Crosshair,
  ExternalLink,
  Globe,
  Radio,
  Mountain,
  Sun,
  Moon,
  MapPin,
  Shield,
  Navigation,
  Move,
  Check,
  RotateCcw,
  Building2,
  Home,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Star,
  Sparkles,
  Plus,
  ZoomIn,
  ZoomOut,
  Map,
  Eye,
  Filter,
  Info,
  Upload,
  Trash2,
} from 'lucide-react';
import petaGrafisTelluLimpoe from '../assets/images/peta_administrasi_tellulimpoe.jpg';
import { CartographicTellulimpoeMap } from './CartographicTellulimpoeMap';
import { SkdrCase, WeeklyAlert, User } from '../types';
import { useMasterVillages } from '../utils/villageStorage';
import { normalizeVillageKey } from '../utils/epidemiology';
import {
  WORLD_MASK_RING,
  SIDRAP_KABUPATEN_RINGS,
  SIDRAP_KECAMATAN_BOUNDARIES,
  type SidrapDistrictBoundary,
} from '../data/sidrapBoundaries';
import {
  BOUNDARIES_UPDATED_EVENT,
  UNIT_BOUNDARY_UPDATED_EVENT,
  type StoredBoundariesMap,
  type StoredUnitBoundary,
  computeRingCentroid,
  extractOuterRings,
  fetchCentralBoundaries,
  fetchUnitBoundary,
  filterDesaFeaturesForUnitWorkArea,
  normalizeBoundaryLabel,
} from '../utils/boundaryGeojson';
import { formatKecamatanLabel } from '../utils/puskesmasFormatter';
import { BoundaryUploadModal } from './BoundaryUploadModal';
import { UnitBoundaryUploadModal } from './UnitBoundaryUploadModal';

interface InteractiveEpiMapProps {
  cases?: SkdrCase[];
  alerts?: WeeklyAlert[];
  selectedWeek?: number | 'all';
  onSelectVillage?: (villageName: string) => void;
  onOpenVillageManagement?: () => void;
  onViewCaseTable?: (filter?: { village?: string; diseaseCode?: string; category?: string }) => void;
  onTogglePE?: (caseId: string) => void;
  currentUser?: User;
  compact?: boolean;
}

// Tautan Resmi Google Maps Titik Kantor Camat Tellulimpo E (Sesuai referensi resmi pengguna)
export const GOOGLE_MAPS_KANTOR_CAMAT_URL =
  'https://maps.app.goo.gl/MPbECXvVCfaHZKgK9';

// Tautan Resmi Google Maps Batas Wilayah Kecamatan Tellulimpo E
export const GOOGLE_MAPS_KECAMATAN_URL =
  'https://www.google.com/maps/place/Tellulimpo+E,+Kabupaten+Sidenreng+Rappang,+Sulawesi+Selatan/@-4.0220224,119.7464228,14852m/data=!3m2!1e3!4b1!4m6!3m5!1s0x2d95b8a77468b705:0x98d5d524074d65d8!8m2!3d-4.0428742!4d119.7773461!16s%2Fg%2F122s971z!5m1!1e2?entry=ttu&g_ep=EgoyMDI2MTAwNC4wIKXMDSoASAFQAw%3D%3D';

// Titik Resmi Kantor Camat Tellu Limpoe sesuai link Google Maps (https://maps.app.goo.gl/MPbECXvVCfaHZKgK9)
// Koordinat Presisi: -4.000542, 119.811029 (Jl. Poros Pangkajene Sidrap - Soppeng)
export const DEFAULT_KANTOR_CAMAT_COORDS: [number, number] = [-4.000542, 119.811029];
export const SIDRAP_CENTER_COORDS: [number, number] = [-3.9267, 119.7931];
const LOCAL_STORAGE_KEY_CAMAT_COORDS = 'tellulimpoe_camat_office_coords_v2';
const LOCAL_STORAGE_KEY_UNIT_ADMIN_MAP = 'unit_admin_map_image';
const getScopedCamatCoordsKey = (puskesmasId?: string | null): string =>
  !puskesmasId || puskesmasId === 'pkm-amparita'
    ? LOCAL_STORAGE_KEY_CAMAT_COORDS
    : `${LOCAL_STORAGE_KEY_CAMAT_COORDS}__${puskesmasId}`;
const getScopedUnitAdminMapKey = (puskesmasId?: string | null): string =>
  `${LOCAL_STORAGE_KEY_UNIT_ADMIN_MAP}__${puskesmasId || 'default'}`;

const UNIT_COLOR_PALETTE = [
  '#0f766e', // teal-700
  '#0284c7', // sky-600
  '#4f46e5', // indigo-600
  '#059669', // emerald-600
  '#b45309', // amber-700
  '#7c3aed', // violet-600
  '#be123c', // rose-700
  '#0369a1', // sky-700
];

const getUnitAccentColor = (unitId?: string | null): string => {
  if (!unitId) return '#0f766e';
  if (unitId === 'pkm-amparita') return '#0284c7';
  let hash = 0;
  for (let i = 0; i < unitId.length; i++) {
    hash = (hash * 31 + unitId.charCodeAt(i)) >>> 0;
  }
  return UNIT_COLOR_PALETTE[hash % UNIT_COLOR_PALETTE.length];
};

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isValidCoordinatePair = (coords: unknown): coords is [number, number] => {
  if (!Array.isArray(coords) || coords.length !== 2) return false;
  const lat = Number(coords[0]);
  const lng = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
};

// Daftar 9 Titik Kantor Kelurahan dan Kantor Desa se-Kecamatan Tellu Limpoe
// 100% presisi terverifikasi dari tautan resmi Google Maps pengguna
export interface VillageOffice {
  id: string;
  name: string;
  officeName: string;
  type: 'Kelurahan' | 'Desa';
  coords: [number, number];
  googleMapsUrl: string;
  address: string;
}

export const KANTOR_DESA_KELURAHAN_LIST: VillageOffice[] = [
  {
    id: 'off-baula',
    name: 'Kelurahan Baula',
    officeName: 'Kantor Kelurahan Baula',
    type: 'Kelurahan',
    coords: [-3.999623, 119.811400],
    googleMapsUrl: 'https://maps.app.goo.gl/4buAnCiBFZnPkhFH6',
    address: 'Jl. Poros Pangkajene Sidrap - Soppeng, Baula',
  },
  {
    id: 'off-amparita',
    name: 'Kelurahan Amparita',
    officeName: 'Kantor Kelurahan Amparita',
    type: 'Kelurahan',
    coords: [-3.993156, 119.813866],
    googleMapsUrl: 'https://maps.app.goo.gl/B95zqpYkM3K8GGey7',
    address: 'Jl. Poros Sidrap - Soppeng, Amparita',
  },
  {
    id: 'off-arateng',
    name: 'Kelurahan Arateng',
    officeName: 'Kantor Kelurahan Arateng',
    type: 'Kelurahan',
    coords: [-3.989579, 119.815075],
    googleMapsUrl: 'https://maps.app.goo.gl/9E55hR68y75reWgj9',
    address: 'Jl. Poros Sidrap - Soppeng, Arateng',
  },
  {
    id: 'off-toddang-pulu',
    name: 'Kelurahan Toddang Pulu',
    officeName: 'Kantor Kelurahan Toddang Pulu',
    type: 'Kelurahan',
    coords: [-3.994364, 119.812159],
    googleMapsUrl: 'https://maps.app.goo.gl/GUwmdjd8hak4K69Y7',
    address: 'Jl. Poros Sidrap - Soppeng, Toddang Pulu',
  },
  {
    id: 'off-pajalele',
    name: 'Kelurahan Pajalele',
    officeName: 'Kantor Kelurahan Pajalele',
    type: 'Kelurahan',
    coords: [-4.014086, 119.807491],
    googleMapsUrl: 'https://maps.app.goo.gl/vfVAFhU3RLZzREH88',
    address: 'Jl. Poros Massepe - Pajalele, Pajalele',
  },
  {
    id: 'off-massepe',
    name: 'Kelurahan Massepe',
    officeName: 'Kantor Kelurahan Massepe',
    type: 'Kelurahan',
    coords: [-4.021939, 119.806301],
    googleMapsUrl: 'https://maps.app.goo.gl/EGeXtY75EPNX7cSJA',
    address: 'Jl. Poros Massepe, Massepe',
  },
  {
    id: 'off-teppo',
    name: 'Desa Teppo',
    officeName: 'Kantor Desa Teppo',
    type: 'Desa',
    coords: [-4.031487, 119.808494],
    googleMapsUrl: 'https://maps.app.goo.gl/MQHm7Gf8f9YWuLHAA',
    address: 'Jl. Poros Teppo, Tellulimpoe',
  },
  {
    id: 'off-teteaji',
    name: 'Desa Teteaji',
    officeName: 'Kantor Desa Teteaji',
    type: 'Desa',
    coords: [-3.999598, 119.828791],
    googleMapsUrl: 'https://maps.app.goo.gl/c9MShYAXkwPiLRao8',
    address: 'Jl. Poros Pangkajene Sidrap - Soppeng, Teteaji',
  },
  {
    id: 'off-polewali',
    name: 'Desa Polewali',
    officeName: 'Kantor Desa Polewali',
    type: 'Desa',
    coords: [-3.998260, 119.832465],
    googleMapsUrl: 'https://maps.app.goo.gl/E5UFEpje3be4abdL8',
    address: 'Jl. Poros Teteaji - Polewali, Polewali',
  },
];

// Perimeter Garis Batas Wilayah Luar Resmi Kecamatan Tellulimpo E (Luas: 103,19 km²)
// Dikalibrasi presisi 100% mengikuti batas geografis resmi Google Maps
export const KECAMATAN_TELLU_LIMPOE_BOUNDARY: [number, number][] = [
  [-3.9780, 119.7820], // Barat laut: Lapangan Buae / batas Watang Pulu
  [-3.9720, 119.7890],
  [-3.9680, 119.8000], // Sektor utara batas Desa Tanete
  [-3.9650, 119.8150], // Puncak utara tertinggi Kelurahan Arateng (batas Maritengngae)
  [-3.9680, 119.8280],
  [-3.9720, 119.8350], // Timur laut Arateng
  [-3.9800, 119.8720], // Pesisir utara Danau Sidenreng
  [-3.9880, 119.8650], // Perairan Danau Sidenreng
  [-3.9920, 119.8730], // Ujung timur laut Amparita di Danau Sidenreng
  [-4.0000, 119.8680], // Bibir pantai Danau Sidenreng (Teteaji)
  [-4.0060, 119.8650],
  [-4.0120, 119.8750], // Hamparan Danau Sidenreng ujung timur (Polewali)
  [-4.0250, 119.8700], // Perairan tenggara Danau Sidenreng
  [-4.0320, 119.8450], // Pesisir tenggara Polewali
  [-4.0360, 119.8260], // Batas tenggara Polewali & Pajalele
  [-4.0450, 119.8180], // Ujung koridor timur Padang Tobelo / Teppo
  [-4.0500, 119.8050], // Lereng selatan Teppo
  [-4.0580, 119.7850], // Batas selatan Panca Lautang
  [-4.0650, 119.7650], // Kaki bukit barat daya Teppo
  [-4.0680, 119.7550], // Titik paling selatan Kecamatan Tellu Limpoe
  [-4.0640, 119.7460], // Punggung bukit perbatasan Pinrang
  [-4.0580, 119.7420], // Puncak Bulu Nepo barat
  [-4.0450, 119.7380], // Pegunungan hijau barat Puncak Bulu Nepo
  [-4.0320, 119.7450], // Punggung bukit barat laut Watang Pulu
  [-4.0220, 119.7600], // Batas barat Massepe
  [-4.0150, 119.7650], // Kawasan industri pandai besi barat
  [-4.0100, 119.7680],
  [-4.0020, 119.7780], // Batas barat laut Baula
  [-3.9880, 119.7750], // Sektor barat daya Toddang Pulu
  [-3.9780, 119.7820], // Kembali mengunci titik awal
];

// Tanda Batas Kardinal Penanda 4 Sisi Wilayah Kecamatan Tellulimpo E
export const CARDINAL_BOUNDARY_POINTS: {
  id: string;
  name: string;
  side: 'Utara' | 'Selatan' | 'Barat' | 'Timur';
  coords: [number, number];
  borderWith: string;
}[] = [
  {
    id: 'pt-north',
    name: 'Tanda Batas Utara',
    side: 'Utara',
    coords: [-3.9650, 119.8150],
    borderWith: 'Kecamatan Maritengngae (Desa Tanete)',
  },
  {
    id: 'pt-south',
    name: 'Tanda Batas Selatan',
    side: 'Selatan',
    coords: [-4.0680, 119.7550],
    borderWith: 'Kabupaten Pinrang & Kecamatan Panca Lautang',
  },
  {
    id: 'pt-west',
    name: 'Tanda Batas Barat',
    side: 'Barat',
    coords: [-4.0580, 119.7420],
    borderWith: 'Kecamatan Watang Pulu (Puncak Bulu Nepo)',
  },
  {
    id: 'pt-east',
    name: 'Tanda Batas Timur',
    side: 'Timur',
    coords: [-4.0120, 119.8750],
    borderWith: 'Danau Sidenreng & Kecamatan Watang Sidenreng',
  },
];

export const InteractiveEpiMap: React.FC<InteractiveEpiMapProps> = ({
  cases,
  alerts,
  selectedWeek,
  onSelectVillage,
  onOpenVillageManagement,
  onViewCaseTable,
  onTogglePE,
  currentUser,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const boundaryPolygonRef = useRef<L.Polygon | null>(null);
  const maskLayerRef = useRef<L.LayerGroup | null>(null);
  const districtsLayerRef = useRef<L.LayerGroup | null>(null);
  const desaLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const camatMarkerRef = useRef<L.Marker | null>(null);
  const villageMarkersRef = useRef<Record<string, L.Marker>>({});

  const [basemapType, setBasemapType] = useState<
    'streets' | 'satellite' | 'terrain' | 'positron' | 'dark'
  >('satellite'); // Default satelit agar seluruh unit seragam melihat citra satelit berbatas wilayah
  const [showBoundary, setShowBoundary] = useState<boolean>(true);
  const [showOuterMask, setShowOuterMask] = useState<boolean>(true);
  const [showDistrictColors, setShowDistrictColors] = useState<boolean>(true);
  const [showDesaLayer, setShowDesaLayer] = useState<boolean>(true);
  const [showMarkers, setShowMarkers] = useState<boolean>(true);
  const [showVillageOffices, setShowVillageOffices] = useState<boolean>(true);
  const [showAdditionalVillages, setShowAdditionalVillages] = useState<boolean>(true);
  const [activeSidebarTab, setActiveSidebarTab] = useState<'offices' | 'kecamatan'>('offices');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [isBoundaryUploadOpen, setIsBoundaryUploadOpen] = useState<boolean>(false);
  const [isUnitBoundaryUploadOpen, setIsUnitBoundaryUploadOpen] = useState<boolean>(false);
  const [centralBoundaries, setCentralBoundaries] = useState<StoredBoundariesMap>({
    kabupaten: null,
    kecamatan: null,
    desa: null,
  });
  const [unitBoundary, setUnitBoundary] = useState<StoredUnitBoundary | null>(null);
  const masterVillages = useMasterVillages();

  useEffect(() => {
    let active = true;
    const loadCentral = async () => {
      const data = await fetchCentralBoundaries();
      if (active) setCentralBoundaries(data);
    };
    loadCentral();
    const handler = () => {
      loadCentral();
    };
    window.addEventListener(BOUNDARIES_UPDATED_EVENT, handler);
    return () => {
      active = false;
      window.removeEventListener(BOUNDARIES_UPDATED_EVENT, handler);
    };
  }, [currentUser?.id]);

  useEffect(() => {
    let active = true;
    const loadUnit = async () => {
      if (!currentUser?.puskesmasId || currentUser.puskesmasId === 'all') {
        if (active) setUnitBoundary(null);
        return;
      }
      const data = await fetchUnitBoundary();
      if (active) setUnitBoundary(data);
    };
    loadUnit();
    const handler = () => {
      loadUnit();
    };
    window.addEventListener(UNIT_BOUNDARY_UPDATED_EVENT, handler);
    return () => {
      active = false;
      window.removeEventListener(UNIT_BOUNDARY_UPDATED_EVENT, handler);
    };
  }, [currentUser?.id, currentUser?.puskesmasId]);

  const isSuperAdmin = currentUser?.role === 'super_admin';
  const isCountyAggregateMode = currentUser?.puskesmasId === 'all';
  const isAmparitaUnit = !currentUser?.puskesmasId || currentUser.puskesmasId === 'pkm-amparita';
  const isFacilityNonTerritorial =
    !isCountyAggregateMode &&
    !isAmparitaUnit &&
    /\b(rs|rsud|rumah sakit|lab|laboratorium|labkesda|klinik|balai)\b/i.test(
      String(currentUser?.unit || '')
    );

  // Gunakan batas resmi Kabupaten yang diunggah Admin Utama bila tersedia, jika tidak gunakan GADM 4.1 bawaan
  const effectiveKabupatenRings = useMemo<[number, number][][]>(() => {
    const uploaded = centralBoundaries.kabupaten;
    if (uploaded?.geojson?.features?.length) {
      const rings: [number, number][][] = [];
      for (const f of uploaded.geojson.features) {
        rings.push(...extractOuterRings(f.geometry));
      }
      if (rings.length > 0) return rings;
    }
    return SIDRAP_KABUPATEN_RINGS;
  }, [centralBoundaries.kabupaten]);

  const isUsingOfficialKabupaten = Boolean(
    centralBoundaries.kabupaten?.geojson?.features?.length
  );

  // Gunakan batas resmi Kecamatan yang diunggah Admin Utama bila tersedia, jika tidak gunakan 11 kecamatan GADM 4.1 bawaan
  const effectiveDistrictBoundaries = useMemo<SidrapDistrictBoundary[]>(() => {
    const uploaded = centralBoundaries.kecamatan;
    if (uploaded?.geojson?.features?.length) {
      const palette = [
        '#06b6d4', '#f59e0b', '#a855f7', '#10b981', '#ec4899',
        '#3b82f6', '#84cc16', '#f97316', '#0ea5e9', '#8b5cf6', '#14b8a6',
      ];
      const nameProp = uploaded.nameProperty || '';
      const built: SidrapDistrictBoundary[] = [];
      uploaded.geojson.features.forEach((f, idx) => {
        const rings = extractOuterRings(f.geometry);
        if (rings.length === 0) return;
        const rawName =
          (nameProp && f.properties?.[nameProp] ? String(f.properties[nameProp]) : '') ||
          String(
            f.properties?.WADMKC ||
              f.properties?.KECAMATAN ||
              f.properties?.NAMOBJ ||
              f.properties?.NAME_3 ||
              f.properties?.name ||
              `Kecamatan ${idx + 1}`
          );
        const cleanName = rawName.trim();
        const norm = normalizeBoundaryLabel(cleanName);
        const gadmMatch = SIDRAP_KECAMATAN_BOUNDARIES.find((g) => {
          const gn = normalizeBoundaryLabel(g.name);
          return gn === norm || gn.replace(/\s+/g, '') === norm.replace(/\s+/g, '');
        });
        const largest = rings.reduce((a, b) => (b.length > a.length ? b : a), rings[0]);
        built.push({
          id: gadmMatch?.id || `kec-${idx}-${norm.replace(/\s+/g, '-') || 'area'}`,
          name: cleanName,
          color: gadmMatch?.color || palette[idx % palette.length],
          center: computeRingCentroid(largest),
          aliases: gadmMatch?.aliases || [norm],
          rings,
        });
      });
      if (built.length > 0) return built;
    }
    return SIDRAP_KECAMATAN_BOUNDARIES;
  }, [centralBoundaries.kecamatan]);

  const isUsingOfficialKecamatan = Boolean(
    centralBoundaries.kecamatan?.geojson?.features?.length
  );

  // Cocokkan batas kecamatan aktif khusus untuk unit Puskesmas wilayah
  const matchedDistrict = useMemo(() => {
    if (isCountyAggregateMode || isFacilityNonTerritorial) return null;
    if (isAmparitaUnit) {
      return (
        effectiveDistrictBoundaries.find((d) => {
          const n = normalizeBoundaryLabel(d.name);
          return d.id === 'tellulimpoe' || n.replace(/\s+/g, '').includes('tellulimpoe');
        }) || null
      );
    }

    const kecNorm = normalizeBoundaryLabel(currentUser?.kecamatan);
    const kecCompact = kecNorm.replace(/\s+/g, '');
    if (kecNorm) {
      const exact = effectiveDistrictBoundaries.find((d) => {
        const dn = normalizeBoundaryLabel(d.name);
        if (dn === kecNorm || dn.replace(/\s+/g, '') === kecCompact) return true;
        return d.aliases.some((a) => {
          const an = normalizeBoundaryLabel(a);
          return an === kecNorm || an.replace(/\s+/g, '') === kecCompact;
        });
      });
      if (exact) return exact;
    }

    const unitNorm = normalizeBoundaryLabel(currentUser?.unit);
    if (unitNorm) {
      const byAlias = effectiveDistrictBoundaries.find((d) =>
        d.aliases.some((a) => {
          const an = normalizeBoundaryLabel(a);
          return an.length >= 4 && unitNorm.includes(an);
        })
      );
      if (byAlias) return byAlias;
    }
    return null;
  }, [
    isCountyAggregateMode,
    isFacilityNonTerritorial,
    isAmparitaUnit,
    effectiveDistrictBoundaries,
    currentUser?.kecamatan,
    currentUser?.unit,
  ]);

  // Ekstrak seluruh poligon Desa/Kelurahan resmi bila sudah diunggah Admin Utama
  const centralDesaFeatures = useMemo(() => {
    const uploaded = centralBoundaries.desa;
    if (!uploaded?.geojson?.features?.length) return [];
    const nameProp = uploaded.nameProperty || '';
    const distProp = uploaded.districtProperty || '';
    const list: {
      id: string;
      name: string;
      districtName: string;
      rings: [number, number][][];
      center: [number, number];
    }[] = [];

    uploaded.geojson.features.forEach((f, idx) => {
      const rings = extractOuterRings(f.geometry);
      if (rings.length === 0) return;
      const rawName =
        (nameProp && f.properties?.[nameProp] ? String(f.properties[nameProp]) : '') ||
        String(
          f.properties?.WADMKD ||
            f.properties?.DESA ||
            f.properties?.KELURAHAN ||
            f.properties?.NAMOBJ ||
            f.properties?.NAME_4 ||
            f.properties?.name ||
            `Desa ${idx + 1}`
        );
      const rawDist =
        (distProp && f.properties?.[distProp] ? String(f.properties[distProp]) : '') ||
        String(
          f.properties?.WADMKC ||
            f.properties?.KECAMATAN ||
            f.properties?.NAME_3 ||
            ''
        );
      const largest = rings.reduce((a, b) => (b.length > a.length ? b : a), rings[0]);
      list.push({
        id: `desa-${idx}`,
        name: rawName.trim(),
        districtName: rawDist.trim(),
        rings,
        center: computeRingCentroid(largest),
      });
    });
    return list;
  }, [centralBoundaries.desa]);

  // Ekstrak poligon batas khusus yang diunggah oleh unit Puskesmas sendiri (Prioritas #1)
  const unitBoundaryFeatures = useMemo(() => {
    if (!unitBoundary?.geojson?.features?.length) return [];
    const nameProp = unitBoundary.nameProperty || '';
    const list: {
      id: string;
      name: string;
      districtName: string;
      rings: [number, number][][];
      center: [number, number];
    }[] = [];

    unitBoundary.geojson.features.forEach((f, idx) => {
      const rings = extractOuterRings(f.geometry);
      if (rings.length === 0) return;
      const rawName =
        (nameProp && f.properties?.[nameProp] ? String(f.properties[nameProp]) : '') ||
        String(
          f.properties?.WADMKD ||
            f.properties?.DESA ||
            f.properties?.KELURAHAN ||
            f.properties?.NAMOBJ ||
            f.properties?.NAME_4 ||
            f.properties?.name ||
            `Wilayah ${idx + 1}`
        );
      const largest = rings.reduce((a, b) => (b.length > a.length ? b : a), rings[0]);
      list.push({
        id: `unit-poly-${idx}`,
        name: rawName.trim(),
        districtName: currentUser?.kecamatan || '',
        rings,
        center: computeRingCentroid(largest),
      });
    });
    return list;
  }, [unitBoundary, currentUser?.kecamatan]);

  // Mode Kabupaten penuh berlaku untuk Admin Utama (Dinkes), fasilitas non-wilayah (RS/Lab/Klinik), atau fallback tanpa unit boundary & tanpa kecamatan
  const isCountyMaskMode =
    isCountyAggregateMode ||
    isFacilityNonTerritorial ||
    (!matchedDistrict && unitBoundaryFeatures.length === 0);

  // Prioritas poligon aktif:
  // 1. Batas Khusus Unit (jika unit mengunggah GeoJSON sendiri)
  // 2. Mode Kabupaten -> seluruh 106 Desa/Kelurahan pusat
  // 3. Mode Puskesmas -> filter ketat ke Desa/Kelurahan yang terdaftar di Master Desa/Kelurahan unit ini (mis. Manisa = 3 Kelurahan saja!)
  const {
    features: desaFeatures,
    filteredByUnitVillages,
    isCustomUnitBoundary,
  } = useMemo(() => {
    if (!isCountyMaskMode && unitBoundaryFeatures.length > 0) {
      return {
        features: unitBoundaryFeatures,
        filteredByUnitVillages: true,
        isCustomUnitBoundary: true,
      };
    }
    if (isCountyMaskMode) {
      return {
        features: centralDesaFeatures,
        filteredByUnitVillages: false,
        isCustomUnitBoundary: false,
      };
    }
    const filtered = filterDesaFeaturesForUnitWorkArea(
      centralDesaFeatures,
      masterVillages,
      matchedDistrict
    );
    return {
      features: filtered.features,
      filteredByUnitVillages: filtered.filteredByUnitVillages,
      isCustomUnitBoundary: false,
    };
  }, [isCountyMaskMode, unitBoundaryFeatures, centralDesaFeatures, masterVillages, matchedDistrict]);

  // Ring masking & kamera terketat: jika unit memiliki batas khusus atau cocok dengan daftar desanya sendiri,
  // potong citra satelit & fokuskan kamera HANYA ke wilayah kerja unit tersebut (bukan seluruh kecamatan).
  const activeUnitFocusRings = useMemo<[number, number][][]>(() => {
    if (isCountyMaskMode) return effectiveKabupatenRings;
    if (desaFeatures.length > 0 && (isCustomUnitBoundary || filteredByUnitVillages)) {
      return desaFeatures.flatMap((d) => d.rings);
    }
    if (matchedDistrict) return matchedDistrict.rings;
    return effectiveKabupatenRings;
  }, [isCountyMaskMode, effectiveKabupatenRings, desaFeatures, isCustomUnitBoundary, filteredByUnitVillages, matchedDistrict]);

  const unitFocusSignature = `${isCustomUnitBoundary ? 'u' : filteredByUnitVillages ? 'f' : 'd'}-${desaFeatures.length}-${unitBoundary?.updatedAt || ''}`;

  // Mode Tampilan Peta default 'gis' (Citra Satelit + Masking Batas Wilayah) agar seragam di seluruh unit.
  // Peta Kartografi cetak Tellulimpo E tetap tersedia sebagai tab pendamping khusus Puskesmas Amparita.
  const [mapViewMode, setMapViewMode] = useState<'gis' | 'grafis'>('gis');
  const [grafisZoom, setGrafisZoom] = useState<number>(1);
  const [grafisFilter, setGrafisFilter] = useState<'all' | 'camat' | 'kelurahan' | 'desa' | 'tambahan'>('all');
  const [selectedGrafisPinId, setSelectedGrafisPinId] = useState<string | null>(null);
  const [selectedGrafisVillage, setSelectedGrafisVillage] = useState<string | null>(null);

  // State unggahan Peta Administrasi kustom per unit non-Amparita (tersimpan lokal di browser per unit)
  const unitAdminMapKey = getScopedUnitAdminMapKey(currentUser?.puskesmasId);
  const [unitCustomMapImage, setUnitCustomMapImage] = useState<string | null>(() => {
    if (isAmparitaUnit || isCountyAggregateMode) return null;
    try {
      return localStorage.getItem(unitAdminMapKey);
    } catch {
      return null;
    }
  });
  const [unitMapUploadError, setUnitMapUploadError] = useState<string | null>(null);
  const unitMapFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMapViewMode('gis');
    setIsCalibrating(false);
    setSelectedGrafisPinId(null);
    setSelectedGrafisVillage(null);
    setUnitMapUploadError(null);
    if (isAmparitaUnit || isCountyAggregateMode) {
      setUnitCustomMapImage(null);
      return;
    }
    try {
      setUnitCustomMapImage(localStorage.getItem(unitAdminMapKey));
    } catch {
      setUnitCustomMapImage(null);
    }
  }, [currentUser?.puskesmasId, isAmparitaUnit, isCountyAggregateMode, unitAdminMapKey]);

  const scopedCases = useMemo(() => {
    if (!cases || cases.length === 0) return [];
    if (selectedWeek && selectedWeek !== 'all') {
      return cases.filter((c) => Number(c.epiWeek) === Number(selectedWeek));
    }
    return cases;
  }, [cases, selectedWeek]);

  // Kalibrasi persentase posisi pin pada Peta Administrasi Resmi Kecamatan Tellulimpoe (896x1200 / Rasio 3:4)
  // Berdasarkan Peta Administrasi Resmi Kabupaten Sidenreng Rappang Detail Kecamatan Tellulimpoe
  const CALIBRATED_GRAFIS_POSITIONS: Record<string, { left: number; top: number }> = useMemo(() => ({
    camat: { left: 51.5, top: 32.5 },
    'off-arateng': { left: 53.0, top: 16.5 },
    'off-amparita': { left: 49.0, top: 29.5 },
    'off-polewali': { left: 72.0, top: 24.5 },
    'off-teteaji': { left: 71.0, top: 46.5 },
    'off-toddang-pulu': { left: 32.5, top: 43.0 },
    'off-baula': { left: 51.5, top: 41.5 },
    'off-pajalele': { left: 51.0, top: 51.0 },
    'off-massepe': { left: 50.0, top: 58.5 },
    'off-teppo': { left: 53.0, top: 72.0 },
    'v-custom-buae': { left: 38.0, top: 27.5 }, // ⭐ Desa Tambahan Buae (Sektor Barat Laut)
  }), []);

  const getGrafisPinPosition = (coords: [number, number], id?: string): { left: number; top: number } => {
    if (id && CALIBRATED_GRAFIS_POSITIONS[id]) {
      return CALIBRATED_GRAFIS_POSITIONS[id];
    }
    const minLat = -4.068;
    const maxLat = -3.965;
    const minLng = 119.742;
    const maxLng = 119.878;
    const latRange = maxLat - minLat;
    const lngRange = maxLng - minLng;
    const lat = Math.max(minLat, Math.min(maxLat, coords[0]));
    const lng = Math.max(minLng, Math.min(maxLng, coords[1]));
    const left = Math.round((((lng - minLng) / lngRange) * 74 + 13) * 10) / 10;
    const top = Math.round((((maxLat - lat) / latRange) * 74 + 13) * 10) / 10;
    return { left, top };
  };

  // (masterVillages dideklarasikan di atas untuk memfilter poligon wilayah kerja unit)

  // Sinkronisasi, Harmonisasi, dan Integrasi Seluruh Wilayah Kerja sesuai mode unit aktif
  const { allMapOffices, unmappedVillagesCount } = useMemo(() => {
    type ExtendedOffice = VillageOffice & {
      isAdditional: boolean;
      population?: number;
      areaKm2?: number;
      headOfVillage?: string;
      phone?: string;
      sourceUnitId?: string;
      sourceUnitName?: string;
    };

    if (isAmparitaUnit) {
      // 1. UPT Puskesmas Amparita: pertahankan 100% 9 kantor desa/kelurahan resmi Tellulimpo E
      const list: ExtendedOffice[] = KANTOR_DESA_KELURAHAN_LIST.map((off) => {
        const match = masterVillages.find(
          (m) => m.name.toLowerCase() === off.name.toLowerCase()
        );
        return {
          ...off,
          isAdditional: false,
          population: match?.population,
          areaKm2: match?.areaKm2,
          headOfVillage: match?.headOfVillage,
          phone: match?.phone,
          sourceUnitId: match?.sourceUnitId || 'pkm-amparita',
          sourceUnitName: match?.sourceUnitName || 'UPT Puskesmas Amparita',
        };
      });

      // 2. Desa/kelurahan tambahan milik Amparita
      masterVillages.forEach((mv) => {
        if (mv.type === 'Luar Wilayah' || mv.id === 'v-10' || /luar wilayah/i.test(mv.name)) return;
        const isOfficial = list.some(
          (o) => o.name.toLowerCase() === mv.name.toLowerCase()
        );
        if (!isOfficial) {
          list.push({
            id: mv.id,
            name: mv.name,
            officeName: mv.officeName || `Kantor ${mv.name}`,
            type: (mv.type === 'Kelurahan' ? 'Kelurahan' : 'Desa') as 'Kelurahan' | 'Desa',
            coords: isValidCoordinatePair(mv.coordinates)
              ? [Number(mv.coordinates[0]), Number(mv.coordinates[1])]
              : [-3.9980, 119.8200],
            googleMapsUrl:
              mv.googleMapsUrl ||
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                mv.name + ', Tellulimpoe, Sidenreng Rappang'
              )}`,
            address: `Wilayah Kerja ${mv.name}, Kec. Tellu Limpoe`,
            isAdditional: true,
            population: mv.population,
            areaKm2: mv.areaKm2,
            headOfVillage: mv.headOfVillage,
            phone: mv.phone,
            sourceUnitId: mv.sourceUnitId || 'pkm-amparita',
            sourceUnitName: mv.sourceUnitName || 'UPT Puskesmas Amparita',
          });
        }
      });

      return { allMapOffices: list, unmappedVillagesCount: 0 };
    }

    // Mode Semua Unit (Kabupaten Sidenreng Rappang) atau Puskesmas lain / RS / Lab:
    // HANYA plot koordinat riil dari masterVillages — tanpa preset Tellulimpo E
    const list: ExtendedOffice[] = [];
    let unmapped = 0;

    masterVillages.forEach((mv) => {
      if (mv.type === 'Luar Wilayah' || mv.id === 'v-10' || /luar wilayah/i.test(mv.name)) return;
      if (!isValidCoordinatePair(mv.coordinates)) {
        unmapped += 1;
        return;
      }
      const lat = Number(mv.coordinates[0]);
      const lng = Number(mv.coordinates[1]);
      const unitLabel = mv.sourceUnitName || currentUser?.unit || 'Unit Kesehatan';
      const areaLabel = isCountyAggregateMode
        ? `${unitLabel} • Kab. Sidenreng Rappang`
        : currentUser?.kecamatan
        ? `Wilayah Kerja ${mv.name}, ${formatKecamatanLabel(currentUser.kecamatan)}`
        : `Lokasi ${mv.name} • ${unitLabel}`;

      list.push({
        id: isCountyAggregateMode && mv.sourceUnitId ? `${mv.sourceUnitId}::${mv.id}` : mv.id,
        name: mv.name,
        officeName: mv.officeName || (isFacilityNonTerritorial ? mv.name : `Kantor ${mv.name}`),
        type: (mv.type === 'Kelurahan' ? 'Kelurahan' : 'Desa') as 'Kelurahan' | 'Desa',
        coords: [lat, lng],
        googleMapsUrl:
          mv.googleMapsUrl ||
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`,
        address: areaLabel,
        isAdditional: isCountyAggregateMode ? false : Boolean(mv.isCustom),
        population: mv.population,
        areaKm2: mv.areaKm2,
        headOfVillage: mv.headOfVillage,
        phone: mv.phone,
        sourceUnitId: mv.sourceUnitId,
        sourceUnitName: mv.sourceUnitName,
      });
    });

    return { allMapOffices: list, unmappedVillagesCount: unmapped };
  }, [masterVillages, isAmparitaUnit, isCountyAggregateMode, isFacilityNonTerritorial, currentUser?.unit, currentUser?.kecamatan]);

  const additionalOffices = useMemo(() => {
    return allMapOffices.filter((o) => o.isAdditional);
  }, [allMapOffices]);

  const activeUnitCount = useMemo(() => {
    if (!isCountyAggregateMode) return 1;
    const units = new Set(
      allMapOffices.map((o) => o.sourceUnitId || o.sourceUnitName).filter(Boolean)
    );
    return units.size;
  }, [allMapOffices, isCountyAggregateMode]);

  const officesByUnit = useMemo(() => {
    const groups: { unitId: string; unitName: string; items: typeof allMapOffices }[] = [];
    const map = new globalThis.Map<string, typeof allMapOffices>();
    const names = new globalThis.Map<string, string>();
    allMapOffices.forEach((off) => {
      const uid = off.sourceUnitId || 'unit';
      const uname = off.sourceUnitName || currentUser?.unit || 'Unit Kerja';
      if (!map.has(uid)) {
        map.set(uid, []);
        names.set(uid, uname);
      }
      map.get(uid)!.push(off);
    });
    map.forEach((items, unitId) => {
      groups.push({ unitId, unitName: names.get(unitId) || unitId, items });
    });
    return groups;
  }, [allMapOffices, currentUser?.unit]);

  const countCasesForOffice = (off: { name: string; sourceUnitId?: string }): number => {
    const targetNorm = normalizeVillageKey(off.name);
    return scopedCases.filter((c) => {
      if (isCountyAggregateMode && off.sourceUnitId) {
        return (
          c.sourceUnitId === off.sourceUnitId &&
          normalizeVillageKey(c.village) === targetNorm
        );
      }
      return normalizeVillageKey(c.village) === targetNorm;
    }).length;
  };

  const officesBoundsKey = useMemo(
    () => allMapOffices.map((o) => `${o.id}:${o.coords[0].toFixed(5)},${o.coords[1].toFixed(5)}`).join('|'),
    [allMapOffices]
  );

  const camatStorageKey = getScopedCamatCoordsKey(currentUser?.puskesmasId);

  const readSavedCamatCoords = (key: string): [number, number] => {
    try {
      const oldSaved = localStorage.getItem('tellulimpoe_camat_office_coords');
      if (oldSaved) {
        localStorage.removeItem('tellulimpoe_camat_office_coords');
      }
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 2) {
          if (Math.abs(parsed[0] - (-3.983812)) < 0.005) {
            localStorage.setItem(key, JSON.stringify(DEFAULT_KANTOR_CAMAT_COORDS));
            return DEFAULT_KANTOR_CAMAT_COORDS;
          }
          return [parsed[0], parsed[1]];
        }
      }
    } catch {
      // fallback
    }
    return DEFAULT_KANTOR_CAMAT_COORDS;
  };

  // Titik koordinat Kantor Camat yang dapat dikalibrasi (tersimpan terpisah per unit)
  const [camatCoords, setCamatCoords] = useState<[number, number]>(() => readSavedCamatCoords(camatStorageKey));

  useEffect(() => {
    setCamatCoords(readSavedCamatCoords(camatStorageKey));
  }, [camatStorageKey]);

  const [isCalibrating, setIsCalibrating] = useState<boolean>(false);
  const [showLayersMenu, setShowLayersMenu] = useState<boolean>(false);
  const layersMenuRef = useRef<HTMLDivElement>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!showLayersMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (layersMenuRef.current && !layersMenuRef.current.contains(e.target as Node)) {
        setShowLayersMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowLayersMenu(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showLayersMenu]);

  // Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: isAmparitaUnit ? DEFAULT_KANTOR_CAMAT_COORDS : SIDRAP_CENTER_COORDS,
      zoom: isAmparitaUnit ? 12 : 10,
      minZoom: 5,
      maxZoom: 19,
      zoomControl: false,
    });

    // Pane khusus agar urutan lapisan selalu deterministik: Masking < Warna Kecamatan < Garis Batas < Label < Pin Kasus
    const maskPane = map.createPane('sidrapMaskPane');
    maskPane.style.zIndex = '340';
    maskPane.style.pointerEvents = 'none';

    const districtPane = map.createPane('sidrapDistrictPane');
    districtPane.style.zIndex = '355';

    const desaPane = map.createPane('sidrapDesaPane');
    desaPane.style.zIndex = '358';

    const borderPane = map.createPane('sidrapBorderPane');
    borderPane.style.zIndex = '365';
    borderPane.style.pointerEvents = 'none';

    const labelPane = map.createPane('sidrapLabelPane');
    labelPane.style.zIndex = '375';
    labelPane.style.pointerEvents = 'none';

    L.control.zoom({ position: 'topright' }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    maskLayerRef.current = L.layerGroup().addTo(map);
    districtsLayerRef.current = L.layerGroup().addTo(map);
    desaLayerRef.current = L.layerGroup().addTo(map);
    markersLayerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Handler klik peta saat mode kalibrasi aktif
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (!isCalibrating || !isAmparitaUnit) return;
      const newCoords: [number, number] = [e.latlng.lat, e.latlng.lng];
      setCamatCoords(newCoords);
      localStorage.setItem(camatStorageKey, JSON.stringify(newCoords));
      setSaveSuccessMsg('Titik Kantor Camat dipindahkan!');
      setTimeout(() => setSaveSuccessMsg(null), 3000);
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
    };
  }, [isCalibrating, isAmparitaUnit, camatStorageKey]);

  // Sesuaikan kamera peta otomatis & kunci area kerja sesuai mode unit aktif
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const flatActivePts = activeUnitFocusRings.flat();
    const activeBounds = L.latLngBounds(flatActivePts);

    if (showOuterMask) {
      map.setMaxBounds(activeBounds.pad(isCountyMaskMode ? 0.35 : 0.55));
      map.setMinZoom(isCountyMaskMode ? 9 : 10);
    } else {
      map.setMaxBounds(L.latLngBounds([-85, -180], [85, 180]));
      map.setMinZoom(5);
    }

    if (!isCountyMaskMode && (isCustomUnitBoundary || filteredByUnitVillages || matchedDistrict)) {
      const targetBounds = L.latLngBounds(activeUnitFocusRings.flat());
      allMapOffices.forEach((o) => targetBounds.extend(o.coords));
      map.fitBounds(targetBounds, {
        padding: [36, 36],
        maxZoom: isCustomUnitBoundary || filteredByUnitVillages ? 14 : 13,
        animate: false,
      });
      return;
    }

    // Mode Kabupaten (Dinkes / RS / Lab / Fallback)
    if (isCountyAggregateMode || isFacilityNonTerritorial) {
      map.fitBounds(activeBounds, {
        padding: [28, 28],
        maxZoom: 11,
        animate: false,
      });
      return;
    }

    const validCoords = allMapOffices.map((o) => o.coords);
    if (validCoords.length >= 2) {
      const bounds = L.latLngBounds(validCoords);
      map.fitBounds(bounds, {
        padding: [45, 45],
        maxZoom: 14,
        animate: false,
      });
    } else if (validCoords.length === 1) {
      map.setView(validCoords[0], 13, { animate: false });
    } else {
      map.fitBounds(activeBounds, { padding: [28, 28], maxZoom: 11, animate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.puskesmasId, isCountyMaskMode, isCountyAggregateMode, isFacilityNonTerritorial, matchedDistrict?.id, officesBoundsKey, showOuterMask, isUsingOfficialKabupaten, isUsingOfficialKecamatan, unitFocusSignature]);

  // Update Basemap Tiles saat opsi berubah
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const scopeLabel = isCountyAggregateMode
      ? 'Kabupaten Sidenreng Rappang'
      : isAmparitaUnit
      ? 'Tellulimpo E'
      : currentUser?.unit || 'Wilayah Kerja';

    let tileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    let attribution = `&copy; Esri &bull; Citra Satelit ${scopeLabel}`;
    let maxZoom = 19;

    if (basemapType === 'streets') {
      tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      attribution = `&copy; OpenStreetMap kontributor | ${scopeLabel}`;
      maxZoom = 19;
    } else if (basemapType === 'terrain') {
      tileUrl =
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
      attribution = '&copy; Esri Topo / USGS &bull; Peta Medan & Relief Kontur';
      maxZoom = 18;
    } else if (basemapType === 'positron') {
      tileUrl = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png';
      attribution = '&copy; CartoDB Positron &bull; Peta Terang Minimalis';
      maxZoom = 19;
    } else if (basemapType === 'dark') {
      tileUrl = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png';
      attribution = '&copy; CartoDB Dark Matter &bull; Peta Gelap';
      maxZoom = 19;
    }

    tileLayerRef.current = L.tileLayer(tileUrl, { attribution, maxZoom }).addTo(map);
  }, [basemapType, isCountyAggregateMode, isAmparitaUnit, currentUser?.unit]);

  // Render Lapisan Masking Luar + Batas Kabupaten / Kecamatan (GeoJSON resmi bila tersedia, atau GADM 4.1 bawaan)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !maskLayerRef.current || !districtsLayerRef.current) return;

    maskLayerRef.current.clearLayers();
    districtsLayerRef.current.clearLayers();
    if (boundaryPolygonRef.current) {
      map.removeLayer(boundaryPolygonRef.current);
      boundaryPolygonRef.current = null;
    }

    const activeRings = activeUnitFocusRings;

    // 1. Masking terbalik: meredupkan wilayah di luar Kabupaten Sidrap (Dinkes/RS/Lab) atau di luar Kecamatan unit (Puskesmas)
    if (showOuterMask) {
      const maskPolygon = L.polygon([WORLD_MASK_RING, ...activeRings], {
        pane: 'sidrapMaskPane',
        stroke: false,
        fillColor: '#0f172a',
        fillOpacity: isCountyMaskMode ? 0.72 : 0.76,
        interactive: false,
      });
      maskLayerRef.current.addLayer(maskPolygon);
    }

    // 2. Mode Kabupaten (Admin Utama Dinkes, RS, Lab, Klinik, atau fallback unit tanpa kec. spesifik)
    if (isCountyMaskMode) {
      if (showDistrictColors) {
        effectiveDistrictBoundaries.forEach((dist) => {
          const poly = L.polygon(dist.rings, {
            pane: 'sidrapDistrictPane',
            color: dist.color,
            weight: 1.8,
            dashArray: '5, 4',
            fillColor: dist.color,
            fillOpacity: showDesaLayer && desaFeatures.length > 0 ? 0.05 : 0.14,
            interactive: !(showDesaLayer && desaFeatures.length > 0),
          });
          poly.bindTooltip(
            `<div style="font-family: sans-serif; font-size: 11px; font-weight: 800; color: #0f172a; background: rgba(255,255,255,0.96); padding: 3px 8px; border-radius: 6px; border: 1.5px solid ${dist.color}; box-shadow: 0 2px 6px rgba(0,0,0,0.2);">${escapeHtml(formatKecamatanLabel(dist.name))}</div>`,
            { sticky: true }
          );
          if (!(showDesaLayer && desaFeatures.length > 0)) {
            poly.on('mouseover', () => {
              poly.setStyle({ fillOpacity: 0.30, weight: 2.8 });
            });
            poly.on('mouseout', () => {
              poly.setStyle({ fillOpacity: 0.14, weight: 1.8 });
            });
          }
          districtsLayerRef.current!.addLayer(poly);

          const labelIcon = L.divIcon({
            html: `<div style="transform: translate(-50%, -50%); white-space: nowrap; font-family: sans-serif; font-size: 9.5px; font-weight: 800; color: #ffffff; background: rgba(15,23,42,0.72); border: 1px solid ${dist.color}; padding: 1.5px 5.5px; border-radius: 999px; box-shadow: 0 1px 4px rgba(0,0,0,0.45); letter-spacing: 0.01em;">${escapeHtml(dist.name)}</div>`,
            className: `sidrap-district-label-${dist.id}`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          });
          const labelMarker = L.marker(dist.center, {
            pane: 'sidrapLabelPane',
            icon: labelIcon,
            interactive: false,
          });
          districtsLayerRef.current!.addLayer(labelMarker);
        });
      }

      // Garis batas luar resmi Kabupaten Sidenreng Rappang
      const halo = L.polygon(effectiveKabupatenRings, {
        pane: 'sidrapBorderPane',
        color: '#ffffff',
        weight: 5,
        opacity: 0.55,
        fill: false,
        interactive: false,
      });
      const outerBorder = L.polygon(effectiveKabupatenRings, {
        pane: 'sidrapBorderPane',
        color: '#14b8a6',
        weight: 2.8,
        fill: false,
        interactive: false,
      });
      maskLayerRef.current.addLayer(halo);
      maskLayerRef.current.addLayer(outerBorder);
      boundaryPolygonRef.current = outerBorder;
      return;
    }

    // 3. Mode Puskesmas / Wilayah Kerja Unit (hanya tampilkan garis kecamatan utuh bila unit belum terpotong per-desa)
    if (matchedDistrict && !isCustomUnitBoundary && !filteredByUnitVillages && (showBoundary || showDistrictColors)) {
      const borderColor = matchedDistrict.color || '#0ea5e9';
      if (showDistrictColors) {
        const fillPoly = L.polygon(matchedDistrict.rings, {
          pane: 'sidrapDistrictPane',
          color: borderColor,
          weight: 0,
          fillColor: borderColor,
          fillOpacity: showDesaLayer && desaFeatures.length > 0 ? 0.03 : 0.09,
          interactive: false,
        });
        districtsLayerRef.current.addLayer(fillPoly);
      }

      const halo = L.polygon(matchedDistrict.rings, {
        pane: 'sidrapBorderPane',
        color: '#ffffff',
        weight: 6,
        opacity: 0.6,
        fill: false,
        interactive: false,
      });
      const polygon = L.polygon(matchedDistrict.rings, {
        pane: 'sidrapBorderPane',
        color: borderColor,
        weight: 3.2,
        dashArray: showBoundary ? undefined : '6, 5',
        fill: false,
        interactive: !(showDesaLayer && desaFeatures.length > 0),
      });
      polygon.bindTooltip(
        `<div style="font-family: sans-serif; font-size: 11px; font-weight: 800; color: #0f172a; background: rgba(255,255,255,0.96); padding: 4px 8px; border-radius: 6px; border: 1.5px solid ${borderColor}; box-shadow: 0 2px 6px rgba(0,0,0,0.2);">🏛️ Wilayah Kerja: ${escapeHtml(formatKecamatanLabel(matchedDistrict.name))}${isAmparitaUnit ? ' (103,19 km²)' : ''}</div>`,
        { sticky: true }
      );
      maskLayerRef.current.addLayer(halo);
      districtsLayerRef.current.addLayer(polygon);
      boundaryPolygonRef.current = polygon;
    } else if (!isCountyMaskMode && (isCustomUnitBoundary || filteredByUnitVillages) && activeUnitFocusRings.length > 0) {
      // Beri garis luar bercahaya di sekeliling poligon wilayah kerja unit (mis. tepat 3 kelurahan Puskesmas Manisa)
      const halo = L.polygon(activeUnitFocusRings, {
        pane: 'sidrapBorderPane',
        color: '#ffffff',
        weight: 4.5,
        opacity: 0.65,
        fill: false,
        interactive: false,
      });
      const border = L.polygon(activeUnitFocusRings, {
        pane: 'sidrapBorderPane',
        color: '#0ea5e9',
        weight: 2.4,
        fill: false,
        interactive: false,
      });
      maskLayerRef.current.addLayer(halo);
      districtsLayerRef.current.addLayer(border);
      boundaryPolygonRef.current = border;
    }
  }, [showOuterMask, showDistrictColors, showBoundary, showDesaLayer, desaFeatures.length, isCountyMaskMode, isCustomUnitBoundary, filteredByUnitVillages, activeUnitFocusRings, effectiveKabupatenRings, effectiveDistrictBoundaries, matchedDistrict, isAmparitaUnit]);

  // Render Lapisan Desa/Kelurahan Resmi (atau poligon khusus unit) dengan Pewarnaan Otomatis Jumlah Kasus SKDR
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !desaLayerRef.current) return;

    desaLayerRef.current.clearLayers();
    if (!showDesaLayer || desaFeatures.length === 0) return;

    // Hitung kasus per desa yang sudah dinormalisasi
    const caseCounts = new globalThis.Map<string, number>();
    scopedCases.forEach((c) => {
      const key = normalizeVillageKey(c.village);
      if (!key) return;
      caseCounts.set(key, (caseCounts.get(key) || 0) + 1);
    });

    desaFeatures.forEach((desa) => {

      const normDesa = normalizeVillageKey(desa.name);
      const count = caseCounts.get(normDesa) || 0;
      const color =
        count >= 5 ? '#ef4444' : count >= 3 ? '#f97316' : count >= 1 ? '#f59e0b' : '#10b981';
      const baseOpacity =
        count >= 5 ? 0.44 : count >= 3 ? 0.35 : count >= 1 ? 0.25 : 0.11;

      const poly = L.polygon(desa.rings, {
        pane: 'sidrapDesaPane',
        color,
        weight: 1.25,
        fillColor: color,
        fillOpacity: baseOpacity,
      });

      const statusText =
        count >= 5 ? 'Tinggi' : count >= 3 ? 'Siaga' : count >= 1 ? 'Waspada' : 'Aman (0)';
      poly.bindTooltip(
        `<div style="font-family: sans-serif; font-size: 11px; line-height: 1.35; color: #0f172a; background: rgba(255,255,255,0.97); padding: 4px 8px; border-radius: 7px; border: 1.5px solid ${color}; box-shadow: 0 2px 8px rgba(0,0,0,0.22);">
          <div style="font-weight: 800;">${escapeHtml(desa.name)}</div>
          ${desa.districtName ? `<div style="font-size: 10px; color: #64748b;">${escapeHtml(formatKecamatanLabel(desa.districtName))}</div>` : ''}
          <div style="margin-top: 2px; font-weight: 700; color: ${color};">${count} Kasus • ${statusText}</div>
        </div>`,
        { sticky: true }
      );
      poly.on('mouseover', () => {
        poly.setStyle({ fillOpacity: Math.min(0.62, baseOpacity + 0.18), weight: 2.4 });
      });
      poly.on('mouseout', () => {
        poly.setStyle({ fillOpacity: baseOpacity, weight: 1.25 });
      });
      poly.on('click', () => {
        if (onViewCaseTable) {
          onViewCaseTable({ village: desa.name });
        } else if (onSelectVillage) {
          onSelectVillage(desa.name);
        }
      });

      desaLayerRef.current!.addLayer(poly);
    });
  }, [showDesaLayer, desaFeatures, scopedCases, isCountyMaskMode, matchedDistrict, onViewCaseTable, onSelectVillage]);

  // Render Penanda Kantor Camat & Tanda Batas 4 Sisi Kardinal
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !markersLayerGroupRef.current) return;

    markersLayerGroupRef.current.clearLayers();
    camatMarkerRef.current = null;

    if (!showMarkers) return;

    // Semua unit menampilkan titik kantor desa/kelurahan secara seragam tanpa pin Kantor Camat/kardinal yang menutupi label wilayah.

    // 3. Tanda Titik Lokasi / Kantor Desa & Kelurahan (semua mode)
    villageMarkersRef.current = {};
    if (!isAmparitaUnit || showVillageOffices || showAdditionalVillages) {
      allMapOffices.forEach((off) => {
        const isKel = off.type === 'Kelurahan';
        const isAdd = off.isAdditional;

        if (isAmparitaUnit) {
          if (isAdd && !showAdditionalVillages) return;
          if (!isAdd && !showVillageOffices) return;
        }

        const badgeBorder = isCountyAggregateMode
          ? getUnitAccentColor(off.sourceUnitId)
          : isAdd
          ? '#7c3aed'
          : isKel
          ? '#0284c7'
          : '#059669';
        const badgeBg = isAdd ? '#faf5ff' : '#ffffff';
        const iconSymbol = isAdd ? '⭐' : isFacilityNonTerritorial ? '📍' : isKel ? '🏢' : '🏡';
        const shortLabel = isKel
          ? `Kel. ${off.name.replace(/^Kelurahan\s+/i, '')}`
          : /^Desa\s+/i.test(off.name)
          ? `Desa ${off.name.replace(/^Desa\s+/i, '')}`
          : off.name;

        const casesCount = countCasesForOffice(off);
        const safeShortLabel = escapeHtml(shortLabel);
        const safeOfficeName = escapeHtml(off.officeName);
        const safeAddress = escapeHtml(off.address);
        const safeUnitName = escapeHtml(off.sourceUnitName || currentUser?.unit || '');
        const safeSubtitle = isCountyAggregateMode
          ? `${safeUnitName} &bull; ${escapeHtml(off.type)}`
          : isAmparitaUnit
          ? `${isAdd ? '⭐ Desa Tambahan &bull; ' : ''}${escapeHtml(off.type)} &bull; Kec. Tellu Limpoe`
          : isFacilityNonTerritorial
          ? `Titik Domisili Pasien / Sampel &bull; ${safeUnitName}`
          : `${isAdd ? '⭐ Tambahan &bull; ' : ''}${escapeHtml(off.type)} &bull; ${safeUnitName}`;

        const officeMarkerHtml = `
          <div style="position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; transform: translate(-50%, -100%); cursor: pointer;">
            <div style="
              background: ${badgeBg};
              color: #0f172a;
              border: 2px solid ${badgeBorder};
              border-radius: 8px;
              padding: 2.5px 7px;
              font-size: 10px;
              font-weight: 800;
              white-space: nowrap;
              box-shadow: 0 2px 7px rgba(0, 0, 0, 0.22);
              display: flex;
              align-items: center;
              gap: 4px;
            ">
              <span style="font-size: 11px;">${iconSymbol}</span>
              <span>${safeShortLabel}</span>
              ${casesCount > 0 ? `<span style="font-size: 8.5px; background: #dc2626; color: #fff; padding: 0.5px 4px; border-radius: 999px; font-weight: 900;">${casesCount}</span>` : ''}
              ${isAmparitaUnit && isAdd ? '<span style="font-size: 8.5px; background: #7c3aed; color: #fff; padding: 0.5px 4px; border-radius: 4px; font-weight: 900;">TAMBAHAN</span>' : ''}
            </div>
            <div style="
              width: 0; 
              height: 0; 
              border-left: 5px solid transparent;
              border-right: 5px solid transparent;
              border-top: 7px solid ${badgeBorder};
            "></div>
          </div>
        `;

        const officeIcon = L.divIcon({
          html: officeMarkerHtml,
          className: `custom-office-marker-${off.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const officeMarker = L.marker(off.coords, { icon: officeIcon }).addTo(
          markersLayerGroupRef.current!
        );

        const safeGoogleMapsUrl = /^https?:\/\//i.test(off.googleMapsUrl)
          ? off.googleMapsUrl
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${off.coords[0]},${off.coords[1]}`)}`;

        officeMarker.bindPopup(`
          <div style="font-family: sans-serif; font-size: 12px; line-height: 1.45; min-width: 260px; padding: 2px;">
            <div style="display: flex; align-items: center; gap: 7px; margin-bottom: 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
              <span style="font-size: 22px;">${iconSymbol}</span>
              <div>
                <div style="font-weight: 900; color: #0f172a; font-size: 13.5px;">${safeOfficeName}</div>
                <div style="font-size: 10px; color: ${badgeBorder}; font-weight: 700;">
                  ${safeSubtitle}
                </div>
              </div>
            </div>
            
            <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 9px; margin-bottom: 7px; font-size: 11px;">
              ${isCountyAggregateMode && off.sourceUnitName ? `<div style="margin-bottom: 4px;"><span style="color: #64748b; font-weight: 600;">Asal Unit:</span> <strong style="color: ${badgeBorder};">${safeUnitName}</strong></div>` : ''}
              ${isAmparitaUnit && isAdd ? '<div style="margin-bottom: 4px; font-weight: 800; color: #6d28d9; font-size: 10.5px;">✨ Desa Tambahan Terintegrasi di Wilayah Kerja</div>' : ''}
              <div style="margin-bottom: 3px;">
                <span style="color: #64748b; font-weight: 600;">Lokasi / Alamat:</span>
                <strong style="color: #0f172a; display: block;">${safeAddress}</strong>
              </div>
              <div style="margin-bottom: 3px;">
                <span style="color: #64748b; font-weight: 600;">Koordinat Presisi:</span>
                <code style="color: #0f172a; font-family: monospace; display: block; font-weight: 700;">${off.coords[0].toFixed(6)}, ${off.coords[1].toFixed(6)}</code>
              </div>
              ${off.population ? `<div style="margin-bottom: 3px;"><span style="color: #64748b; font-weight: 600;">Jumlah Penduduk:</span> <strong>${Number(off.population).toLocaleString('id-ID')} Jiwa</strong></div>` : ''}
              <div>
                <span style="color: #64748b; font-weight: 600;">Kasus SKDR Terdata:</span>
                <strong style="color: ${casesCount > 0 ? '#b91c1c' : '#15803d'}; font-size: 11px;"> ${casesCount} Kasus</strong>
              </div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 4px;">
              <a 
                href="${safeGoogleMapsUrl}" 
                target="_blank" 
                rel="noopener noreferrer"
                style="
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  gap: 5px;
                  background-color: ${badgeBorder};
                  color: #ffffff;
                  padding: 6px 9px;
                  border-radius: 6px;
                  font-size: 11px;
                  font-weight: 800;
                  text-decoration: none;
                  box-shadow: 0 1px 3px rgba(0,0,0,0.15);
                "
              >
                <span>Buka Titik di Google Maps</span>
                <span>↗</span>
              </a>
            </div>
          </div>
        `);

        villageMarkersRef.current[off.id] = officeMarker;
      });
    }
  }, [showMarkers, showVillageOffices, showAdditionalVillages, camatCoords, isCalibrating, scopedCases, allMapOffices, isAmparitaUnit, isCountyAggregateMode, isFacilityNonTerritorial, currentUser?.unit]);

  // Listener tombol Esc dan resize map saat fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen) {
        setIsFullScreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullScreen]);

  useEffect(() => {
    const timer1 = setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 100);
    const timer2 = setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 350);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [isFullScreen, mapViewMode]);

  // Tombol Reset / Pusatkan ke Batas Wilayah Kecamatan (Amparita) atau Auto-Fit seluruh koordinat (unit lain / kabupaten)
  const handleFitKecamatanBoundary = () => {
    if (mapViewMode === 'grafis' && isAmparitaUnit) {
      setGrafisZoom(1);
      setSelectedGrafisPinId(null);
      return;
    }
    const map = mapInstanceRef.current;
    if (!map) return;
    if (!isCountyMaskMode && (isCustomUnitBoundary || filteredByUnitVillages || matchedDistrict)) {
      const targetBounds = L.latLngBounds(activeUnitFocusRings.flat());
      allMapOffices.forEach((o) => targetBounds.extend(o.coords));
      map.fitBounds(targetBounds, {
        padding: [32, 32],
        maxZoom: isCustomUnitBoundary || filteredByUnitVillages ? 14 : 13,
        animate: true,
      });
      return;
    }
    if (isCountyAggregateMode || isFacilityNonTerritorial) {
      map.fitBounds(L.latLngBounds(effectiveKabupatenRings.flat()), {
        padding: [28, 28],
        maxZoom: 11,
        animate: true,
      });
      return;
    }
    const coords = allMapOffices.map((o) => o.coords);
    if (coords.length >= 2) {
      map.fitBounds(L.latLngBounds(coords), {
        padding: [45, 45],
        maxZoom: 14,
        animate: true,
      });
    } else if (coords.length === 1) {
      map.flyTo(coords[0], 13, { animate: true, duration: 1.0 });
    } else {
      map.fitBounds(L.latLngBounds(effectiveKabupatenRings.flat()), { padding: [28, 28], maxZoom: 11, animate: true });
    }
  };

  // Tombol Fokus ke Kabupaten Sidenreng Rappang (untuk mode non-Amparita)
  const handleCenterSidrap = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.fitBounds(L.latLngBounds(effectiveKabupatenRings.flat()), { padding: [28, 28], maxZoom: 11, animate: true });
  };

  // Tombol Fokus Langsung ke Kantor Camat (khusus Amparita)
  const handleFocusCamatOffice = () => {
    if (!isAmparitaUnit) {
      handleFitKecamatanBoundary();
      return;
    }
    if (mapViewMode === 'grafis') {
      setSelectedGrafisVillage(null);
      setSelectedGrafisPinId('camat');
    } else {
      const map = mapInstanceRef.current;
      if (!map) return;
      map.flyTo(camatCoords, 16, { animate: true, duration: 1.2 });
      setTimeout(() => {
        camatMarkerRef.current?.openPopup();
      }, 1250);
    }
  };

  // Tombol Fokus ke Kantor Desa / Kelurahan Tertentu
  const handleFocusOffice = (coords: [number, number], officeId?: string, villageName?: string) => {
    if (villageName && onSelectVillage) {
      onSelectVillage(villageName);
    }
    if (mapViewMode === 'grafis' && isAmparitaUnit) {
      if (villageName) {
        setSelectedGrafisVillage(villageName);
      }
      if (officeId) {
        setSelectedGrafisPinId(officeId);
      }
    } else {
      if (mapViewMode !== 'gis') {
        setMapViewMode('gis');
      }
      const map = mapInstanceRef.current;
      if (!map) return;
      setTimeout(() => {
        map.invalidateSize();
        map.flyTo(coords, isCountyAggregateMode ? 14 : 16, { animate: true, duration: 1.1 });
        if (officeId && villageMarkersRef.current[officeId]) {
          setTimeout(() => {
            villageMarkersRef.current[officeId]?.openPopup();
          }, 1150);
        }
      }, mapViewMode === 'gis' ? 0 : 120);
    }
  };

  // Reset Titik Camat ke Titik Google Maps Resmi
  const handleResetCamatCoords = () => {
    setCamatCoords(DEFAULT_KANTOR_CAMAT_COORDS);
    localStorage.removeItem(camatStorageKey);
    localStorage.removeItem('tellulimpoe_camat_office_coords');
    setSaveSuccessMsg('Titik dikembalikan ke posisi Google Maps resmi (-4.000542, 119.811029)');
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  // Upload & hapus peta administrasi kustom per unit (khusus non-Amparita & non-kabupaten)
  const handleUploadUnitCustomMap = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUnitMapUploadError('Pilih file gambar (JPG, PNG, atau WebP).');
      e.target.value = '';
      return;
    }
    if (file.size > 3.5 * 1024 * 1024) {
      setUnitMapUploadError('Ukuran file maksimal 3,5 MB agar penyimpanan peramban tetap stabil.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) return;
      try {
        localStorage.setItem(unitAdminMapKey, result);
        setUnitCustomMapImage(result);
        setUnitMapUploadError(null);
        setSaveSuccessMsg('Peta administrasi unit tersimpan di peramban ini.');
        setTimeout(() => setSaveSuccessMsg(null), 3000);
      } catch {
        setUnitMapUploadError('Ruang penyimpanan peramban penuh. Gunakan gambar berukuran lebih kecil.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveUnitCustomMap = () => {
    try {
      localStorage.removeItem(unitAdminMapKey);
    } catch {
      // ignore
    }
    setUnitCustomMapImage(null);
    setUnitMapUploadError(null);
    setSaveSuccessMsg('Peta administrasi kustom unit telah dihapus.');
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  return (
    <div
      ref={wrapperRef}
      className={
        isFullScreen
          ? 'fixed inset-0 z-[9999] bg-slate-950/95 backdrop-blur-md p-2 sm:p-4 flex flex-col w-screen h-screen overflow-hidden'
          : 'bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex flex-col relative'
      }
    >
      {/* Header Panel Peta */}
      <div
        className={`p-3 sm:p-4 border-b flex flex-col gap-3 ${
          isFullScreen
            ? 'bg-slate-900 border-slate-800 text-white rounded-t-xl'
            : 'bg-slate-50/70 border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-800 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
              <Compass className="w-5 h-5 text-teal-200" />
            </div>
            <div>
              <h3
                className={`text-base font-black flex items-center flex-wrap gap-2 ${
                  isFullScreen ? 'text-white' : 'text-slate-900'
                }`}
              >
                <span>
                  {isCountyAggregateMode
                    ? 'Peta Sebaran Kabupaten Sidenreng Rappang (Semua Unit)'
                    : isFacilityNonTerritorial
                    ? `Peta Sebaran Domisili Pasien / Sampel — ${currentUser?.unit || 'Fasilitas Kesehatan'}`
                    : `Peta Sebaran Wilayah Kerja ${
                        currentUser?.kecamatan
                          ? formatKecamatanLabel(currentUser.kecamatan)
                          : currentUser?.unit || 'Puskesmas'
                      }`}
                </span>
                {isCountyAggregateMode && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 border border-teal-300">
                    {activeUnitCount} Unit Terpetakan
                  </span>
                )}
                {isFacilityNonTerritorial && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300">
                    Mode Domisili Non-Wilayah
                  </span>
                )}
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{allMapOffices.length} Titik Koordinat</span>
                </span>
                {isFullScreen && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-900 text-teal-200 border border-teal-700">
                    Layar Penuh
                  </span>
                )}
              </h3>
              <p className={`text-xs mt-0.5 ${isFullScreen ? 'text-slate-400' : 'text-slate-500'}`}>
                {isCountyAggregateMode
                  ? 'Peta GIS Kabupaten Sidenreng Rappang seragam untuk Dinas Kesehatan — menampilkan titik koordinat riil seluruh unit.'
                  : isFacilityNonTerritorial
                  ? 'Unit RS/Laboratorium/Klinik tidak memiliki batas kecamatan tetap — titik dipetakan berdasarkan koordinat domisili pasien/sampel yang diinput.'
                  : 'Peta GIS seragam mengikuti batas resmi dan titik koordinat wilayah kerja unit Anda.'}
              </p>
            </div>
          </div>

        </div>

        {/* Bilah Kontrol & Alat Navigasi Peta (1 baris ringkas) */}
        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 text-xs pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
          <button
            type="button"
            onClick={handleFitKecamatanBoundary}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
              isFullScreen
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
            title="Pusatkan tampilan ke seluruh batas atau titik wilayah kerja"
          >
            <Crosshair className="w-3.5 h-3.5 text-teal-700" />
            <span>Pusatkan Batas</span>
          </button>

          <button
            type="button"
            onClick={handleCenterSidrap}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isFullScreen
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
            title="Pusatkan peta ke Kabupaten Sidenreng Rappang"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pusatkan Sidrap</span>
          </button>

          {/* Dropdown Pintas Lompat ke Seluruh Kantor / Wilayah Kerja */}
          <div className="relative inline-flex items-center">
            <select
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                if (val === 'camat') {
                  handleFocusCamatOffice();
                } else if (val === 'manage') {
                  onOpenVillageManagement?.();
                } else {
                  const found = allMapOffices.find((v) => v.id === val);
                  if (found) {
                    handleFocusOffice(found.coords, found.id, found.name);
                  }
                }
                e.target.value = '';
              }}
              defaultValue=""
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer shadow-2xs max-w-[230px] ${
                isFullScreen
                  ? 'bg-slate-800 border-slate-700 text-teal-300 hover:bg-slate-700'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
              title="Pilih titik lokasi untuk memperbesar langsung di peta"
            >
              <option value="" disabled>
                {isCountyAggregateMode ? 'Lompat ke Titik Unit...' : 'Lompat ke Wilayah Kerja...'}
              </option>
              {isCountyAggregateMode &&
                officesByUnit.map((group) => (
                  <optgroup key={group.unitId} label={`--- ${group.unitName} (${group.items.length}) ---`}>
                    {group.items.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              {!isCountyAggregateMode && allMapOffices.length > 0 && (
                <optgroup label={`--- ${allMapOffices.length} Titik Koordinat Aktif ---`}>
                  {allMapOffices.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {onOpenVillageManagement && (
                <optgroup label="--- Manajemen Wilayah ---">
                  <option value="manage">
                    {isCountyAggregateMode ? 'Lihat Daftar Wilayah Semua Unit...' : 'Kelola / Tambah Wilayah Kerja...'}
                  </option>
                </optgroup>
              )}
            </select>
          </div>

          {/* Opsi Basemap (saat mode GIS aktif) */}
          {mapViewMode === 'gis' && (
            <div
              className={`inline-flex rounded-lg border p-0.5 shadow-2xs ${
                isFullScreen ? 'border-slate-700 bg-slate-800' : 'border-slate-300 bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => setBasemapType('satellite')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  basemapType === 'satellite'
                    ? 'bg-teal-800 text-white shadow-2xs'
                    : isFullScreen
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Citra Satelit Beresolusi Tinggi"
              >
                <Radio className="w-3 h-3 text-cyan-400" />
                <span>Satelit</span>
              </button>
              <button
                type="button"
                onClick={() => setBasemapType('streets')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  basemapType === 'streets'
                    ? 'bg-teal-800 text-white shadow-2xs'
                    : isFullScreen
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Peta Jalan Standar OpenStreetMap"
              >
                <Globe className="w-3 h-3" />
                <span>Jalan</span>
              </button>
              <button
                type="button"
                onClick={() => setBasemapType('terrain')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  basemapType === 'terrain'
                    ? 'bg-teal-800 text-white shadow-2xs'
                    : isFullScreen
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Medan Topografi & Kontur Ketinggian"
              >
                <Mountain className="w-3 h-3 text-amber-400" />
                <span>Medan</span>
              </button>
            </div>
          )}

          {/* Dropdown ringkas "Lapisan" (menggabungkan semua toggle batas & titik) */}
          {mapViewMode === 'gis' && (
            <div ref={layersMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowLayersMenu((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
                  showLayersMenu
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : isFullScreen
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
                title="Atur tampilan lapisan batas wilayah & titik kantor"
              >
                <Layers className="w-3.5 h-3.5 text-teal-600" />
                <span>Lapisan</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {showLayersMenu && (
                <div
                  className={`absolute right-0 sm:left-0 sm:right-auto mt-1.5 w-60 rounded-xl shadow-lg border p-2 z-50 space-y-1 text-xs ${
                    isFullScreen
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Tampilan Peta
                  </div>

                  <label className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer ${isFullScreen ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}>
                    <span className="flex items-center gap-2 font-medium">
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      Fokus Wilayah
                    </span>
                    <input
                      type="checkbox"
                      checked={showOuterMask}
                      onChange={(e) => setShowOuterMask(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500"
                    />
                  </label>

                  <label className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer ${isFullScreen ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}>
                    <span className="flex items-center gap-2 font-medium">
                      <Layers className="w-3.5 h-3.5 text-cyan-600" />
                      Warna Batas
                    </span>
                    <input
                      type="checkbox"
                      checked={showDistrictColors}
                      onChange={(e) => setShowDistrictColors(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500"
                    />
                  </label>

                  {desaFeatures.length > 0 && (
                    <label className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer ${isFullScreen ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}>
                      <span className="flex items-center gap-2 font-medium">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        {isCustomUnitBoundary
                          ? `Batas Unit (${desaFeatures.length})`
                          : `Batas Desa (${desaFeatures.length})`}
                      </span>
                      <input
                        type="checkbox"
                        checked={showDesaLayer}
                        onChange={(e) => setShowDesaLayer(e.target.checked)}
                        className="rounded text-teal-600 focus:ring-teal-500"
                      />
                    </label>
                  )}

                  {isAmparitaUnit && (
                    <>
                      <div className="my-1 border-t border-slate-200/70 dark:border-slate-700" />
                      <label className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer ${isFullScreen ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}>
                        <span className="flex items-center gap-2 font-medium">
                          <Shield className="w-3.5 h-3.5 text-blue-600" />
                          Garis Batas Kecamatan
                        </span>
                        <input
                          type="checkbox"
                          checked={showBoundary}
                          onChange={(e) => setShowBoundary(e.target.checked)}
                          className="rounded text-teal-600 focus:ring-teal-500"
                        />
                      </label>

                      <label className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer ${isFullScreen ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}>
                        <span className="flex items-center gap-2 font-medium">
                          <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                          Titik Kantor Wilayah
                        </span>
                        <input
                          type="checkbox"
                          checked={showVillageOffices}
                          onChange={(e) => setShowVillageOffices(e.target.checked)}
                          className="rounded text-teal-600 focus:ring-teal-500"
                        />
                      </label>

                      {additionalOffices.length > 0 && (
                        <label className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer ${isFullScreen ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}>
                          <span className="flex items-center gap-2 font-medium">
                            <Star className="w-3.5 h-3.5 text-purple-600" />
                            Desa Tambahan ({additionalOffices.length})
                          </span>
                          <input
                            type="checkbox"
                            checked={showAdditionalVillages}
                            onChange={(e) => setShowAdditionalVillages(e.target.checked)}
                            className="rounded text-teal-600 focus:ring-teal-500"
                          />
                        </label>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tombol Mode Full Layar (rata kanan) */}
          <button
            type="button"
            onClick={() => setIsFullScreen((prev) => !prev)}
            className={`sm:ml-auto px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
              isFullScreen
                ? 'bg-rose-600 text-white border-rose-500 hover:bg-rose-700 ring-2 ring-rose-400/40'
                : 'bg-white hover:bg-teal-50 border-slate-300 hover:border-teal-400 text-slate-700 hover:text-teal-800'
            }`}
            title={isFullScreen ? 'Keluar Fullscreen (Esc)' : 'Mode Layar Penuh'}
          >
            {isFullScreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Keluar Full</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-teal-700" />
                <span className="hidden sm:inline">Full Layar</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Pemberitahuan saat mode kalibrasi aktif (khusus Amparita) */}
      {isAmparitaUnit && isCalibrating && mapViewMode === 'gis' && (
        <div className="bg-amber-500 text-white px-4 py-2 text-xs font-bold flex items-center justify-between shadow-xs z-30">
          <div className="flex items-center gap-2">
            <Move className="w-4 h-4 animate-bounce" />
            <span>
              Mode Pindahkan Titik Aktif: Silakan <strong>geser pin</strong> atau <strong>klik langsung pada atap bangunan Kantor Camat di peta</strong> untuk memposisikannya secara akurat!
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetCamatCoords}
              className="px-2 py-1 bg-white/20 hover:bg-white/30 text-white rounded text-[11px] flex items-center gap-1 cursor-pointer"
              title="Kembalikan ke posisi default Amparita"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Default</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCalibrating(false)}
              className="px-2.5 py-1 bg-white text-amber-900 rounded font-black text-[11px] shadow-2xs cursor-pointer flex items-center gap-1"
            >
              <Check className="w-3 h-3 text-emerald-600" />
              <span>Simpan &amp; Selesai</span>
            </button>
          </div>
        </div>
      )}

      {saveSuccessMsg && (
        <div className="bg-emerald-600 text-white px-4 py-1.5 text-xs font-bold text-center z-30 animate-fade-in">
          {saveSuccessMsg}
        </div>
      )}

      {/* KONTEN UTAMA: PETA GEOSPASIAL GIS & PETA GRAFIS / ADMINISTRASI */}
      <div
        className={`relative w-full ${
          isFullScreen ? 'flex-1 min-h-0' : mapViewMode === 'grafis' && !isCountyAggregateMode ? 'h-auto min-h-[600px]' : 'h-[520px] sm:h-[600px]'
        }`}
        style={{ isolation: 'isolate', zIndex: 0 }}
      >
        {/* ======================================================== */}
        {/* TAMPILAN 1: PETA GEOSPASIAL GIS (LEAFLET / CITRA SATELIT) */}
        {/* ======================================================== */}
        <div
          style={{ display: mapViewMode === 'gis' || isCountyAggregateMode ? 'block' : 'none' }}
          className="w-full h-full relative"
        >
          <div
            ref={mapContainerRef}
            className={`w-full h-full ${isFullScreen ? 'rounded-b-xl overflow-hidden' : ''}`}
            style={{ background: basemapType === 'dark' ? '#0f172a' : '#e2e8f0' }}
          />

          {/* Panel Ringkasan Informasi Wilayah (Seragam untuk semua unit & Admin Utama) */}
          <div className="absolute top-3 left-3 z-20 max-w-[270px] sm:max-w-xs bg-white/95 backdrop-blur-md rounded-xl border border-slate-300/80 shadow-md p-3 text-xs space-y-2 pointer-events-auto">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-teal-700" />
                  <span>
                    {isCountyAggregateMode
                      ? 'Kab. Sidenreng Rappang'
                      : isFacilityNonTerritorial
                      ? 'Sebaran Domisili'
                      : 'Ringkasan Wilayah Unit'}
                  </span>
                </span>
                <span className="text-[10px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200 shrink-0">
                  {allMapOffices.length} Titik
                </span>
              </div>

              <div className="space-y-1.5 text-[11px] text-slate-700">
                <div className="bg-slate-50 p-2 rounded-lg border border-slate-200 space-y-1">
                  {isCountyAggregateMode ? (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Unit Terpetakan:</span>
                      <strong className="text-slate-900">{activeUnitCount} Unit</strong>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Unit:</span>
                      <strong className="text-slate-900 truncate text-right">
                        {currentUser?.unit || 'Unit Kesehatan'}
                      </strong>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Kasus Periode Ini:</span>
                    <strong className="text-rose-700">{scopedCases.length} Kasus</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Pusat Default:</span>
                    <code className="text-sky-700 bg-sky-50 px-1 py-0.5 rounded text-[10px] font-mono font-bold">
                      {SIDRAP_CENTER_COORDS[0].toFixed(4)}, {SIDRAP_CENTER_COORDS[1].toFixed(4)}
                    </code>
                  </div>
                </div>

                {isCountyMaskMode && showDistrictColors && (
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-800 text-[10.5px] flex items-center justify-between gap-1">
                      <span>{effectiveDistrictBoundaries.length} Kecamatan Sidrap</span>
                      <span className="text-[9.5px] text-teal-700 font-semibold">
                        {isUsingOfficialKecamatan ? 'Resmi' : 'GADM 4.1'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 max-h-[120px] overflow-y-auto pr-1">
                      {effectiveDistrictBoundaries.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            const map = mapInstanceRef.current;
                            if (!map) return;
                            map.fitBounds(L.latLngBounds(d.rings.flat()), {
                              padding: [36, 36],
                              maxZoom: 12,
                              animate: true,
                            });
                          }}
                          className="flex items-center gap-1.5 text-left text-[10px] text-slate-700 hover:text-slate-950 font-semibold truncate cursor-pointer"
                          title={`Perbesar ke Kecamatan ${d.name}`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0 border border-slate-300"
                            style={{ backgroundColor: d.color }}
                          />
                          <span className="truncate">{d.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {showDesaLayer && desaFeatures.length > 0 && (
                  <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[10px] space-y-1">
                    <div className="font-bold text-emerald-950">Legenda Kasus Desa/Kelurahan:</div>
                    <div className="flex flex-wrap items-center gap-2 text-[9.5px] font-semibold text-slate-700">
                      <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />0</span>
                      <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />1-2</span>
                      <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-orange-500 inline-block" />3-4</span>
                      <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-red-500 inline-block" />≥5</span>
                    </div>
                  </div>
                )}

                {!isCountyMaskMode && matchedDistrict && (
                  <div className="p-2 rounded-lg bg-sky-50 border border-sky-200 text-[10.5px] text-sky-950 flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0 border border-white shadow-2xs"
                      style={{ backgroundColor: matchedDistrict.color }}
                    />
                    <span>
                      Fokus wilayah aktif: <strong>{formatKecamatanLabel(matchedDistrict.name)}</strong> (area kecamatan lain diredupkan).
                    </span>
                  </div>
                )}

                {isFacilityNonTerritorial && (
                  <div className="p-2 rounded-lg bg-indigo-50 border border-indigo-200 text-[10.5px] text-indigo-950">
                    <strong>Mode Sebaran Domisili Pasien / Sampel:</strong> Menampilkan seluruh Kabupaten Sidenreng Rappang tanpa batas kecamatan tunggal.
                  </div>
                )}

                {unmappedVillagesCount > 0 && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10.5px] text-amber-950">
                    <Info className="w-3 h-3 inline mr-1 text-amber-600" />
                    <strong>{unmappedVillagesCount} lokasi</strong> belum memiliki koordinat valid sehingga belum tampil di peta.
                  </div>
                )}

                {allMapOffices.length === 0 && (
                  <div className="p-2 rounded-lg bg-slate-100 border border-slate-200 text-[10.5px] text-slate-700">
                    Belum ada titik koordinat wilayah yang terdaftar. Tambahkan koordinat Lat/Lng melalui menu <strong>Kelola Wilayah</strong>.
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={handleFitKecamatanBoundary}
                    className="flex-1 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-bold text-[11px] transition-colors shadow-2xs cursor-pointer text-center"
                  >
                    Pusatkan Batas
                  </button>
                </div>
              </div>
            </div>

          {/* Status Koordinat Pojok Kanan Bawah (Seragam untuk semua unit) */}
          <div className="absolute bottom-2 right-2 z-20 bg-slate-900/85 text-white font-mono text-[10px] px-2.5 py-1 rounded-md shadow-xs backdrop-blur-xs flex items-center gap-1.5">
            <span>
              {isCountyAggregateMode
                ? 'Kabupaten Sidenreng Rappang'
                : currentUser?.unit || 'Kab. Sidenreng Rappang'}
            </span>
            <span className="text-slate-400">&bull;</span>
            <span className="text-sky-300 font-semibold">
              {allMapOffices.length} Titik
            </span>
          </div>
        </div>

        {/* ======================================================== */}
        {/* TAMPILAN 2: PETA GRAFIS KARTOGRAFI (KHUSUS AMPARITA)     */}
        {/* ATAU PETA ADMINISTRASI KUSTOM PER UNIT (NON-AMPARITA)    */}
        {/* ======================================================== */}
        {!isCountyAggregateMode && mapViewMode === 'grafis' && isAmparitaUnit && (
          <div className="w-full h-full relative">
            <CartographicTellulimpoeMap
              cases={cases}
              alerts={alerts}
              selectedWeek={selectedWeek}
              selectedVillage={selectedGrafisVillage}
              selectedVillageId={selectedGrafisPinId}
              onSelectVillage={(vName) => {
                setSelectedGrafisVillage(vName);
                setSelectedGrafisPinId(null);
                if (onSelectVillage) onSelectVillage(vName);
              }}
              onOpenVillageManagement={onOpenVillageManagement}
              onViewCaseTable={onViewCaseTable}
              onTogglePE={onTogglePE}
              additionalVillages={additionalOffices}
              currentUser={currentUser}
            />
          </div>
        )}

        {!isCountyAggregateMode && mapViewMode === 'grafis' && !isAmparitaUnit && (
          <div className="w-full min-h-[540px] bg-slate-50 p-4 sm:p-6 flex flex-col items-center justify-center">
            <input
              ref={unitMapFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleUploadUnitCustomMap}
              className="hidden"
            />

            {unitCustomMapImage ? (
              <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black">
                      Peta Administrasi — {currentUser?.unit || 'Unit Kesehatan'}
                    </h4>
                    <p className="text-[11px] text-slate-300">
                      Tersimpan terpisah di peramban ini khusus untuk unit Anda (tidak bercampur dengan unit lain maupun peta kabupaten Dinas Kesehatan).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => unitMapFileInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Ganti Gambar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveUnitCustomMap}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapViewMode('gis')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Kembali ke GIS</span>
                    </button>
                  </div>
                </div>
                {unitMapUploadError && (
                  <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-semibold">
                    {unitMapUploadError}
                  </div>
                )}
                <div className="p-3 bg-slate-100 flex items-center justify-center">
                  <img
                    src={unitCustomMapImage}
                    alt={`Peta Administrasi ${currentUser?.unit || 'Unit'}`}
                    className="max-w-full max-h-[680px] object-contain rounded-lg border border-slate-300 bg-white shadow-xs"
                  />
                </div>
              </div>
            ) : (
              <div className="max-w-xl w-full bg-white border-2 border-dashed border-slate-300 rounded-2xl p-6 sm:p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto">
                  <Map className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="text-base font-black text-slate-900">
                    Peta Administrasi Khusus {currentUser?.unit || 'Unit Anda'}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isFacilityNonTerritorial
                      ? 'Sebagai unit non-wilayah (RS/Laboratorium/Klinik), peta utama menggunakan Peta Geospasial GIS Kabupaten Sidenreng Rappang. Jika diperlukan, Anda tetap dapat mengunggah gambar referensi lokasi khusus unit ini.'
                      : 'Unit Anda belum mengunggah gambar peta administrasi lokal. Agar tidak tercampur dengan peta kecamatan lain, peta wilayah Tellulimpo E tidak ditampilkan di sini. Silakan unggah peta resmi unit Anda atau gunakan Peta Geospasial GIS.'}
                  </p>
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Catatan: Gambar peta administrasi yang diunggah disimpan lokal di peramban ini khusus untuk unit Anda, sedangkan titik koordinat wilayah tersimpan permanen di server.
                  </p>
                </div>
                {unitMapUploadError && (
                  <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {unitMapUploadError}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => unitMapFileInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Unggah Peta Administrasi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapViewMode('gis')}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Kembali ke Peta GIS</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Indikator Melayang Mode Full Layar */}
        {isFullScreen && (
          <div className="absolute top-3 right-14 z-30 bg-slate-900/90 text-white px-3 py-1.5 rounded-lg shadow-xl border border-slate-700 text-xs flex items-center gap-2.5 backdrop-blur-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="font-semibold text-slate-200">Mode Full Layar</span>
            <span className="text-slate-400 text-[10px] hidden md:inline">(Tekan Esc)</span>
            <button
              type="button"
              onClick={() => setIsFullScreen(false)}
              className="p-1 rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer ml-1"
              title="Keluar Layar Penuh"
            >
              <Minimize2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* MATRIKS INTEGRASI SELURUH WILAYAH KERJA TERPADU */}
      <div className="p-3 bg-slate-50 border-t border-slate-200">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Layers className="w-4 h-4 text-teal-800" />
            <h4 className="text-xs font-black text-slate-900">
              {isCountyAggregateMode
                ? `Daftar Titik Terpetakan Kabupaten Sidenreng Rappang (${allMapOffices.length} Titik dari ${activeUnitCount} Unit)`
                : isAmparitaUnit
                ? `Sinkronisasi Seluruh Wilayah Kerja Tellu Limpoe (${allMapOffices.length + 1} Titik Terpadu)`
                : isFacilityNonTerritorial
                ? `Daftar Titik Domisili ${currentUser?.unit || 'Unit'} (${allMapOffices.length} Titik)`
                : `Sinkronisasi Wilayah Kerja ${
                    currentUser?.kecamatan
                      ? formatKecamatanLabel(currentUser.kecamatan)
                      : currentUser?.unit || 'Puskesmas'
                  } (${allMapOffices.length} Titik Terpetakan)`}
            </h4>
            {isAmparitaUnit && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200">
                {additionalOffices.length} Desa Tambahan
              </span>
            )}
            {!isAmparitaUnit && unmappedVillagesCount > 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                {unmappedVillagesCount} Belum Berkoordinat
              </span>
            )}
          </div>
          {onOpenVillageManagement && (
            <button
              type="button"
              onClick={onOpenVillageManagement}
              className="text-xs font-bold text-purple-700 hover:text-purple-900 flex items-center gap-1 cursor-pointer"
            >
              <span>{isCountyAggregateMode ? 'Lihat Daftar Wilayah Kerja' : 'Kelola Master Wilayah Kerja'}</span>
              <span>&rarr;</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 text-xs">
          {/* Item Kantor Camat — HANYA untuk UPT Puskesmas Amparita */}
          {isAmparitaUnit && (
            <div
              onClick={handleFocusCamatOffice}
              className="p-2 rounded-lg bg-amber-50/70 border border-amber-200 hover:border-amber-400 cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-900 text-[11px] truncate">Kantor Camat</span>
                <span className="text-[9px] bg-amber-200 text-amber-900 px-1 rounded font-bold">Pusat</span>
              </div>
              <div className="text-[9.5px] text-slate-500 font-mono mt-0.5">
                {camatCoords[0].toFixed(4)}, {camatCoords[1].toFixed(4)}
              </div>
            </div>
          )}

          {/* List All Mapped Villages */}
          {allMapOffices.map((off) => {
            const isAdd = off.isAdditional;
            const casesCount = countCasesForOffice(off);
            const accentColor = isCountyAggregateMode ? getUnitAccentColor(off.sourceUnitId) : undefined;

            return (
              <div
                key={off.id}
                onClick={() => handleFocusOffice(off.coords, off.id, off.name)}
                style={accentColor ? { borderLeftWidth: 3, borderLeftColor: accentColor } : undefined}
                className={`p-2 rounded-lg border cursor-pointer transition-colors ${
                  isAdd && isAmparitaUnit
                    ? 'bg-purple-50/90 border-purple-300 hover:border-purple-500'
                    : 'bg-white border-slate-200 hover:border-teal-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`font-bold text-[11px] truncate ${isAdd && isAmparitaUnit ? 'text-purple-950 font-black' : 'text-slate-800'}`}>
                    {off.name}
                  </span>
                  {isAdd && isAmparitaUnit ? (
                    <span className="text-[8.5px] bg-purple-600 text-white px-1 rounded font-black shrink-0">
                      ⭐ Tambahan
                    </span>
                  ) : (
                    <span className="text-[9px] bg-slate-100 text-slate-600 px-1 rounded font-semibold shrink-0">
                      {off.type}
                    </span>
                  )}
                </div>
                {isCountyAggregateMode && off.sourceUnitName && (
                  <div
                    className="text-[9px] font-semibold truncate mt-0.5"
                    style={{ color: accentColor || '#0f766e' }}
                    title={off.sourceUnitName}
                  >
                    {off.sourceUnitName}
                  </div>
                )}
                <div className="flex items-center justify-between text-[9.5px] text-slate-500 font-mono mt-0.5">
                  <span>{off.coords[0].toFixed(4)}, {off.coords[1].toFixed(4)}</span>
                  {casesCount > 0 ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onViewCaseTable) {
                          onViewCaseTable({ village: off.name });
                        } else if (onSelectVillage) {
                          onSelectVillage(off.name);
                        }
                      }}
                      className="px-1.5 py-0.2 rounded bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold font-sans text-[10px] cursor-pointer"
                      title={`Buka register ${casesCount} kasus di ${off.name}`}
                    >
                      {casesCount} kasus &rarr;
                    </button>
                  ) : (
                    <span className="text-emerald-600 font-semibold text-[9.5px]">0 kasus</span>
                  )}
                </div>
              </div>
            );
          })}

          {!isAmparitaUnit && allMapOffices.length === 0 && (
            <div className="col-span-full p-4 rounded-xl bg-white border border-dashed border-slate-300 text-center text-xs text-slate-600">
              Belum ada wilayah atau lokasi berkoordinat yang dapat ditampilkan pada peta.
              {onOpenVillageManagement && !isCountyAggregateMode && (
                <button
                  type="button"
                  onClick={onOpenVillageManagement}
                  className="ml-2 font-bold text-teal-700 hover:text-teal-900 underline cursor-pointer"
                >
                  Tambah koordinat sekarang
                </button>
              )}
            </div>
          )}
        </div>
      </div>

    </div>
  );
};
