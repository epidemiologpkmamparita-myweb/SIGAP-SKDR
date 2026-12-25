import { apiFetch } from './authSession';

export type BoundaryLayerKey = 'kabupaten' | 'kecamatan' | 'desa';

export interface StoredBoundaryLayer {
  layer: BoundaryLayerKey;
  nameProperty: string | null;
  districtProperty: string | null;
  featureCount: number;
  geojson: {
    type: 'FeatureCollection';
    features: GeoJsonPolygonFeature[];
  };
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface StoredBoundariesMap {
  kabupaten: StoredBoundaryLayer | null;
  kecamatan: StoredBoundaryLayer | null;
  desa: StoredBoundaryLayer | null;
}

export interface GeoJsonPolygonFeature {
  type: 'Feature';
  properties?: Record<string, any>;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: any[];
  };
}

export const BOUNDARIES_UPDATED_EVENT = 'skdr:boundaries-updated';
export const UNIT_BOUNDARY_UPDATED_EVENT = 'skdr:unit-boundary-updated';

export interface StoredUnitBoundary {
  puskesmasId: string;
  nameProperty: string | null;
  featureCount: number;
  geojson: {
    type: 'FeatureCollection';
    features: GeoJsonPolygonFeature[];
  };
  updatedBy: string | null;
  updatedAt: string | null;
}

export function emitBoundariesUpdated() {
  window.dispatchEvent(new CustomEvent(BOUNDARIES_UPDATED_EVENT));
}

export function emitUnitBoundaryUpdated() {
  window.dispatchEvent(new CustomEvent(UNIT_BOUNDARY_UPDATED_EVENT));
}

export async function fetchCentralBoundaries(): Promise<StoredBoundariesMap> {
  try {
    const res = await apiFetch('/api/master/boundaries');
    if (!res.ok) {
      return { kabupaten: null, kecamatan: null, desa: null };
    }
    const data = await res.json();
    return {
      kabupaten: data?.boundaries?.kabupaten || null,
      kecamatan: data?.boundaries?.kecamatan || null,
      desa: data?.boundaries?.desa || null,
    };
  } catch {
    return { kabupaten: null, kecamatan: null, desa: null };
  }
}

export async function fetchUnitBoundary(): Promise<StoredUnitBoundary | null> {
  try {
    const res = await apiFetch('/api/unit/boundary');
    if (!res.ok) return null;
    const data = await res.json();
    return data?.boundary || null;
  } catch {
    return null;
  }
}

/**
 * Filter central 106 desa/kelurahan polygons down to strictly those registered
 * as a Puskesmas unit's work area (e.g., Puskesmas Manisa = 3 kelurahan only,
 * NOT all 9 desa/kelurahan in Kecamatan Baranti).
 * Falls back gracefully to kecamatan-scoped polygons only if the unit has no
 * matching registered village names yet.
 */
export function filterDesaFeaturesForUnitWorkArea<
  T extends { name: string; districtName?: string; center: [number, number] }
>(
  allDesa: T[],
  unitVillages: { name: string; type?: string }[],
  matchedDistrict: { name: string; aliases: string[]; rings: [number, number][][] } | null
): { features: T[]; filteredByUnitVillages: boolean } {
  if (allDesa.length === 0) {
    return { features: [], filteredByUnitVillages: false };
  }

  // Build normalized village names belonging strictly to this unit (exclude "Luar Wilayah")
  const unitVillageKeys = new Set<string>();
  const unitVillageCompact = new Set<string>();
  unitVillages.forEach((v) => {
    const raw = String(v?.name || '').trim();
    if (!raw) return;
    if (v.type === 'Luar Wilayah' || /luar\s*wilayah/i.test(raw)) return;
    const norm = normalizeBoundaryLabel(raw);
    if (!norm) return;
    unitVillageKeys.add(norm);
    unitVillageCompact.add(norm.replace(/\s+/g, ''));
  });

  // First narrow by district when matchedDistrict exists (avoids colliding with identically named villages in other districts)
  let districtCandidates = allDesa;
  if (matchedDistrict) {
    const targetNorm = normalizeBoundaryLabel(matchedDistrict.name);
    const targetCompact = targetNorm.replace(/\s+/g, '');
    const insideDistrict = allDesa.filter((desa) => {
      if (desa.districtName) {
        const dn = normalizeBoundaryLabel(desa.districtName);
        const dc = dn.replace(/\s+/g, '');
        return (
          dn === targetNorm ||
          dc === targetCompact ||
          matchedDistrict.aliases.some((a) => {
            const an = normalizeBoundaryLabel(a);
            return an === dn || an.replace(/\s+/g, '') === dc;
          })
        );
      }
      return matchedDistrict.rings.some((ring) =>
        isPointInRing(desa.center[0], desa.center[1], ring)
      );
    });
    if (insideDistrict.length > 0) {
      districtCandidates = insideDistrict;
    }
  }

  // Now strictly filter to the unit's registered villages (e.g., 3 kelurahan of Puskesmas Manisa)
  if (unitVillageKeys.size > 0) {
    const byUnitVillages = districtCandidates.filter((desa) => {
      const dn = normalizeBoundaryLabel(desa.name);
      if (!dn) return false;
      const dc = dn.replace(/\s+/g, '');
      return unitVillageKeys.has(dn) || unitVillageCompact.has(dc);
    });
    if (byUnitVillages.length > 0) {
      return { features: byUnitVillages, filteredByUnitVillages: true };
    }
    // Also try across all kabupaten desa just in case a unit covers villages crossing a district border
    const crossDistrictMatches = allDesa.filter((desa) => {
      const dn = normalizeBoundaryLabel(desa.name);
      if (!dn) return false;
      const dc = dn.replace(/\s+/g, '');
      return unitVillageKeys.has(dn) || unitVillageCompact.has(dc);
    });
    if (crossDistrictMatches.length > 0) {
      return { features: crossDistrictMatches, filteredByUnitVillages: true };
    }
  }

  return {
    features: matchedDistrict ? districtCandidates : [],
    filteredByUnitVillages: false,
  };
}

export function roundCoordsRecursive(coords: any, decimals = 5): any {
  if (!Array.isArray(coords)) return coords;
  if (coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    const f = Math.pow(10, decimals);
    return [Math.round(coords[0] * f) / f, Math.round(coords[1] * f) / f];
  }
  return coords.map((item) => roundCoordsRecursive(item, decimals));
}

export function extractOuterRings(geometry: { type?: string; coordinates?: any[] } | null | undefined): [number, number][][] {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  const rawPolys =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
      ? geometry.coordinates
      : [];

  const rings: [number, number][][] = [];
  for (const poly of rawPolys) {
    if (!Array.isArray(poly) || !Array.isArray(poly[0])) continue;
    const outer: [number, number][] = [];
    for (const pt of poly[0]) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        outer.push([lat, lng]);
      }
    }
    if (outer.length >= 3) {
      rings.push(outer);
    }
  }
  return rings;
}

export function computeRingCentroid(ring: [number, number][]): [number, number] {
  if (!ring || ring.length === 0) return [-3.9267, 119.7931];
  let a = 0;
  let cx = 0;
  let cy = 0;
  const n = ring.length;
  for (let i = 0; i < n - 1; i++) {
    const lat1 = ring[i][0];
    const lng1 = ring[i][1];
    const lat2 = ring[i + 1][0];
    const lng2 = ring[i + 1][1];
    const cross = lng1 * lat2 - lng2 * lat1;
    a += cross;
    cx += (lng1 + lng2) * cross;
    cy += (lat1 + lat2) * cross;
  }
  if (Math.abs(a) < 1e-12) {
    return [
      ring.reduce((s, p) => s + p[0], 0) / n,
      ring.reduce((s, p) => s + p[1], 0) / n,
    ];
  }
  a *= 0.5;
  return [cy / (6 * a), cx / (6 * a)];
}

export function isPointInRing(lat: number, lng: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i][0];
    const xi = ring[i][1];
    const yj = ring[j][0];
    const xj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-18) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const EARTH_RADIUS_KM = 6371.0088;

function computeRawRingSignedAreaKm2(coords: any[]): number {
  if (!Array.isArray(coords) || coords.length < 3) return 0;
  let latSum = 0;
  let validCount = 0;
  for (const pt of coords) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lat = Number(pt[1]);
    if (Number.isFinite(lat)) {
      latSum += lat;
      validCount += 1;
    }
  }
  if (validCount < 3) return 0;
  const meanLatRad = ((latSum / validCount) * Math.PI) / 180;
  const cosLat = Math.cos(meanLatRad);
  const kmPerDegLat = (Math.PI / 180) * EARTH_RADIUS_KM;
  const kmPerDegLng = kmPerDegLat * cosLat;

  let areaSum = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const p1 = coords[i];
    const p2 = coords[i + 1];
    if (!Array.isArray(p1) || !Array.isArray(p2) || p1.length < 2 || p2.length < 2) continue;
    const x1 = Number(p1[0]) * kmPerDegLng;
    const y1 = Number(p1[1]) * kmPerDegLat;
    const x2 = Number(p2[0]) * kmPerDegLng;
    const y2 = Number(p2[1]) * kmPerDegLat;
    if (Number.isFinite(x1) && Number.isFinite(y1) && Number.isFinite(x2) && Number.isFinite(y2)) {
      areaSum += x1 * y2 - x2 * y1;
    }
  }
  return Math.abs(areaSum) * 0.5;
}

export function computeRingAreaKm2(ring: [number, number][]): number {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  const closed =
    ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring
      : [...ring, ring[0]];
  const lngLat = closed.map(([lat, lng]) => [lng, lat]);
  return computeRawRingSignedAreaKm2(lngLat);
}

export function computeGeometryAreaKm2(
  geometry: { type?: string; coordinates?: any[] } | null | undefined
): number {
  if (!geometry || !Array.isArray(geometry.coordinates)) return 0;
  const rawPolys =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
      ? geometry.coordinates
      : [];

  let total = 0;
  for (const poly of rawPolys) {
    if (!Array.isArray(poly) || poly.length === 0) continue;
    const outerArea = computeRawRingSignedAreaKm2(poly[0]);
    let holesArea = 0;
    for (let h = 1; h < poly.length; h++) {
      holesArea += computeRawRingSignedAreaKm2(poly[h]);
    }
    total += Math.max(0, outerArea - holesArea);
  }
  return Math.round(total * 100) / 100;
}

export function computeGeometryCentroid(
  geometry: { type?: string; coordinates?: any[] } | null | undefined
): [number, number] | null {
  const rings = extractOuterRings(geometry);
  if (rings.length === 0) return null;

  let bestRing = rings[0];
  let bestArea = computeRingAreaKm2(rings[0]);
  for (let i = 1; i < rings.length; i++) {
    const area = computeRingAreaKm2(rings[i]);
    if (area > bestArea) {
      bestArea = area;
      bestRing = rings[i];
    }
  }
  const [lat, lng] = computeRingCentroid(bestRing);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return [Math.round(lat * 100000) / 100000, Math.round(lng * 100000) / 100000];
}

export function resolveBoundaryFeatureName(
  feature: GeoJsonPolygonFeature,
  nameProperty: string | null | undefined,
  fallbackIndex: number
): string {
  const props = feature?.properties || {};
  const candidate =
    (nameProperty && props[nameProperty] !== undefined && props[nameProperty] !== null
      ? String(props[nameProperty])
      : '') ||
    String(
      props.WADMKD ||
        props.DESA ||
        props.KELURAHAN ||
        props.NAMOBJ ||
        props.DESA_KEL ||
        props.NAME_4 ||
        props.nama_desa ||
        props.name ||
        props.nama ||
        ''
    );
  const cleaned = candidate.trim();
  return cleaned || `Wilayah ${fallbackIndex + 1}`;
}

export function toSmartTitleCase(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  // Only transform ALL CAPS or all lowercase strings; preserve intentionally mixed case
  const isAllUpper = trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed);
  const isAllLower = trimmed === trimmed.toLowerCase() && /[a-z]/.test(trimmed);
  if (!isAllUpper && !isAllLower) return trimmed;
  return trimmed
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function inferVillageTypeFromFeature(
  feature: GeoJsonPolygonFeature,
  rawName: string
): 'Kelurahan' | 'Desa' {
  const nameCheck = rawName.trim();
  if (/^(kelurahan|kel\.?)\s+/i.test(nameCheck)) return 'Kelurahan';
  if (/^(desa|ds\.?)\s+/i.test(nameCheck)) return 'Desa';

  const props = feature?.properties || {};
  const typeCandidates = [
    props.REMARK,
    props.TIPE,
    props.TYPE,
    props.JENIS,
    props.STATUS,
    props.STAT_KEL,
    props.TYPE_4,
    props.ENGTYPE_4,
    props.KLASIFIKASI,
    props.desa_kel,
  ];
  for (const val of typeCandidates) {
    if (val === undefined || val === null) continue;
    const str = String(val).toLowerCase();
    if (/\bkelurahan\b|\bkel\b|\burban\b/.test(str)) return 'Kelurahan';
    if (/\bdesa\b|\brural\b/.test(str)) return 'Desa';
  }
  if (props.KELURAHAN && !props.DESA) return 'Kelurahan';
  return 'Desa';
}

export function formatVillageDisplayNameFromFeature(
  rawName: string,
  inferredType: 'Kelurahan' | 'Desa'
): string {
  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const withoutPrefix = trimmed.replace(/^(kelurahan|kel\.?|desa|ds\.?)\s+/i, '').trim();
  const baseName = toSmartTitleCase(withoutPrefix || trimmed);
  if (/^(kelurahan|kel\.?)\s+/i.test(trimmed)) {
    return `Kel. ${baseName}`;
  }
  if (/^(desa|ds\.?)\s+/i.test(trimmed)) {
    return `Desa ${baseName}`;
  }
  return inferredType === 'Kelurahan' ? `Kel. ${baseName}` : `Desa ${baseName}`;
}

export function getAvailablePropertyKeys(features: GeoJsonPolygonFeature[]): string[] {
  const keys = new Set<string>();
  for (const f of features.slice(0, 20)) {
    if (f.properties && typeof f.properties === 'object') {
      Object.keys(f.properties).forEach((k) => keys.add(k));
    }
  }
  return Array.from(keys);
}

export function detectNameProperty(features: GeoJsonPolygonFeature[], layer: BoundaryLayerKey): string {
  const keys = getAvailablePropertyKeys(features);
  if (keys.length === 0) return '';
  const preferred =
    layer === 'kabupaten'
      ? ['WADMKK', 'NAMOBJ', 'KABUPATEN', 'KAB_KOTA', 'NAME_2', 'KOTA', 'nama', 'name']
      : layer === 'kecamatan'
      ? ['WADMKC', 'NAMOBJ', 'KECAMATAN', 'KEC', 'NAME_3', 'nama_kec', 'nama', 'name']
      : ['WADMKD', 'DESA', 'KELURAHAN', 'NAMOBJ', 'DESA_KEL', 'NAME_4', 'nama_desa', 'nama', 'name'];

  for (const p of preferred) {
    const found = keys.find((k) => k.toLowerCase() === p.toLowerCase());
    if (found) return found;
  }
  const fuzzy = keys.find((k) => /nama|name|wadmk|namobj|desa|kel|kec|kab/i.test(k));
  return fuzzy || keys[0];
}

export function detectDistrictProperty(features: GeoJsonPolygonFeature[]): string {
  const keys = getAvailablePropertyKeys(features);
  if (keys.length === 0) return '';
  const preferred = ['WADMKC', 'KECAMATAN', 'KEC', 'NAME_3', 'nama_kec', 'district', 'kec_nama'];
  for (const p of preferred) {
    const found = keys.find((k) => k.toLowerCase() === p.toLowerCase());
    if (found) return found;
  }
  const fuzzy = keys.find((k) => /wadmkc|kec|district/i.test(k));
  return fuzzy || '';
}

export function normalizeBoundaryLabel(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/\b(kecamatan|kec\.?|kabupaten|kab\.?|kota|kelurahan|kel\.?|desa|ds\.?|upt|uptd|puskesmas|pkm)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateAndNormalizeGeoJsonText(
  rawText: string,
  layer: BoundaryLayerKey
):
  | {
      ok: true;
      geojson: { type: 'FeatureCollection'; features: GeoJsonPolygonFeature[] };
      featureCount: number;
      propertyKeys: string[];
      suggestedNameProperty: string;
      suggestedDistrictProperty: string;
      sizeBytes: number;
    }
  | { ok: false; error: string } {
  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Format file bukan JSON/GeoJSON yang valid. Pastikan file berasal dari ekspor GeoJSON (bukan .shp biner).',
    };
  }

  let rawFeatures: any[] = [];
  if (parsed?.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
    rawFeatures = parsed.features;
  } else if (parsed?.type === 'Feature' && parsed.geometry) {
    rawFeatures = [parsed];
  } else if (parsed?.type === 'Polygon' || parsed?.type === 'MultiPolygon') {
    rawFeatures = [{ type: 'Feature', properties: {}, geometry: parsed }];
  } else {
    return {
      ok: false,
      error: 'Struktur GeoJSON tidak dikenali. Gunakan FeatureCollection berisi Polygon atau MultiPolygon.',
    };
  }

  const validFeatures: GeoJsonPolygonFeature[] = [];
  let hasOutOfRange = false;

  for (const f of rawFeatures) {
    const geom = f?.geometry;
    if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon') || !Array.isArray(geom.coordinates)) {
      continue;
    }
    // Check WGS84 bounds using first ring sample
    const sampleRings = geom.type === 'Polygon' ? [geom.coordinates[0]] : [geom.coordinates[0]?.[0]];
    const samplePt = sampleRings?.[0]?.[0];
    if (Array.isArray(samplePt) && samplePt.length >= 2) {
      const lng = Number(samplePt[0]);
      const lat = Number(samplePt[1]);
      if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) {
        hasOutOfRange = true;
        break;
      }
    }

    const roundedCoords = roundCoordsRecursive(geom.coordinates, 5);
    validFeatures.push({
      type: 'Feature',
      properties: f?.properties && typeof f.properties === 'object' ? f.properties : {},
      geometry: {
        type: geom.type,
        coordinates: roundedCoords,
      },
    });
  }

  if (hasOutOfRange) {
    return {
      ok: false,
      error:
        'Sistem koordinat file bukan WGS84 (EPSG:4326 / Lintang-Bujur). Ekspor ulang GeoJSON dari QGIS/ArcGIS dengan CRS EPSG:4326 agar sesuai dengan citra satelit.',
    };
  }

  if (validFeatures.length === 0) {
    return {
      ok: false,
      error: 'Tidak ditemukan polygon wilayah (Polygon/MultiPolygon) di dalam file tersebut.',
    };
  }

  const geojson = {
    type: 'FeatureCollection' as const,
    features: validFeatures,
  };
  const serialized = JSON.stringify(geojson);
  const sizeBytes = new Blob([serialized]).size;

  if (sizeBytes > 12 * 1024 * 1024) {
    return {
      ok: false,
      error: `Ukuran data GeoJSON (${(sizeBytes / (1024 * 1024)).toFixed(1)} MB) melebihi batas 12 MB. Sederhanakan garis di QGIS/mapshaper.org lalu unggah kembali.`,
    };
  }

  const propertyKeys = getAvailablePropertyKeys(validFeatures);
  const suggestedNameProperty = detectNameProperty(validFeatures, layer);
  const suggestedDistrictProperty = layer === 'desa' ? detectDistrictProperty(validFeatures) : '';

  return {
    ok: true,
    geojson,
    featureCount: validFeatures.length,
    propertyKeys,
    suggestedNameProperty,
    suggestedDistrictProperty,
    sizeBytes,
  };
}
