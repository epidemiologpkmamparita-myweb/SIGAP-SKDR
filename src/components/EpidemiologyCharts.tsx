import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  PieChart as PieIcon,
  BarChart3,
  Users,
  Info,
  Calendar,
} from 'lucide-react';
import {
  WeeklyTrendPoint,
  DiseaseDistributionItem,
  VillageDistributionItem,
  DemographicDistributionItem,
  normalizeVillageKey,
} from '../utils/epidemiology';
import {
  computeTrendAnalysis,
  computeDiseasePieConclusion,
  computeVillageBarConclusion,
  computeDemographicBarConclusion,
} from '../utils/bulletinAnalysis';
import { useMasterVillages } from '../utils/villageStorage';

interface EpidemiologyChartsProps {
  trendData: WeeklyTrendPoint[];
  diseaseData: DiseaseDistributionItem[];
  villageData: VillageDistributionItem[];
  demographicData: DemographicDistributionItem[];
  periodLabel: string;
  villageAlertCounts?: Record<string, number>;
  chartNarratives?: {
    trendCurveAnalysis?: string;
    diseasePieAnalysis?: string;
    villageBarAnalysis?: string;
    demographicBarAnalysis?: string;
  };
  compact?: boolean;
}

export const EpidemiologyCharts: React.FC<EpidemiologyChartsProps> = ({
  trendData,
  diseaseData,
  villageData,
  demographicData,
  periodLabel,
  villageAlertCounts = {},
  chartNarratives,
  compact = false,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'curve' | 'pie' | 'village' | 'demography'>('all');
  const [hoveredPoint, setHoveredPoint] = useState<WeeklyTrendPoint | null>(null);
  const masterVillages = useMasterVillages();

  // Compute real data-driven conclusions and trend direction
  const totalDiseaseCount = useMemo(
    () => diseaseData.reduce((acc, curr) => acc + curr.count, 0),
    [diseaseData]
  );

  const trendSummary = useMemo(() => computeTrendAnalysis(trendData), [trendData]);
  const pieConclusion = useMemo(
    () => computeDiseasePieConclusion(diseaseData, totalDiseaseCount),
    [diseaseData, totalDiseaseCount]
  );
  const villageConclusion = useMemo(
    () => computeVillageBarConclusion(villageData, totalDiseaseCount),
    [villageData, totalDiseaseCount]
  );
  const demoConclusion = useMemo(
    () => computeDemographicBarConclusion(demographicData, totalDiseaseCount),
    [demographicData, totalDiseaseCount]
  );

  // Math for Curve (Epi-Curve SVG)
  const maxTrendVal = Math.max(
    ...trendData.map((d) => Math.max(d.total, d.nabEstimated, 6)),
    10
  );
  const svgWidth = 700;
  const svgHeight = compact ? 185 : 220;
  const padLeft = 38;
  const padRight = 22;
  const padTop = 22;
  const padBottom = 30;
  const chartW = svgWidth - padLeft - padRight;
  const chartH = svgHeight - padTop - padBottom;

  const getX = (index: number) => {
    if (trendData.length <= 1) return padLeft + chartW / 2;
    return padLeft + (index / (trendData.length - 1)) * chartW;
  };

  const getY = (val: number) => {
    return padTop + chartH - (val / maxTrendVal) * chartH;
  };

  const totalPointsStr = trendData.map((d, i) => `${getX(i)},${getY(d.total)}`).join(' ');
  const nabPointsStr = trendData.map((d, i) => `${getX(i)},${getY(d.nabEstimated)}`).join(' ');
  const dbdPointsStr = trendData.map((d, i) => `${getX(i)},${getY(d.dbd)}`).join(' ');
  const diarePointsStr = trendData.map((d, i) => `${getX(i)},${getY(d.diare)}`).join(' ');

  const areaPathStr =
    trendData.length > 1
      ? `M ${getX(0)},${padTop + chartH} ` +
        trendData.map((d, i) => `L ${getX(i)},${getY(d.total)}`).join(' ') +
        ` L ${getX(trendData.length - 1)},${padTop + chartH} Z`
      : '';

  // Math for Pie / Donut SVG
  const topDiseases = diseaseData.slice(0, 6);
  const topShownSum = topDiseases.reduce((s, d) => s + d.count, 0);
  const otherDiseasesCount = Math.max(0, totalDiseaseCount - topShownSum);

  const donutSlices = useMemo(() => {
    if (totalDiseaseCount === 0) return [];
    const base = topDiseases.map((d) => ({
      code: d.code,
      name: d.name,
      count: d.count,
      percentage: d.percentage,
      color: d.color,
    }));
    if (otherDiseasesCount > 0) {
      base.push({
        code: 'LAIN',
        name: 'Penyakit Lainnya',
        count: otherDiseasesCount,
        percentage: Math.round((otherDiseasesCount / totalDiseaseCount) * 1000) / 10,
        color: '#64748B',
      });
    }

    let cumFraction = 0;
    return base.map((item) => {
      const fraction = item.count / totalDiseaseCount;
      const startFraction = cumFraction;
      cumFraction += fraction;
      return {
        ...item,
        fraction,
        startFraction,
        endFraction: cumFraction,
      };
    });
  }, [topDiseases, otherDiseasesCount, totalDiseaseCount]);

  const polarToCartesian = (fraction: number, radius = 1) => {
    const angle = 2 * Math.PI * fraction - Math.PI / 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  };

  const maxVillageVal = Math.max(...villageData.map((v) => v.count), 1);
  const activeVillageList = villageData.filter((v) => v.count > 0);
  const avgActiveVillageCount =
    activeVillageList.length > 0
      ? activeVillageList.reduce((sum, v) => sum + v.count, 0) / activeVillageList.length
      : 0;

  const maxDemoVal = Math.max(...demographicData.map((d) => d.total), 1);

  const directionBadgeClasses =
    trendSummary.tone === 'rose'
      ? 'bg-rose-50 text-rose-800 border-rose-300'
      : trendSummary.tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
      : 'bg-amber-50 text-amber-800 border-amber-300';

  const trendBoxClasses =
    trendSummary.tone === 'rose'
      ? 'bg-rose-50/80 border-rose-200 text-rose-950'
      : trendSummary.tone === 'emerald'
      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
      : 'bg-amber-50/80 border-amber-200 text-amber-950';

  const padClass = compact ? 'p-3.5' : 'p-5';
  const narrativeFontClass = compact ? 'text-[10px] leading-snug' : 'text-[11px] leading-snug';

  return (
    <div className={compact ? 'space-y-3.5' : 'space-y-5'}>
      {/* Navigation Sub-Tabs (Hidden in compact bulletin print layout) */}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 no-print">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-white text-emerald-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Diagram Terpadu
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('curve')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'curve'
                  ? 'bg-white text-emerald-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
              <span>1. Kurva Tren</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pie')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'pie'
                  ? 'bg-white text-emerald-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PieIcon className="w-3.5 h-3.5 text-blue-700" />
              <span>2. Diagram Lingkaran</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('village')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'village'
                  ? 'bg-white text-emerald-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-amber-700" />
              <span>3. Diagram Wilayah</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('demography')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'demography'
                  ? 'bg-white text-emerald-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-indigo-700" />
              <span>4. Diagram Usia &amp; Gender</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-600 font-mono bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-slate-500" />
            <span>
              Periode: <strong>{periodLabel}</strong>
            </span>
          </div>
        </div>
      )}

      {/* 1. Kurva Epidemiologi (Grafik Garis & Kurva Tren Mingguan) */}
      {(activeTab === 'all' || activeTab === 'curve') && (
        <div data-pdf-block className={`bg-white rounded-xl border border-slate-200 ${padClass}`}>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-2.5">
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <div className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-800 flex items-center justify-center border border-emerald-200 shrink-0">
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  Grafik 1: Kurva Tren Kasus Mingguan &amp; NAB (Batas Aman Mingguan)
                </h4>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${directionBadgeClasses}`}
                >
                  {trendSummary.direction === 'Meningkat' ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : trendSummary.direction === 'Menurun' ? (
                    <TrendingDown className="w-3 h-3" />
                  ) : (
                    <Minus className="w-3 h-3" />
                  )}
                  <span>Tren: {trendSummary.direction}</span>
                </span>
              </div>
              <p className="text-[10.5px] text-slate-600 mt-0.5 ml-8">
                Perubahan jumlah warga sakit tiap minggu dibandingkan garis batas aman (NAB) pada {periodLabel}
              </p>
            </div>

            {/* High-Contrast Color Legend */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-semibold ml-8 sm:ml-0">
              <span className="flex items-center gap-1 text-emerald-800">
                <span className="w-3 h-1 bg-emerald-700 rounded"></span>
                <span>Total Kasus</span>
              </span>
              <span className="flex items-center gap-1 text-amber-800">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-600"></span>
                <span>Batas Aman (NAB)</span>
              </span>
              <span className="flex items-center gap-1 text-rose-800">
                <span className="w-2.5 h-1 bg-rose-700 rounded"></span>
                <span>DBD</span>
              </span>
              <span className="flex items-center gap-1 text-blue-800">
                <span className="w-2.5 h-1 bg-blue-700 rounded"></span>
                <span>Diare Akut</span>
              </span>
            </div>
          </div>

          {/* SVG Epi Curve Canvas */}
          <div className="relative w-full overflow-x-auto print:overflow-visible">
            <div className="min-w-[540px] print:min-w-0 print:w-full">
              <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className={`w-full ${compact ? 'h-40' : 'h-48'} select-none`}>
                <defs>
                  <linearGradient id="bulletinCurveFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#047857" stopOpacity="0.20" />
                    <stop offset="100%" stopColor="#047857" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Grid Lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                  const yVal = padTop + chartH * ratio;
                  const countLabel = Math.round(maxTrendVal * (1 - ratio));
                  return (
                    <g key={idx}>
                      <line
                        x1={padLeft}
                        y1={yVal}
                        x2={svgWidth - padRight}
                        y2={yVal}
                        stroke="#E2E8F0"
                        strokeDasharray={idx === 4 ? '' : '3 3'}
                      />
                      <text
                        x={padLeft - 8}
                        y={yVal + 3}
                        fontSize="10"
                        fill="#475569"
                        textAnchor="end"
                        fontFamily="monospace"
                      >
                        {countLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Shaded Area */}
                {areaPathStr && <path d={areaPathStr} fill="url(#bulletinCurveFill)" />}

                {/* NAB Threshold Line (High-contrast Dashed Amber) */}
                {trendData.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#D97706"
                    strokeWidth="2"
                    strokeDasharray="5 3"
                    points={nabPointsStr}
                  />
                )}

                {/* Disease Specific Lines */}
                {trendData.length > 1 && (
                  <>
                    <polyline fill="none" stroke="#BE123C" strokeWidth="1.6" points={dbdPointsStr} />
                    <polyline fill="none" stroke="#1D4ED8" strokeWidth="1.6" points={diarePointsStr} />
                    <polyline fill="none" stroke="#047857" strokeWidth="2.6" points={totalPointsStr} />
                  </>
                )}

                {/* Data Points */}
                {trendData.map((d, i) => {
                  const x = getX(i);
                  const y = getY(d.total);
                  const isPeak = d.total >= maxTrendVal && d.total > 0;
                  const isAlertPoint = d.alertCount > 0 || d.total > d.nabEstimated;

                  return (
                    <g
                      key={i}
                      className="cursor-pointer group"
                      onMouseEnter={() => setHoveredPoint(d)}
                      onMouseLeave={() => setHoveredPoint(null)}
                    >
                      <line
                        x1={x}
                        y1={padTop}
                        x2={x}
                        y2={padTop + chartH}
                        stroke="#CBD5E1"
                        strokeDasharray="2 2"
                        className="opacity-0 group-hover:opacity-100 transition-opacity"
                      />

                      <circle
                        cx={x}
                        cy={y}
                        r={isAlertPoint ? '5' : '4'}
                        fill={isAlertPoint ? '#BE123C' : '#047857'}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />

                      <text
                        x={x}
                        y={padTop + chartH + 17}
                        fontSize="10"
                        fill="#334155"
                        textAnchor="middle"
                        fontFamily="monospace"
                        fontWeight={isPeak ? 'bold' : 'normal'}
                      >
                        {d.label}
                      </text>

                      {(isPeak || isAlertPoint || trendData.length <= 14) && (
                        <text
                          x={x}
                          y={y - 8}
                          fontSize="9.5"
                          fill={isAlertPoint ? '#BE123C' : '#047857'}
                          fontWeight="bold"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {d.total}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Hover Tooltip */}
          {hoveredPoint && (
            <div className="mt-1.5 bg-slate-900 text-white p-2 rounded-lg text-[11px] flex flex-wrap items-center justify-between gap-2 no-print">
              <span className="font-bold text-emerald-300 font-mono">
                Rincian {hoveredPoint.label} (Minggu ke-{hoveredPoint.week}):
              </span>
              <div className="flex items-center flex-wrap gap-3">
                <span>
                  Total: <strong>{hoveredPoint.total} kasus</strong>
                </span>
                <span className="text-emerald-300 font-semibold">Baru: {hoveredPoint.newCount}</span>
                <span className="text-rose-300 font-semibold">Alert: {hoveredPoint.alertCount}</span>
                <span className="text-rose-200">DBD: {hoveredPoint.dbd}</span>
                <span className="text-sky-200">Diare: {hoveredPoint.diare}</span>
              </div>
            </div>
          )}

          {/* Mandatory Trend Direction & Citizen Meaning Explanation */}
          <div className={`mt-2.5 border rounded-lg p-2.5 flex items-start gap-2 ${trendBoxClasses}`}>
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div className={narrativeFontClass}>
              <span className="font-bold">Penjelasan Grafik &amp; Arah Tren ({trendSummary.direction}): </span>
              <span className="text-slate-800">
                {chartNarratives?.trendCurveAnalysis || trendSummary.fullText}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Grid for Diagram 2 (Lingkaran Penyakit) & Diagram 3 (Batang Wilayah) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 2. Diagram Lingkaran Distribusi Penyakit */}
        {(activeTab === 'all' || activeTab === 'pie') && (
          <div data-pdf-block className={`bg-white rounded-xl border border-slate-200 ${padClass} flex flex-col justify-between`}>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <div className="w-6 h-6 rounded-md bg-blue-50 text-blue-800 flex items-center justify-center border border-blue-200 shrink-0">
                  <PieIcon className="w-3.5 h-3.5" />
                </div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  Diagram 2: Diagram Lingkaran Jenis Penyakit
                </h4>
              </div>
              <p className="text-[10.5px] text-slate-600 mb-3 ml-8">
                Perbandingan persentase tiap penyakit pada {periodLabel} (Total: {totalDiseaseCount} kasus)
              </p>

              {diseaseData.length === 0 || totalDiseaseCount === 0 ? (
                <div className="py-6 px-4 text-center rounded-xl bg-slate-50 border border-slate-200">
                  <PieIcon className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
                  <p className="font-bold text-slate-800 text-xs">Belum Ada Data Penyakit (0 Kasus)</p>
                  <p className="text-[10.5px] text-slate-500 mt-0.5">
                    Proporsi diagram lingkaran akan tergambar otomatis setelah ada laporan masuk.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Actual SVG Donut Chart */}
                  <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                    <svg viewBox="-1.12 -1.12 2.24 2.24" className="w-full h-full">
                      {donutSlices.map((slice) => {
                        if (slice.fraction >= 0.999) {
                          return (
                            <circle
                              key={slice.code}
                              cx={0}
                              cy={0}
                              r={1}
                              fill={slice.color}
                              stroke="#FFFFFF"
                              strokeWidth="0.03"
                            />
                          );
                        }
                        const [startX, startY] = polarToCartesian(slice.startFraction, 1);
                        const [endX, endY] = polarToCartesian(slice.endFraction, 1);
                        const largeArcFlag = slice.fraction > 0.5 ? 1 : 0;
                        const pathData = [
                          `M ${startX} ${startY}`,
                          `A 1 1 0 ${largeArcFlag} 1 ${endX} ${endY}`,
                          `L 0 0`,
                        ].join(' ');
                        return (
                          <path
                            key={slice.code}
                            d={pathData}
                            fill={slice.color}
                            stroke="#FFFFFF"
                            strokeWidth="0.03"
                          />
                        );
                      })}
                      {/* Inner White Ring */}
                      <circle cx={0} cy={0} r={0.58} fill="#FFFFFF" />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                      <span className="text-base font-black text-slate-900 font-mono tabular-nums leading-none">
                        {totalDiseaseCount}
                      </span>
                      <span className="text-[9px] font-semibold text-slate-500 mt-0.5">Kasus</span>
                    </div>
                  </div>

                  {/* Proportional Color Legend Bars */}
                  <div className="flex-1 w-full space-y-2">
                    {donutSlices.map((item) => (
                      <div key={item.code} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-800 flex items-center gap-1.5 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: item.color }}
                            ></span>
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-700 shrink-0">
                            <strong className="text-slate-900">{item.count}</strong> ({item.percentage}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${item.percentage}%`,
                              backgroundColor: item.color,
                            }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Direct Conclusion Sentence for Citizens */}
            <div className="mt-3 bg-blue-50/80 border border-blue-200 rounded-lg p-2.5 text-blue-950 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-blue-800 shrink-0 mt-0.5" />
              <div className={narrativeFontClass}>
                <span className="font-bold text-blue-900">Penjelasan Diagram Lingkaran: </span>
                <span className="text-slate-800">
                  {chartNarratives?.diseasePieAnalysis || pieConclusion}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 3. Diagram Batang Sebaran Kasus per Desa/Kelurahan */}
        {(activeTab === 'all' || activeTab === 'village') && (
          <div data-pdf-block className={`bg-white rounded-xl border border-slate-200 ${padClass} flex flex-col justify-between`}>
            <div>
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-amber-50 text-amber-800 flex items-center justify-center border border-amber-200 shrink-0">
                    <BarChart3 className="w-3.5 h-3.5" />
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                    Diagram 3: Diagram Batang Sebaran Desa/Kelurahan
                  </h4>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 ml-8 mb-3">
                <p className="text-[10.5px] text-slate-600">
                  Perbandingan jumlah warga sakit di wilayah kerja Puskesmas
                </p>
                <div className="flex items-center gap-2 text-[9.5px] font-semibold">
                  <span className="flex items-center gap-1 text-rose-800">
                    <span className="w-2 h-2 rounded-xs bg-rose-700"></span>Waspada
                  </span>
                  <span className="flex items-center gap-1 text-amber-800">
                    <span className="w-2 h-2 rounded-xs bg-amber-600"></span>Pantau
                  </span>
                  <span className="flex items-center gap-1 text-emerald-800">
                    <span className="w-2 h-2 rounded-xs bg-emerald-700"></span>Terkendali
                  </span>
                </div>
              </div>

              {villageData.every((v) => v.count === 0) ? (
                <div className="py-6 px-4 text-center rounded-xl bg-slate-50 border border-slate-200">
                  <BarChart3 className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
                  <p className="font-bold text-slate-800 text-xs">0 Kasus di Seluruh Wilayah Kerja</p>
                  <p className="text-[10.5px] text-slate-500 mt-0.5">
                    Semua desa/kelurahan sementara melaporkan nol kasus (Zero Report) pada periode ini.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {villageData.map((v) => {
                    const barWidth = maxVillageVal > 0 ? (v.count / maxVillageVal) * 100 : 0;
                    const matchedVillage = masterVillages.find(
                      (mv) =>
                        mv.name.toLowerCase() === v.village.toLowerCase() &&
                        (!v.sourceUnitId || mv.sourceUnitId === v.sourceUnitId)
                    );
                    const isCustom = matchedVillage?.isCustom;
                    const vAlertCnt = villageAlertCounts[normalizeVillageKey(v.village)] || 0;
                    const rowKey = v.sourceUnitId ? `${v.sourceUnitId}::${v.village}` : v.village;

                    // Consistent high-contrast semantic colors per case status
                    let barColor = '#CBD5E1'; // 0 cases
                    let countClass = 'text-slate-600';
                    if (vAlertCnt > 0) {
                      barColor = '#BE123C'; // Crimson - Alert priority
                      countClass = 'text-rose-800';
                    } else if (v.count > avgActiveVillageCount && v.count > 0) {
                      barColor = '#D97706'; // Amber - Above average, monitor closely
                      countClass = 'text-amber-800';
                    } else if (v.count > 0) {
                      barColor = '#047857'; // Emerald - Controlled routine level
                      countClass = 'text-emerald-800';
                    }

                    return (
                      <div key={rowKey} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px] gap-2">
                          <span className="font-semibold text-slate-800 flex items-center gap-1 truncate">
                            <span className="truncate">
                              {v.village}
                              {v.sourceUnitName && (
                                <span className="ml-1 text-[9.5px] font-medium text-teal-700">
                                  ({v.sourceUnitName})
                                </span>
                              )}
                            </span>
                          </span>
                          <div className="flex items-center gap-1.5 font-mono tabular-nums text-[10.5px] shrink-0">
                            {vAlertCnt > 0 && (
                              <span className="text-rose-800 font-bold">{vAlertCnt} Alert</span>
                            )}
                            <span className={`font-bold ${countClass}`}>{v.count} kasus</span>
                            <span className="text-slate-500">({v.percentage}%)</span>
                          </div>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${barWidth}%`, backgroundColor: barColor }}
                          ></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Direct Conclusion Sentence for Village Bar Chart */}
            <div className="mt-3 bg-amber-50/80 border border-amber-200 rounded-lg p-2.5 text-amber-950 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-amber-800 shrink-0 mt-0.5" />
              <div className={narrativeFontClass}>
                <span className="font-bold text-amber-900">Penjelasan Diagram Batang Wilayah: </span>
                <span className="text-slate-800">
                  {chartNarratives?.villageBarAnalysis || villageConclusion}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. Diagram Demografi: Kelompok Umur & Gender */}
      {(activeTab === 'all' || activeTab === 'demography') && (
        <div data-pdf-block className={`bg-white rounded-xl border border-slate-200 ${padClass}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-sky-50 text-sky-800 flex items-center justify-center border border-sky-200 shrink-0">
                  <Users className="w-3.5 h-3.5" />
                </div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  Diagram 4: Diagram Batang Kelompok Umur &amp; Jenis Kelamin
                </h4>
              </div>
              <p className="text-[10.5px] text-slate-600 mt-0.5 ml-8">
                Perbandingan usia warga yang sakit serta jumlah laki-laki dan perempuan
              </p>
            </div>

            <div className="flex items-center gap-3.5 text-[11px] font-bold ml-8 sm:ml-0">
              <span className="flex items-center gap-1.5 text-sky-800">
                <span className="w-3 h-3 rounded-xs bg-sky-700"></span>
                <span>Laki-laki (L)</span>
              </span>
              <span className="flex items-center gap-1.5 text-rose-800">
                <span className="w-3 h-3 rounded-xs bg-rose-700"></span>
                <span>Perempuan (P)</span>
              </span>
            </div>
          </div>

          {/* Demographic Bars */}
          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5 pt-1">
            {demographicData.map((item) => (
              <div
                key={item.ageGroup}
                className={`bg-slate-50 ${compact ? 'p-1.5 min-h-[104px]' : 'p-2 min-h-[126px]'} rounded-lg border border-slate-200 flex flex-col items-center justify-between text-center`}
              >
                <span className="font-bold font-mono tabular-nums text-[11px] text-slate-900">
                  {item.total}
                </span>

                <div className={`w-6 ${compact ? 'h-12' : 'h-16'} bg-slate-200/80 rounded-xs flex flex-col justify-end overflow-hidden my-1`}>
                  <div
                    className="w-full bg-rose-700"
                    style={{ height: `${(item.female / maxDemoVal) * 100}%` }}
                    title={`Perempuan: ${item.female}`}
                  ></div>
                  <div
                    className="w-full bg-sky-700"
                    style={{ height: `${(item.male / maxDemoVal) * 100}%` }}
                    title={`Laki-laki: ${item.male}`}
                  ></div>
                </div>

                <span className="text-[9px] font-semibold text-slate-700 leading-tight">
                  {item.ageGroup}
                </span>

                <div className="flex items-center gap-0.5 text-[8.5px] font-mono tabular-nums mt-0.5">
                  <span className="text-sky-800 font-bold">{item.male}L</span>
                  <span className="text-slate-400">/</span>
                  <span className="text-rose-800 font-bold">{item.female}P</span>
                </div>
              </div>
            ))}
          </div>

          {/* Direct Conclusion Sentence for Demographic Chart */}
          <div className="mt-2.5 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-sky-800 shrink-0 mt-0.5" />
            <div className={narrativeFontClass}>
              <span className="font-bold text-slate-900">Penjelasan Diagram Demografi: </span>
              <span className="text-slate-700">
                {chartNarratives?.demographicBarAnalysis || demoConclusion}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
