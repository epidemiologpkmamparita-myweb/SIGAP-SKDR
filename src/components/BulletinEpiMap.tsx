import React, { useEffect, useMemo, useState } from 'react';
import { Map as MapIcon, Compass, Layers } from 'lucide-react';
import { SkdrCase, User, VillageInfo } from '../types';
import { VILLAGES_AMPARITA } from '../data/initialSkdrData';
import {
  SIDRAP_KABUPATEN_RINGS,
  SIDRAP_KECAMATAN_BOUNDARIES,
  type SidrapDistrictBoundary,
} from '../data/sidrapBoundaries';
import {
  BOUNDARIES_UPDATED_EVENT,
  UNIT_BOUNDARY_UPDATED_EVENT,
  StoredBoundariesMap,
  StoredUnitBoundary,
  computeRingCentroid,
  extractOuterRings,
  fetchCentralBoundaries,
  fetchUnitBoundary,
  filterDesaFeaturesForUnitWorkArea,
  isPointInRing,
  normalizeBoundaryLabel,
} from '../utils/boundaryGeojson';
import { normalizeVillageKey } from '../utils/epidemiology';
import { formatKecamatanLabel } from '../utils/puskesmasFormatter';

interface BulletinEpiMapProps {
  cases: SkdrCase[];
  currentUser: User;
  villages?: VillageInfo[];
  periodLabel?: string;
  compact?: boolean;
}

interface ParsedDesaFeature {
  id: string;
  name: string;
  districtName: string;
  rings: [number, number][][];
  center: [number, number];
}

interface BBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

function computeRingsBBox(ringGroups: [number, number][][][]): BBox | null {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let count = 0;

  for (const rings of ringGroups) {
    for (const ring of rings) {
      for (const [lat, lng] of ring) {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        count++;
      }
    }
  }

  if (count === 0) return null;
  return { minLat, maxLat, minLng, maxLng };
}

function createProjector(bbox: BBox, width: number, height: number, pad = 22) {
  const avgLatRad = (((bbox.minLat + bbox.maxLat) / 2) * Math.PI) / 180;
  const cosLat = Math.max(0.2, Math.cos(avgLatRad));

  const spanLng = Math.max(0.0005, (bbox.maxLng - bbox.minLng) * cosLat);
  const spanLat = Math.max(0.0005, bbox.maxLat - bbox.minLat);

  const availW = Math.max(20, width - pad * 2);
  const availH = Math.max(20, height - pad * 2);
  const scale = Math.min(availW / spanLng, availH / spanLat);

  const drawW = spanLng * scale;
  const drawH = spanLat * scale;
  const offsetX = (width - drawW) / 2;
  const offsetY = (height - drawH) / 2;

  const project = (lat: number, lng: number): [number, number] => {
    const x = offsetX + (lng - bbox.minLng) * cosLat * scale;
    const y = offsetY + (bbox.maxLat - lat) * scale;
    return [x, y];
  };

  const ringsToPath = (rings: [number, number][][]): string =>
    rings
      .filter((r) => r.length >= 3)
      .map((ring) => {
        const pts = ring.map(([lat, lng]) => {
          const [x, y] = project(lat, lng);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        });
        return `M${pts.join('L')}Z`;
      })
      .join(' ');

  return { project, ringsToPath };
}

function getRiskPalette(count: number): {
  fill: string;
  stroke: string;
  text: string;
  label: string;
} {
  if (count >= 5) {
    return { fill: '#fca5a5', stroke: '#b91c1c', text: '#7f1d1d', label: 'Tinggi (≥5)' };
  }
  if (count >= 3) {
    return { fill: '#fdba74', stroke: '#c2410c', text: '#7c2d12', label: 'Siaga (3–4)' };
  }
  if (count >= 1) {
    return { fill: '#fde68a', stroke: '#b45309', text: '#78350f', label: 'Waspada (1–2)' };
  }
  return { fill: '#dcfce7', stroke: '#15803d', text: '#14532d', label: 'Aman (0)' };
}

function shortLabelText(raw: string, maxLen = 14): string {
  const cleaned = String(raw || '')
    .replace(/^(Kelurahan|Kel\.|Desa|Ds\.)\s+/i, '')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

export const BulletinEpiMap: React.FC<BulletinEpiMapProps> = ({
  cases,
  currentUser,
  villages = [],
  periodLabel,
  compact = false,
}) => {
  const [centralBoundaries, setCentralBoundaries] = useState<StoredBoundariesMap>({
    kabupaten: null,
    kecamatan: null,
    desa: null,
  });
  const [unitBoundary, setUnitBoundary] = useState<StoredUnitBoundary | null>(null);

  useEffect(() => {
    let active = true;
    const loadCentral = async () => {
      const data = await fetchCentralBoundaries();
      if (active) setCentralBoundaries(data);
    };
    loadCentral();
    const onUpdated = () => {
      loadCentral();
    };
    window.addEventListener(BOUNDARIES_UPDATED_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(BOUNDARIES_UPDATED_EVENT, onUpdated);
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
    const onUpdated = () => {
      loadUnit();
    };
    window.addEventListener(UNIT_BOUNDARY_UPDATED_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(UNIT_BOUNDARY_UPDATED_EVENT, onUpdated);
    };
  }, [currentUser?.id, currentUser?.puskesmasId]);

  const isCountyAggregateMode = currentUser?.puskesmasId === 'all';
  const isAmparitaUnit = !currentUser?.puskesmasId || currentUser.puskesmasId === 'pkm-amparita';
  const isFacilityNonTerritorial =
    !isCountyAggregateMode &&
    !isAmparitaUnit &&
    /\b(rs|rsud|rumah sakit|lab|laboratorium|labkesda|klinik|balai)\b/i.test(
      String(currentUser?.unit || '')
    );

  const isCountyScope = isCountyAggregateMode || isFacilityNonTerritorial;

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

  const matchedDistrict = useMemo<SidrapDistrictBoundary | null>(() => {
    if (isCountyScope) return null;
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
  }, [isCountyScope, isAmparitaUnit, effectiveDistrictBoundaries, currentUser?.kecamatan, currentUser?.unit]);

  const allDesaFeatures = useMemo<ParsedDesaFeature[]>(() => {
    const uploaded = centralBoundaries.desa;
    if (!uploaded?.geojson?.features?.length) return [];
    const nameProp = uploaded.nameProperty || '';
    const distProp = uploaded.districtProperty || '';
    const list: ParsedDesaFeature[] = [];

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

  const unitBoundaryFeatures = useMemo<ParsedDesaFeature[]>(() => {
    if (!unitBoundary?.geojson?.features?.length) return [];
    const nameProp = unitBoundary.nameProperty || '';
    const list: ParsedDesaFeature[] = [];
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
        id: `unit-desa-${idx}`,
        name: rawName.trim(),
        districtName: currentUser?.kecamatan || '',
        rings,
        center: computeRingCentroid(largest),
      });
    });
    return list;
  }, [unitBoundary, currentUser?.kecamatan]);

  // Priority: 1. Unit's own GeoJSON -> 2. Central 106 desa filtered strictly to unit's registered villages -> 3. Kecamatan fallback
  const {
    features: scopedDesaFeatures,
    filteredByUnitVillages,
    isCustomUnitBoundary,
  } = useMemo(() => {
    if (!isCountyScope && unitBoundaryFeatures.length > 0) {
      return {
        features: unitBoundaryFeatures,
        filteredByUnitVillages: true,
        isCustomUnitBoundary: true,
      };
    }
    if (isCountyScope) {
      return {
        features: allDesaFeatures,
        filteredByUnitVillages: false,
        isCustomUnitBoundary: false,
      };
    }
    const filtered = filterDesaFeaturesForUnitWorkArea(
      allDesaFeatures,
      villages,
      matchedDistrict
    );
    return {
      features: filtered.features,
      filteredByUnitVillages: filtered.filteredByUnitVillages,
      isCustomUnitBoundary: false,
    };
  }, [isCountyScope, unitBoundaryFeatures, allDesaFeatures, villages, matchedDistrict]);

  // Count cases per normalized village key
  const villageCaseCounts = useMemo(() => {
    const counts = new Map<string, number>();
    cases.forEach((c) => {
      const k = normalizeVillageKey(c.village);
      if (!k) return;
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    return counts;
  }, [cases]);

  // Match cases to districts for county-wide choropleth (when desa layer isn't uploaded or for labels)
  const districtCaseCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!isCountyScope) return counts;

    // 1. Build village name -> district id lookup from uploaded desa features if present
    const villageToDistrictId = new Map<string, string>();
    if (allDesaFeatures.length > 0) {
      allDesaFeatures.forEach((desa) => {
        const vKey = normalizeVillageKey(desa.name);
        if (!vKey) return;
        const matched =
          desa.districtName
            ? effectiveDistrictBoundaries.find((d) => {
                const dn = normalizeBoundaryLabel(d.name);
                const tn = normalizeBoundaryLabel(desa.districtName);
                return (
                  dn === tn ||
                  dn.replace(/\s+/g, '') === tn.replace(/\s+/g, '') ||
                  d.aliases.some((a) => normalizeBoundaryLabel(a) === tn)
                );
              })
            : effectiveDistrictBoundaries.find((d) =>
                d.rings.some((ring) => isPointInRing(desa.center[0], desa.center[1], ring))
              );
        if (matched) villageToDistrictId.set(vKey, matched.id);
      });
    }

    // 2. Also build village -> district lookup from known unit village coordinates
    const unitSourceVillages = villages.length > 0 ? villages : [];
    const coordToDistrictId = (coords?: [number, number] | null): string | null => {
      if (!coords || !Array.isArray(coords) || coords.length < 2) return null;
      const [lat, lng] = coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const found = effectiveDistrictBoundaries.find((d) =>
        d.rings.some((ring) => isPointInRing(lat, lng, ring))
      );
      return found?.id || null;
    };

    unitSourceVillages.forEach((v) => {
      const vKey = normalizeVillageKey(v.name);
      if (!vKey || villageToDistrictId.has(vKey) || v.type === 'Luar Wilayah') return;
      const dId = coordToDistrictId(v.coordinates);
      if (dId) villageToDistrictId.set(vKey, dId);
    });

    // 3. Match each case via village lookup, sourceUnitName alias, or fallback
    cases.forEach((c) => {
      const vKey = normalizeVillageKey(c.village);
      let dId = vKey ? villageToDistrictId.get(vKey) : undefined;

      if (!dId) {
        const unitLabel = normalizeBoundaryLabel(
          String((c as any).sourceUnitName || '')
        );
        if (unitLabel) {
          const found = effectiveDistrictBoundaries.find((d) =>
            d.aliases.some((a) => {
              const an = normalizeBoundaryLabel(a);
              return an.length >= 4 && unitLabel.includes(an);
            })
          );
          if (found) dId = found.id;
        }
      }

      if (dId) {
        counts.set(dId, (counts.get(dId) || 0) + 1);
      }
    });

    return counts;
  }, [isCountyScope, allDesaFeatures, effectiveDistrictBoundaries, villages, cases]);

  // Build fallback village point markers when desa GeoJSON polygons are not yet uploaded for a Puskesmas unit
  const fallbackVillagePins = useMemo(() => {
    if (isCountyScope || scopedDesaFeatures.length > 0 || !matchedDistrict) return [];
    const baseList =
      villages.length > 0
        ? villages
        : isAmparitaUnit
        ? VILLAGES_AMPARITA
        : [];

    const valid = baseList
      .filter((v) => v && v.type !== 'Luar Wilayah' && !normalizeVillageKey(v.name).includes('luar'))
      .filter((v) => Array.isArray(v.coordinates) && v.coordinates.length >= 2)
      .map((v) => {
        const [lat, lng] = v.coordinates;
        const count = villageCaseCounts.get(normalizeVillageKey(v.name)) || 0;
        const inside = matchedDistrict.rings.some((ring) => isPointInRing(lat, lng, ring));
        return { id: v.id, name: v.name, lat, lng, count, inside };
      })
      .filter((v) => Number.isFinite(v.lat) && Number.isFinite(v.lng) && v.inside);

    return valid;
  }, [isCountyScope, scopedDesaFeatures.length, matchedDistrict, villages, isAmparitaUnit, villageCaseCounts]);

  // Dimensions & projection
  const svgW = compact ? 380 : 620;
  const svgH = compact ? 235 : 300;

  const activeBBox = useMemo<BBox | null>(() => {
    if (isCountyScope) {
      return computeRingsBBox([effectiveKabupatenRings]);
    }
    if (scopedDesaFeatures.length > 0 && (isCustomUnitBoundary || filteredByUnitVillages)) {
      return computeRingsBBox(scopedDesaFeatures.map((d) => d.rings));
    }
    if (matchedDistrict) {
      return computeRingsBBox([matchedDistrict.rings]);
    }
    return computeRingsBBox([effectiveKabupatenRings]);
  }, [isCountyScope, effectiveKabupatenRings, scopedDesaFeatures, isCustomUnitBoundary, filteredByUnitVillages, matchedDistrict]);

  const projector = useMemo(() => {
    if (!activeBBox) return null;
    return createProjector(activeBBox, svgW, svgH, compact ? 16 : 24);
  }, [activeBBox, svgW, svgH, compact]);

  // Determine top area summary text
  const topAreaSummary = useMemo(() => {
    if (cases.length === 0) {
      return 'Nihil laporan kasus pada periode ini (seluruh wilayah terpantau aman).';
    }

    if (isCountyScope) {
      let bestName = '';
      let bestCount = 0;
      effectiveDistrictBoundaries.forEach((d) => {
        const cnt = districtCaseCounts.get(d.id) || 0;
        if (cnt > bestCount) {
          bestCount = cnt;
          bestName = d.name;
        }
      });
      if (bestName && bestCount > 0) {
        return `Konsentrasi tertinggi tercatat di ${formatKecamatanLabel(bestName)} (${bestCount} kasus).`;
      }
      return `Total ${cases.length} kasus terpantau lintas unit di Kab. Sidenreng Rappang.`;
    }

    if (scopedDesaFeatures.length > 0) {
      let bestName = '';
      let bestCount = 0;
      scopedDesaFeatures.forEach((desa) => {
        const cnt = villageCaseCounts.get(normalizeVillageKey(desa.name)) || 0;
        if (cnt > bestCount) {
          bestCount = cnt;
          bestName = desa.name;
        }
      });
      if (bestName && bestCount > 0) {
        return `Sebaran tertinggi pada periode ini berada di ${bestName} (${bestCount} kasus).`;
      }
    }

    let topVillageName = '';
    let topVillageCount = 0;
    villageCaseCounts.forEach((cnt, key) => {
      if (cnt > topVillageCount) {
        topVillageCount = cnt;
        const foundCase = cases.find((c) => normalizeVillageKey(c.village) === key);
        topVillageName = foundCase?.village || key;
      }
    });
    if (topVillageName && topVillageCount > 0) {
      return `Sebaran tertinggi pada periode ini berada di ${topVillageName} (${topVillageCount} kasus).`;
    }
    return `Total ${cases.length} kasus tercatat pada periode ini.`;
  }, [cases, isCountyScope, effectiveDistrictBoundaries, districtCaseCounts, scopedDesaFeatures, villageCaseCounts]);

  const hasOfficialKab = Boolean(centralBoundaries.kabupaten?.geojson?.features?.length);
  const hasOfficialKec = Boolean(centralBoundaries.kecamatan?.geojson?.features?.length);
  const hasOfficialDesa = Boolean(centralBoundaries.desa?.geojson?.features?.length);

  const scopeTitle = isCountyScope
    ? 'Kab. Sidenreng Rappang (11 Kecamatan)'
    : isCustomUnitBoundary
    ? `Wilayah Kerja (${scopedDesaFeatures.length} area khusus)`
    : filteredByUnitVillages && scopedDesaFeatures.length > 0
    ? `Wilayah Kerja (${scopedDesaFeatures.length} desa/kelurahan)`
    : matchedDistrict
    ? formatKecamatanLabel(matchedDistrict.name)
    : currentUser?.kecamatan
    ? formatKecamatanLabel(currentUser.kecamatan)
    : 'Wilayah Kerja Unit';

  const sourceBadge =
    isCustomUnitBoundary
      ? 'GeoJSON Khusus Unit'
      : (isCountyScope && (hasOfficialKab || hasOfficialKec || hasOfficialDesa)) ||
        (!isCountyScope && (hasOfficialKec || hasOfficialDesa))
      ? 'Batas Resmi GeoJSON'
      : 'Batas GADM 4.1';

  const legendItems = [
    { label: '0 Aman', fill: '#dcfce7', stroke: '#15803d' },
    { label: '1–2 Waspada', fill: '#fde68a', stroke: '#b45309' },
    { label: '3–4 Siaga', fill: '#fdba74', stroke: '#c2410c' },
    { label: '≥5 Tinggi', fill: '#fca5a5', stroke: '#b91c1c' },
  ];

  const showDesaPolygons = scopedDesaFeatures.length > 0;

  return (
    <div
      className={`border border-slate-200 rounded-xl bg-white overflow-hidden break-inside-avoid ${
        compact ? 'p-2' : 'p-3'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-200">
        <div className="flex items-center gap-1.5 min-w-0">
          <MapIcon className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-teal-700 shrink-0`} />
          <span className={`${compact ? 'text-[10px]' : 'text-[11px]'} font-extrabold text-slate-900 uppercase tracking-wide truncate`}>
            Peta Sebaran Kasus • {scopeTitle}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {periodLabel && (
            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
              {periodLabel}
            </span>
          )}
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1">
            <Layers className="w-2.5 h-2.5" />
            <span>{sourceBadge}</span>
          </span>
        </div>
      </div>

      {/* Vector SVG Map */}
      <div className="relative rounded-lg border border-slate-200 bg-sky-50/40 overflow-hidden">
        {projector ? (
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-auto block"
            role="img"
            aria-label={`Peta sebaran kasus ${scopeTitle}`}
            style={{ maxHeight: compact ? '210px' : '270px' }}
          >
            <rect x={0} y={0} width={svgW} height={svgH} fill="#f0f9ff" />

            {/* Subtle grid lines for cartographic feel */}
            <g stroke="#e0f2fe" strokeWidth={0.75}>
              <line x1={svgW * 0.25} y1={0} x2={svgW * 0.25} y2={svgH} />
              <line x1={svgW * 0.5} y1={0} x2={svgW * 0.5} y2={svgH} />
              <line x1={svgW * 0.75} y1={0} x2={svgW * 0.75} y2={svgH} />
              <line x1={0} y1={svgH * 0.33} x2={svgW} y2={svgH * 0.33} />
              <line x1={0} y1={svgH * 0.66} x2={svgW} y2={svgH * 0.66} />
            </g>

            {/* Layer 1: Kabupaten / District polygons */}
            {isCountyScope ? (
              <>
                {/* Base Kabupaten silhouette */}
                <path
                  d={projector.ringsToPath(effectiveKabupatenRings)}
                  fill="#e2e8f0"
                  stroke="#0f766e"
                  strokeWidth={2}
                />

                {/* 11 Kecamatan colored by case count */}
                {effectiveDistrictBoundaries.map((dist) => {
                  const cnt = districtCaseCounts.get(dist.id) || 0;
                  const palette = showDesaPolygons
                    ? { fill: '#ffffff', stroke: '#475569' }
                    : getRiskPalette(cnt);
                  return (
                    <path
                      key={dist.id}
                      d={projector.ringsToPath(dist.rings)}
                      fill={palette.fill}
                      fillOpacity={showDesaPolygons ? 0.55 : 0.92}
                      stroke={palette.stroke}
                      strokeWidth={showDesaPolygons ? 1.1 : 1.2}
                    />
                  );
                })}

                {/* Optional 106 Desa/Kelurahan choropleth overlay */}
                {showDesaPolygons &&
                  scopedDesaFeatures.map((desa) => {
                    const cnt = villageCaseCounts.get(normalizeVillageKey(desa.name)) || 0;
                    const pal = getRiskPalette(cnt);
                    return (
                      <path
                        key={desa.id}
                        d={projector.ringsToPath(desa.rings)}
                        fill={pal.fill}
                        fillOpacity={cnt > 0 ? 0.9 : 0.72}
                        stroke={cnt > 0 ? pal.stroke : '#94a3b8'}
                        strokeWidth={cnt > 0 ? 0.9 : 0.45}
                      />
                    );
                  })}

                {/* Outer Kabupaten border on top */}
                <path
                  d={projector.ringsToPath(effectiveKabupatenRings)}
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth={1.8}
                />

                {/* Permanent crisp labels for Kecamatan */}
                {effectiveDistrictBoundaries.map((dist) => {
                  const [x, y] = projector.project(dist.center[0], dist.center[1]);
                  const cnt = districtCaseCounts.get(dist.id) || 0;
                  const label = shortLabelText(dist.name, compact ? 10 : 14);
                  return (
                    <g key={`lbl-${dist.id}`} transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}>
                      <text
                        x={0}
                        y={-1}
                        textAnchor="middle"
                        fontSize={compact ? 7 : 8.5}
                        fontWeight={800}
                        fill="#0f172a"
                        stroke="#ffffff"
                        strokeWidth={2.4}
                        paintOrder="stroke fill"
                      >
                        {label}
                      </text>
                      {cnt > 0 && (
                        <text
                          x={0}
                          y={compact ? 6.5 : 8.5}
                          textAnchor="middle"
                          fontSize={compact ? 6.5 : 7.5}
                          fontWeight={900}
                          fill="#b91c1c"
                          stroke="#ffffff"
                          strokeWidth={2}
                          paintOrder="stroke fill"
                        >
                          {cnt} kss
                        </text>
                      )}
                    </g>
                  );
                })}
              </>
            ) : (
              <>
                {/* Single-Puskesmas Mode: Strictly render ONLY that unit's work area */}
                {matchedDistrict || (showDesaPolygons && (isCustomUnitBoundary || filteredByUnitVillages)) ? (
                  <>
                    {!isCustomUnitBoundary && !filteredByUnitVillages && matchedDistrict && (
                      <path
                        d={projector.ringsToPath(matchedDistrict.rings)}
                        fill={showDesaPolygons ? '#f8fafc' : '#ecfdf5'}
                        stroke="#0f766e"
                        strokeWidth={2.4}
                      />
                    )}

                    {/* Desa/Kelurahan choropleth polygons belonging strictly to this unit */}
                    {showDesaPolygons &&
                      scopedDesaFeatures.map((desa) => {
                        const cnt = villageCaseCounts.get(normalizeVillageKey(desa.name)) || 0;
                        const pal = getRiskPalette(cnt);
                        return (
                          <path
                            key={desa.id}
                            d={projector.ringsToPath(desa.rings)}
                            fill={pal.fill}
                            fillOpacity={0.92}
                            stroke={pal.stroke}
                            strokeWidth={1.35}
                          />
                        );
                      })}

                    {/* Outer district halo border when showing full kecamatan */}
                    {!isCustomUnitBoundary && !filteredByUnitVillages && matchedDistrict && (
                      <path
                        d={projector.ringsToPath(matchedDistrict.rings)}
                        fill="none"
                        stroke="#0f766e"
                        strokeWidth={2.2}
                      />
                    )}

                    {/* Labels for Desa/Kelurahan polygons */}
                    {showDesaPolygons &&
                      scopedDesaFeatures.map((desa) => {
                        const [x, y] = projector.project(desa.center[0], desa.center[1]);
                        const cnt = villageCaseCounts.get(normalizeVillageKey(desa.name)) || 0;
                        const pal = getRiskPalette(cnt);
                        const label = shortLabelText(desa.name, compact ? 11 : 15);
                        return (
                          <g
                            key={`dlbl-${desa.id}`}
                            transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
                          >
                            <text
                              x={0}
                              y={cnt > 0 ? -1.5 : 2}
                              textAnchor="middle"
                              fontSize={compact ? 7.2 : 9}
                              fontWeight={800}
                              fill="#0f172a"
                              stroke="#ffffff"
                              strokeWidth={2.6}
                              paintOrder="stroke fill"
                            >
                              {label}
                            </text>
                            {cnt > 0 && (
                              <text
                                x={0}
                                y={compact ? 7 : 9}
                                textAnchor="middle"
                                fontSize={compact ? 7 : 8}
                                fontWeight={900}
                                fill={pal.text}
                                stroke="#ffffff"
                                strokeWidth={2.2}
                                paintOrder="stroke fill"
                              >
                                {cnt} kasus
                              </text>
                            )}
                          </g>
                        );
                      })}

                    {/* Fallback village office pins with case badges if desa GeoJSON not yet uploaded */}
                    {!showDesaPolygons &&
                      fallbackVillagePins.map((pin) => {
                        const [x, y] = projector.project(pin.lat, pin.lng);
                        const pal = getRiskPalette(pin.count);
                        const r = pin.count >= 5 ? 9.5 : pin.count >= 3 ? 8.5 : pin.count >= 1 ? 7.5 : 5;
                        return (
                          <g
                            key={`pin-${pin.id}`}
                            transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
                          >
                            <circle
                              cx={0}
                              cy={0}
                              r={r}
                              fill={pal.fill}
                              stroke={pal.stroke}
                              strokeWidth={1.6}
                            />
                            {pin.count > 0 && (
                              <text
                                x={0}
                                y={compact ? 2.5 : 3}
                                textAnchor="middle"
                                fontSize={compact ? 7 : 8}
                                fontWeight={900}
                                fill={pal.text}
                              >
                                {pin.count}
                              </text>
                            )}
                            <text
                              x={0}
                              y={r + (compact ? 7.5 : 9)}
                              textAnchor="middle"
                              fontSize={compact ? 6.8 : 8.2}
                              fontWeight={800}
                              fill="#0f172a"
                              stroke="#ffffff"
                              strokeWidth={2.4}
                              paintOrder="stroke fill"
                            >
                              {shortLabelText(pin.name, compact ? 11 : 14)}
                            </text>
                          </g>
                        );
                      })}

                    {/* Center fallback label if neither desa polygons nor pins exist */}
                    {!showDesaPolygons && fallbackVillagePins.length === 0 && (
                      <text
                        x={svgW / 2}
                        y={svgH / 2}
                        textAnchor="middle"
                        fontSize={compact ? 9 : 11}
                        fontWeight={800}
                        fill="#0f766e"
                        stroke="#ffffff"
                        strokeWidth={3}
                        paintOrder="stroke fill"
                      >
                        {matchedDistrict ? formatKecamatanLabel(matchedDistrict.name) : 'Wilayah Kerja'} ({cases.length} kasus)
                      </text>
                    )}
                  </>
                ) : (
                  <path
                    d={projector.ringsToPath(effectiveKabupatenRings)}
                    fill="#dcfce7"
                    stroke="#0f766e"
                    strokeWidth={2}
                  />
                )}
              </>
            )}

            {/* North Arrow (U) */}
            <g transform={`translate(${svgW - 22}, 22)`}>
              <circle cx={0} cy={0} r={11} fill="#ffffff" fillOpacity={0.92} stroke="#cbd5e1" strokeWidth={0.9} />
              <polygon points="0,-7 3.5,3 0,1 -3.5,3" fill="#0f766e" />
              <text x={0} y={8.5} textAnchor="middle" fontSize={5.5} fontWeight={900} fill="#0f172a">
                U
              </text>
            </g>
          </svg>
        ) : (
          <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-1">
            <Compass className="w-5 h-5 text-slate-400" />
            <span>Memuat peta administrasi...</span>
          </div>
        )}
      </div>

      {/* Legend & concise summary */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[9.5px] leading-snug">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-bold text-slate-700">Legenda Kasus:</span>
          {legendItems.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1 text-slate-700 font-semibold">
              <span
                className="inline-block w-2.5 h-2.5 rounded-xs border"
                style={{ backgroundColor: item.fill, borderColor: item.stroke }}
              />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
        <span className="text-slate-600 font-medium">{topAreaSummary}</span>
      </div>
    </div>
  );
};
