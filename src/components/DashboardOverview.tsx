import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  TrendingUp,
  ShieldCheck,
  MapPin,
  Users,
  Activity,
  Calendar,
  Layers,
  Clock,
  Sparkles,
  FileText,
  CheckCircle2,
} from 'lucide-react';
import { SkdrCase, WeeklyAlert, User } from '../types';
import { CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import { normalizeAgeGroup, OFFICIAL_STANDARD_AGE_GROUPS, getCaseCategory, calculateWeeklyAlerts, getEpiWeekDetails, computeWeeklyNab } from '../utils/epidemiology';
import { getPuskesmasDisplayName } from '../utils/puskesmasFormatter';
import { InteractiveEpiMap } from './InteractiveEpiMap';
import { useMasterVillages } from '../utils/villageStorage';
import {
  useDashboardTheme,
  getReadableTextOn,
  getMutedTextOn,
  hexToRgba,
  isDarkColor,
} from '../utils/dashboardTheme';

interface DashboardOverviewProps {
  cases: SkdrCase[];
  alerts: WeeklyAlert[];
  currentUser?: User;
  onOpenNewCase: (targetWeek?: number, categoryMode?: 'Kasus Baru' | 'Kasus Alert') => void;
  onOpenUpload: (targetWeek?: number, categoryMode?: 'auto' | 'Kasus Baru' | 'Kasus Alert') => void;
  onOpenAiPanel: () => void;
  onOpenBulletin: (targetWeek?: number) => void;
  onOpenEpiCalendar?: () => void;
  onOpenDiseaseCatalog?: () => void;
  onOpenVillageManagement?: () => void;
  onViewCaseTable: (filter?: { village?: string; diseaseCode?: string; category?: string }) => void;
  onTogglePE?: (caseId: string) => void;
  onNavigateToAlertData?: () => void;
  isAggregateMode?: boolean;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  cases,
  currentUser,
  onOpenNewCase,
  onOpenUpload,
  onOpenAiPanel,
  onOpenBulletin,
  onOpenEpiCalendar,
  onOpenVillageManagement,
  onViewCaseTable,
  onTogglePE,
  onNavigateToAlertData,
  isAggregateMode = false,
}) => {
  const masterVillages = useMasterVillages();
  const theme = useDashboardTheme();

  const isDarkCard = isDarkColor(theme.cardBg);
  const cardText = getReadableTextOn(theme.cardBg);
  const cardMuted = getMutedTextOn(theme.cardBg);
  const cardSubtleBg = isDarkCard ? 'rgba(15, 23, 42, 0.48)' : 'rgba(248, 250, 252, 0.9)';
  const primaryText = getReadableTextOn(theme.primaryColor);

  // Pilihan Minggu Analisis di Dashboard (default 'all' agar seluruh data input/upload langsung tampil)
  const [dashboardWeek, setDashboardWeek] = useState<number | 'all'>('all');

  // Data Kasus Alert yang di-input / di-upload melalui Fitur Input Data
  const allInputAlertCases = useMemo(() => {
    return cases.filter((c) => getCaseCategory(c) === 'Kasus Alert');
  }, [cases]);
  const totalAlertCount = allInputAlertCases.length;

  // Sinyal Alert dihitung secara dinamis berdasarkan minggu yang dipilih (lintas tahun)
  const activeAlerts = useMemo(() => {
    return calculateWeeklyAlerts(cases, dashboardWeek, 0);
  }, [cases, dashboardWeek]);

  // Data kasus berdasarkan minggu (saat 'all', tampilkan seluruh kasus agar tidak tersembunyi oleh tahun/minggu)
  const currentWeekCases = useMemo(() => {
    if (dashboardWeek === 'all') {
      return cases;
    }
    return cases.filter((c) => Number(c.epiWeek) === Number(dashboardWeek));
  }, [cases, dashboardWeek]);

  const previousWeekCases = useMemo(() => {
    if (dashboardWeek === 'all') return [];
    const prevWeek = dashboardWeek - 1;
    if (prevWeek < 1) return [];
    return cases.filter((c) => Number(c.epiWeek) === prevWeek);
  }, [cases, dashboardWeek]);

  // Dua Jenis Data IBS: 1. Kasus Baru, 2. Kasus Alert
  const currentNewCases = useMemo(() => currentWeekCases.filter((c) => getCaseCategory(c) === 'Kasus Baru'), [currentWeekCases]);
  const currentAlertCases = useMemo(() => currentWeekCases.filter((c) => getCaseCategory(c) === 'Kasus Alert'), [currentWeekCases]);

  const normalizeVillageKey = (name?: string) =>
    String(name || '')
      .toLowerCase()
      .replace(/\b(kelurahan|kel\.?|desa)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  // Group cases by village (Wilayah Kerja definitif Puskesmas Amparita)
  const casesByVillage = useMemo(() => {
    return masterVillages
      .filter((v) => v.id !== 'v-10' && v.type !== 'Luar Wilayah')
      .map((village) => {
        const vNorm = normalizeVillageKey(village.name);
        const villageCases = currentWeekCases.filter(
          (c) => c.village === village.name || normalizeVillageKey(c.village) === vNorm
        );
        const hasAlert = activeAlerts.some(
          (a) => (a.village === village.name || normalizeVillageKey(a.village) === vNorm) && a.status === 'ALERT_KLB'
        );
        const hasWarning = activeAlerts.some(
          (a) => (a.village === village.name || normalizeVillageKey(a.village) === vNorm) && a.status === 'WASPADA'
        );
        const uploadAlertCount = activeAlerts.filter(
          (a) => a.source === 'upload_alert' && (a.village === village.name || normalizeVillageKey(a.village) === vNorm)
        ).length;
        return {
          village,
          count: villageCases.length,
          hasAlert,
          hasWarning,
          uploadAlertCount,
          cases: villageCases,
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [currentWeekCases, activeAlerts, masterVillages]);

  // Cases residing outside the mapped work area (reconciles village list sum with Total Kasus KPI)
  const outsideWorkAreaCount = useMemo(() => {
    const insideNorms = new Set(casesByVillage.map((v) => normalizeVillageKey(v.village.name)));
    const insideNames = new Set(casesByVillage.map((v) => v.village.name));
    return currentWeekCases.filter(
      (c) => !insideNames.has(c.village) && !insideNorms.has(normalizeVillageKey(c.village))
    ).length;
  }, [currentWeekCases, casesByVillage]);

  // Group cases by disease
  const diseaseCounts = useMemo(() => {
    return currentWeekCases.reduce<Record<string, { count: number; name: string; code: string }>>((acc, c) => {
      if (!acc[c.diseaseCode]) {
        acc[c.diseaseCode] = { count: 0, name: c.diseaseName, code: c.diseaseCode };
      }
      acc[c.diseaseCode].count++;
      return acc;
    }, {});
  }, [currentWeekCases]);

  const sortedDiseases = useMemo(() => {
    return Object.values(diseaseCounts).sort((a, b) => b.count - a.count);
  }, [diseaseCounts]);

  // Weekly Trend for last 5 weeks dynamically centered on latest week in cases (or selected week)
  const latestDataWeek = useMemo(() => {
    if (cases.length === 0) return CURRENT_EPI_WEEK;
    const weeks = cases.map((c) => Number(c.epiWeek) || 0).filter((w) => w >= 1 && w <= 53);
    return weeks.length > 0 ? Math.max(...weeks) : CURRENT_EPI_WEEK;
  }, [cases]);

  const baseWeek = dashboardWeek === 'all' ? latestDataWeek : dashboardWeek;
  const effectiveEndWeek = Math.min(53, Math.max(5, baseWeek));

  // Single-pass O(N) weekly trend aggregation for the last 5 weeks
  const weeklyTrends = useMemo(() => {
    const startW = effectiveEndWeek - 4;
    const buckets = new Map<number, { count: number; newCount: number; alertCount: number }>();
    for (let w = startW; w <= effectiveEndWeek; w++) {
      buckets.set(w, { count: 0, newCount: 0, alertCount: 0 });
    }
    for (const c of cases) {
      const w = Number(c.epiWeek);
      const bucket = buckets.get(w);
      if (!bucket) continue;
      bucket.count++;
      if (getCaseCategory(c) === 'Kasus Alert') bucket.alertCount++;
      else bucket.newCount++;
    }
    return Array.from(buckets.entries()).map(([w, stats]) => ({
      week: `W${w < 10 ? '0' + w : w}`,
      weekNum: w,
      count: stats.count,
      newCount: stats.newCount,
      alertCount: stats.alertCount,
      nab: computeWeeklyNab(cases, w),
    }));
  }, [cases, effectiveEndWeek]);

  const activeNab = weeklyTrends[weeklyTrends.length - 1]?.nab ?? computeWeeklyNab(cases, effectiveEndWeek);

  // Single-pass O(N) demographic breakdown (official SKDR age groups & gender)
  const { ageGroupCounts, maleTotal, femaleTotal } = useMemo(() => {
    const groupMap = new Map<string, { male: number; female: number }>();
    for (const g of OFFICIAL_STANDARD_AGE_GROUPS) {
      groupMap.set(g, { male: 0, female: 0 });
    }
    let maleCnt = 0;
    let femaleCnt = 0;
    for (const c of currentWeekCases) {
      const gRaw = c.gender ? c.gender.trim().toLowerCase() : '';
      const male = gRaw === 'l' || gRaw === 'laki-laki' || gRaw === 'pria' || gRaw === 'male';
      const female = !male && (gRaw === 'p' || gRaw === 'perempuan' || gRaw === 'wanita' || gRaw === 'female');
      if (male) maleCnt++;
      else if (female) femaleCnt++;

      const normAge = normalizeAgeGroup(c.ageGroup);
      const bucket = groupMap.get(normAge);
      if (bucket) {
        if (male) bucket.male++;
        else if (female) bucket.female++;
      }
    }
    const groups = OFFICIAL_STANDARD_AGE_GROUPS.map((group) => {
      const b = groupMap.get(group)!;
      return { group, male: b.male, female: b.female, total: b.male + b.female };
    }).filter((ag) => ag.total > 0);
    return { ageGroupCounts: groups, maleTotal: maleCnt, femaleTotal: femaleCnt };
  }, [currentWeekCases]);

  // Dynamic available weeks from cases + CURRENT_EPI_WEEK
  const availableWeeks = useMemo(() => {
    const set = new Set<number>();
    set.add(CURRENT_EPI_WEEK);
    cases.forEach((c) => {
      if (c.epiWeek && c.epiWeek >= 1 && c.epiWeek <= 53) set.add(Number(c.epiWeek));
    });
    const maxW = Math.max(CURRENT_EPI_WEEK, ...Array.from(set));
    for (let i = 1; i <= maxW; i++) {
      set.add(i);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [cases]);

  return (
    <div className="space-y-4">
      {/* Compact Period Filter Bar */}
      <div
        className="border rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors"
        style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder, color: cardText }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Calendar className="w-4 h-4 shrink-0" style={{ color: isDarkCard ? '#F8FAFC' : theme.primaryColor }} />
          <div className="text-xs sm:text-sm font-bold truncate" style={{ color: cardText }}>
            Periode Analisis
            <span className="font-normal ml-1.5" style={{ color: cardMuted }}>
              &middot;{' '}
              {dashboardWeek === 'all'
                ? `Semua Minggu (${CURRENT_YEAR})`
                : `Minggu W${dashboardWeek < 10 ? '0' + dashboardWeek : dashboardWeek} (${CURRENT_YEAR})`}
            </span>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <select
            value={dashboardWeek}
            onChange={(e) => {
              const val = e.target.value;
              setDashboardWeek(val === 'all' ? 'all' : Number(val));
            }}
            aria-label="Pilih Minggu Analisis"
            className="text-xs font-semibold py-1.5 px-2.5 rounded-lg border outline-hidden cursor-pointer"
            style={{
              backgroundColor: cardSubtleBg,
              borderColor: theme.cardBorder,
              color: cardText,
            }}
          >
            <option value="all">Semua Minggu (Akumulasi)</option>
            {availableWeeks.map((w) => (
              <option key={w} value={w}>
                {w === CURRENT_EPI_WEEK
                  ? `W${w < 10 ? '0' + w : w} (Minggu Acuan)`
                  : `Minggu W${w < 10 ? '0' + w : w}`}
              </option>
            ))}
          </select>

          <div
            className="inline-flex items-center p-0.5 rounded-lg border"
            style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder }}
          >
            <button
              type="button"
              onClick={() => setDashboardWeek(CURRENT_EPI_WEEK)}
              className="px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              style={
                dashboardWeek === CURRENT_EPI_WEEK
                  ? { backgroundColor: theme.primaryColor, color: primaryText }
                  : { backgroundColor: 'transparent', color: cardMuted }
              }
            >
              W{CURRENT_EPI_WEEK} Terkini
            </button>
            <button
              type="button"
              onClick={() => setDashboardWeek('all')}
              className="px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              style={
                dashboardWeek === 'all'
                  ? { backgroundColor: theme.primaryColor, color: primaryText }
                  : { backgroundColor: 'transparent', color: cardMuted }
              }
            >
              Semua
            </button>
          </div>
        </div>
      </div>

      {/* Compact Single-Row Alert Strip (only shown while PE follow-up is still pending) */}
      {(() => {
        const pendingAlertCases = (dashboardWeek === 'all' ? allInputAlertCases : currentAlertCases).filter(
          (c) => !c.peConducted
        );
        const pendingSignals = activeAlerts.filter((a) => (a.pendingPeCount ?? 0) > 0);
        if (pendingAlertCases.length <= 0) return null;
        const topSignal = pendingSignals[0];
        return (
          <div className="bg-rose-50/90 border border-rose-200 px-4 py-2.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <div className="text-xs text-rose-950 leading-snug min-w-0">
                <strong className="font-bold">
                  {pendingAlertCases.length} kasus alert ({pendingSignals.length} sinyal)
                </strong>{' '}
                belum selesai PE &lt; 24 jam
                {topSignal && (
                  <span className="text-rose-800/90 hidden md:inline">
                    {' '}
                    &middot; Teratas: {topSignal.village} ({topSignal.diseaseCode})
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => onViewCaseTable({ category: 'Kasus Alert' })}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-900 hover:bg-rose-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                Register
              </button>
              <button
                type="button"
                onClick={onNavigateToAlertData}
                className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                Buka Data Alert
              </button>
            </div>
          </div>
        );
      })()}

      {/* Top 4 KPI Metrics — Single-Elevation Hairline Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Metric 1: Total Cases */}
        <div
          className="rounded-xl p-4 border transition-colors flex items-center justify-between"
          style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder, color: cardText }}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold" style={{ color: cardMuted }}>
              Total Kasus IBS{dashboardWeek !== 'all' ? ` · W${dashboardWeek}` : ''}
            </div>
            <div className="text-3xl font-bold mt-1 font-mono tabular-nums" style={{ color: cardText }}>
              {currentWeekCases.length}
            </div>
            <div className="flex items-center gap-1.5 text-xs mt-1">
              {dashboardWeek === 'all' ? (
                <span style={{ color: cardMuted }}>
                  {currentNewCases.length} baru &middot; {currentAlertCases.length} alert
                </span>
              ) : (
                <>
                  <span className="font-semibold flex items-center" style={{ color: theme.newCaseColor }}>
                    <TrendingUp className="w-3.5 h-3.5 mr-0.5" />
                    {currentWeekCases.length >= previousWeekCases.length ? '+' : ''}
                    {currentWeekCases.length - previousWeekCases.length}
                  </span>
                  <span style={{ color: cardMuted }}>
                    vs W{Math.max(1, dashboardWeek - 1)} ({previousWeekCases.length})
                  </span>
                </>
              )}
            </div>
          </div>
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: hexToRgba(theme.primaryColor, isDarkCard ? 0.2 : 0.08),
              color: isDarkCard ? '#F8FAFC' : theme.primaryColor,
            }}
          >
            <Activity className="w-5 h-5" />
          </div>
        </div>

        {/* Metric 2: Kasus Baru */}
        <div
          className="rounded-xl p-4 border transition-colors flex items-center justify-between"
          style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder, color: cardText }}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold" style={{ color: cardMuted }}>
              Kasus Baru
            </div>
            <div className="text-3xl font-bold mt-1 font-mono tabular-nums" style={{ color: theme.newCaseColor }}>
              {currentNewCases.length}
            </div>
            <div className="text-xs mt-1" style={{ color: cardMuted }}>
              {dashboardWeek === 'all' ? 'Semua minggu' : `Minggu W${dashboardWeek}`} &middot;{' '}
              {currentWeekCases.length > 0 ? Math.round((currentNewCases.length / currentWeekCases.length) * 100) : 0}% dari total
            </div>
          </div>
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: hexToRgba(theme.newCaseColor, isDarkCard ? 0.2 : 0.08),
              color: theme.newCaseColor,
            }}
          >
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Metric 3: Kasus Alert */}
        {(() => {
          const displayedAlertCount = dashboardWeek === 'all' ? totalAlertCount : currentAlertCases.length;
          return (
            <button
              type="button"
              onClick={onNavigateToAlertData}
              className="w-full text-left rounded-xl p-4 border transition-colors flex items-center justify-between cursor-pointer hover:opacity-95"
              style={{
                backgroundColor: theme.cardBg,
                borderColor: displayedAlertCount > 0 ? hexToRgba(theme.alertCaseColor, 0.55) : theme.cardBorder,
                color: cardText,
              }}
              title="Buka Data Alert pada Fitur Input Data"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold" style={{ color: displayedAlertCount > 0 ? theme.alertCaseColor : cardMuted }}>
                  Kasus Alert
                </div>
                <div
                  className="text-3xl font-bold mt-1 font-mono tabular-nums"
                  style={{ color: displayedAlertCount > 0 ? theme.alertCaseColor : cardText }}
                >
                  {displayedAlertCount}
                </div>
                <div className="text-xs mt-1" style={{ color: displayedAlertCount > 0 ? theme.alertCaseColor : cardMuted }}>
                  {displayedAlertCount > 0 ? (
                    <span>{activeAlerts.length} sinyal wilayah &middot; Lihat &rarr;</span>
                  ) : totalAlertCount > 0 ? (
                    <span>{totalAlertCount} alert di minggu lain</span>
                  ) : (
                    <span>Nihil sinyal alert</span>
                  )}
                </div>
              </div>
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                style={
                  displayedAlertCount > 0
                    ? {
                        backgroundColor: hexToRgba(theme.alertCaseColor, isDarkCard ? 0.2 : 0.08),
                        color: theme.alertCaseColor,
                      }
                    : {
                        backgroundColor: cardSubtleBg,
                        color: cardMuted,
                      }
                }
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
            </button>
          );
        })()}

        {/* Metric 4: Sebaran Kasus Wilayah */}
        {(() => {
          const totalWorkVillages = casesByVillage.length || 0;
          const reportedVillagesCount = casesByVillage.filter((v) => v.count > 0).length;
          const zeroCaseVillagesCount = Math.max(0, totalWorkVillages - reportedVillagesCount);
          return (
            <button
              type="button"
              onClick={onOpenVillageManagement || onOpenEpiCalendar}
              className="w-full text-left rounded-xl p-4 border cursor-pointer transition-colors flex items-center justify-between hover:opacity-95"
              style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder, color: cardText }}
              title="Kelola daftar desa/kelurahan wilayah kerja"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold" style={{ color: cardMuted }}>
                  Sebaran Kasus Wilayah
                </div>
                <div className="text-3xl font-bold mt-1 font-mono tabular-nums" style={{ color: theme.coverageColor }}>
                  {reportedVillagesCount}/{totalWorkVillages}
                </div>
                <div className="text-xs mt-1" style={{ color: cardMuted }}>
                  {currentWeekCases.length === 0
                    ? 'Menunggu data periode ini'
                    : zeroCaseVillagesCount > 0
                    ? `Semua melapor • ${zeroCaseVillagesCount} nol kasus`
                    : 'Semua melapor • Seluruh wilayah ada kasus'}
                </div>
              </div>
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: hexToRgba(theme.coverageColor, isDarkCard ? 0.2 : 0.08),
                  color: theme.coverageColor,
                }}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
            </button>
          );
        })()}
      </div>

      {/* Main Grid: Weekly Epi Curve & Geographic Village Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Weekly Trend (Epi Curve) */}
        <div
          className="lg:col-span-2 rounded-2xl p-5 border shadow-xs flex flex-col justify-between transition-colors"
          style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder, color: cardText }}
        >
          <div>
            <div
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b"
              style={{ borderColor: theme.cardBorder }}
            >
              <div>
                <h3 className="text-base font-bold flex items-center gap-2" style={{ color: cardText }}>
                  <TrendingUp className="w-4 h-4" style={{ color: theme.primaryColor }} />
                  Kurva Epidemiologi ({weeklyTrends[0]?.week || 'W34'}–{weeklyTrends[weeklyTrends.length - 1]?.week || 'W38'})
                </h3>
                <p className="text-xs mt-0.5" style={{ color: cardMuted }}>
                  Tren mingguan kasus baru &amp; alert terhadap Nilai Ambang Batas (NAB)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className="flex items-center gap-1.5 px-2 py-1 rounded-md border"
                  style={{
                    backgroundColor: hexToRgba(theme.newCaseColor, isDarkCard ? 0.2 : 0.08),
                    borderColor: hexToRgba(theme.newCaseColor, 0.25),
                    color: isDarkCard ? '#F8FAFC' : theme.newCaseColor,
                  }}
                >
                  <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: theme.newCaseColor }}></span>
                  <span className="font-semibold">Kasus Baru</span>
                </span>
                <span
                  className="flex items-center gap-1.5 px-2 py-1 rounded-md border"
                  style={{
                    backgroundColor: hexToRgba(theme.alertCaseColor, isDarkCard ? 0.2 : 0.08),
                    borderColor: hexToRgba(theme.alertCaseColor, 0.25),
                    color: isDarkCard ? '#F8FAFC' : theme.alertCaseColor,
                  }}
                >
                  <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: theme.alertCaseColor }}></span>
                  <span className="font-semibold">Kasus Alert</span>
                </span>
                <span
                  className="flex items-center gap-1.5 px-2 py-1 rounded-md border tabular-nums"
                  style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder, color: cardMuted }}
                >
                  <span className="w-2.5 h-0.5" style={{ backgroundColor: theme.alertCaseColor }}></span>
                  <span className="font-medium">NAB: {activeNab}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onOpenBulletin(typeof dashboardWeek === 'number' ? dashboardWeek : undefined)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold transition-opacity hover:opacity-85 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: hexToRgba(theme.primaryColor, isDarkCard ? 0.22 : 0.08),
                    borderColor: hexToRgba(theme.primaryColor, 0.28),
                    color: isDarkCard ? '#F8FAFC' : theme.primaryColor,
                  }}
                >
                  <FileText className="w-3 h-3" />
                  <span>Buletin</span>
                </button>
              </div>
            </div>

            {/* Bar & line visualization with border frame */}
            <div className="pt-6 pb-2">
              <div
                className="border rounded-xl p-4"
                style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder }}
              >
                <div
                  className="h-52 flex items-end justify-between gap-4 sm:gap-8 px-2 sm:px-4 border-b"
                  style={{ borderColor: theme.cardBorder }}
                >
                  {(() => {
                    const maxTrendCount = Math.max(12, ...weeklyTrends.map((t) => t.count));
                    return weeklyTrends.map((item) => {
                      const totalHeightPercent = item.count === 0 ? 3 : Math.min(100, Math.max(10, (item.count / maxTrendCount) * 100));
                      const isOverNAB = item.count > item.nab;
                      const newCasesRatio = item.count > 0 ? item.newCount / item.count : 0;
                      const alertCasesRatio = item.count > 0 ? item.alertCount / item.count : 0;

                      return (
                        <div key={item.week} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                          {/* Tooltip on hover */}
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-14 bg-slate-900 text-white text-[11px] rounded-lg p-1.5 pointer-events-none whitespace-nowrap z-20 shadow-lg text-center">
                            <div className="font-bold font-mono">{item.week}: {item.count} Kasus {isOverNAB ? '(>NAB)' : ''}</div>
                            <div className="text-[10px] text-slate-300 flex items-center justify-center gap-1.5 mt-0.5">
                              <span style={{ color: theme.newCaseColor }} className="font-semibold">{item.newCount} Baru</span>
                              <span>•</span>
                              <span style={{ color: theme.alertCaseColor }} className="font-semibold">{item.alertCount} Alert</span>
                            </div>
                          </div>

                          <div
                            className="text-xs font-bold mb-1 font-mono"
                            style={{ color: item.count === 0 ? cardMuted : cardText }}
                          >
                            {item.count}
                          </div>

                          {/* Stacked Bar: Top is Alert Cases, Bottom is New Cases, or muted baseline when 0 */}
                          <div
                            style={{ height: `${totalHeightPercent}%` }}
                            className="w-full max-w-[48px] rounded-t-md overflow-hidden flex flex-col justify-end shadow-2xs"
                          >
                            {item.count === 0 ? (
                              <div
                                className="w-full h-full rounded-t-sm"
                                style={{ backgroundColor: isDarkCard ? '#334155' : '#CBD5E1' }}
                                title="0 Kasus"
                              ></div>
                            ) : (
                              <>
                                {item.alertCount > 0 && (
                                  <div
                                    style={{
                                      height: `${alertCasesRatio * 100}%`,
                                      backgroundColor: theme.alertCaseColor,
                                    }}
                                    className="w-full"
                                    title={`${item.alertCount} Kasus Alert`}
                                  ></div>
                                )}
                                {item.newCount > 0 && (
                                  <div
                                    style={{
                                      height: `${item.alertCount > 0 ? newCasesRatio * 100 : 100}%`,
                                      backgroundColor: theme.newCaseColor,
                                    }}
                                    className="w-full"
                                    title={`${item.newCount} Kasus Baru`}
                                  ></div>
                                )}
                              </>
                            )}
                          </div>

                          <div className="text-xs font-semibold mt-2 font-mono" style={{ color: cardMuted }}>
                            {item.week}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] mt-3 pt-1" style={{ color: cardMuted }}>
                  <span>*Sumber: Laporan mingguan SKDR form W2 {getPuskesmasDisplayName(currentUser?.unit)}</span>
                  <span className="font-semibold flex items-center gap-1.5 mt-1 sm:mt-0 tabular-nums" style={{ color: theme.alertCaseColor }}>
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.alertCaseColor }}></span>
                    Ambang Batas (NAB): {activeNab} Kasus/Minggu
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Village / Spatial Heatmap representation */}
        <div
          className="rounded-2xl p-5 border shadow-xs flex flex-col justify-between transition-colors"
          style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder, color: cardText }}
        >
          <div>
            <div
              className="flex items-center justify-between pb-3 border-b"
              style={{ borderColor: theme.cardBorder }}
            >
              <h3 className="text-base font-bold flex items-center gap-2" style={{ color: cardText }}>
                <MapPin className="w-4 h-4 shrink-0" style={{ color: theme.primaryColor }} />
                <span>
                  {isAggregateMode
                    ? 'Sebaran Wilayah (Semua Unit)'
                    : `Sebaran Wilayah Kerja ${getPuskesmasDisplayName(currentUser?.unit)}`}
                </span>
              </h3>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className="text-xs font-medium px-2 py-0.5 rounded border whitespace-nowrap"
                  style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder, color: cardMuted }}
                >
                  {casesByVillage.length} Wilayah
                </span>
              </div>
            </div>
            <p className="text-xs mt-1.5 mb-3.5" style={{ color: cardMuted }}>
              Status kewaspadaan epidemiologi berdasarkan akumulasi kasus {dashboardWeek !== 'all' ? `W${dashboardWeek}` : 'Tahun Berjalan'}
            </p>

            {/* List of Villages with framed items */}
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {casesByVillage.map(({ village, count, hasAlert, hasWarning, uploadAlertCount }) => (
                <div
                  key={village.id}
                  onClick={() => onViewCaseTable({ village: village.name })}
                  className="flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-colors hover:opacity-90"
                  style={{
                    backgroundColor: theme.cardBg,
                    borderColor: theme.cardBorder,
                    color: cardText,
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: hasAlert
                          ? theme.alertCaseColor
                          : hasWarning
                          ? '#F59E0B'
                          : count > 0
                          ? theme.newCaseColor
                          : isDarkCard
                          ? '#475569'
                          : '#CBD5E1',
                      }}
                    ></span>
                    <div>
                      <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: cardText }}>
                        <span>{village.name}</span>
                      </div>
                      <div className="text-[10.5px]" style={{ color: cardMuted }}>
                        Pop: {village.population.toLocaleString('id-ID')} &bull; {village.type}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {uploadAlertCount > 0 && (
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: hexToRgba(theme.alertCaseColor, isDarkCard ? 0.24 : 0.12),
                          color: isDarkCard ? '#FCA5A5' : theme.alertCaseColor,
                        }}
                        title="Sinyal dari Input Data Alert / Upload Berkas"
                      >
                        Alert
                      </span>
                    )}
                    {hasAlert && uploadAlertCount === 0 && (
                      <span
                        className="border text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: hexToRgba(theme.alertCaseColor, isDarkCard ? 0.24 : 0.12),
                          borderColor: hexToRgba(theme.alertCaseColor, 0.35),
                          color: isDarkCard ? '#F8FAFC' : theme.alertCaseColor,
                        }}
                      >
                        ALERT
                      </span>
                    )}
                    <span
                      className="text-xs font-mono font-bold border px-2 py-0.5 rounded-md"
                      style={{
                        backgroundColor: cardSubtleBg,
                        borderColor: theme.cardBorder,
                        color: cardText,
                      }}
                    >
                      {count} kasus
                    </span>
                  </div>
                </div>
              ))}

              {outsideWorkAreaCount > 0 && (
                <div
                  onClick={() => onViewCaseTable({ village: 'Luar Wilayah Kerja' })}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-dashed cursor-pointer transition-colors hover:opacity-90"
                  style={{
                    backgroundColor: cardSubtleBg,
                    borderColor: theme.cardBorder,
                    color: cardText,
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full shrink-0 bg-slate-400"></span>
                    <div>
                      <div className="text-xs font-semibold" style={{ color: cardText }}>
                        Luar Wilayah Kerja
                      </div>
                      <div className="text-[10.5px]" style={{ color: cardMuted }}>
                        Domisili luar wilayah (ikut dihitung dalam Total Kasus)
                      </div>
                    </div>
                  </div>
                  <span
                    className="text-xs font-mono font-bold border px-2 py-0.5 rounded-md"
                    style={{
                      backgroundColor: theme.cardBg,
                      borderColor: theme.cardBorder,
                      color: cardText,
                    }}
                  >
                    {outsideWorkAreaCount} kasus
                  </span>
                </div>
              )}
            </div>
          </div>

          <div
            className="pt-3 border-t mt-3 flex items-center justify-between text-[11px]"
            style={{ borderColor: theme.cardBorder, color: cardMuted }}
          >
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.alertCaseColor }}></span> Alert KLB
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span> Waspada
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.newCaseColor }}></span> Terkendali
            </span>
          </div>
        </div>
      </div>

      {/* Peta Geografis Wilayah (Peta Biasa) */}
      <InteractiveEpiMap
        cases={cases}
        alerts={activeAlerts}
        selectedWeek={dashboardWeek}
        onOpenVillageManagement={onOpenVillageManagement}
        onViewCaseTable={onViewCaseTable}
        onTogglePE={onTogglePE}
        currentUser={currentUser}
      />

      {/* Disease Distribution & Demographic Breakdown - Framed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Disease Breakdown */}
        <div
          className="rounded-2xl p-5 border shadow-xs flex flex-col justify-between transition-colors"
          style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder, color: cardText }}
        >
          <div>
            <div
              className="flex items-center justify-between pb-3 border-b"
              style={{ borderColor: theme.cardBorder }}
            >
              <h3 className="text-base font-bold flex items-center gap-2" style={{ color: cardText }}>
                <Layers className="w-4 h-4 shrink-0" style={{ color: theme.primaryColor }} />
                <span>Distribusi Jenis Penyakit Potensial KLB ({dashboardWeek !== 'all' ? `W${dashboardWeek}` : 'Akumulasi'})</span>
              </h3>
              <span
                className="text-xs font-medium px-2 py-0.5 rounded border whitespace-nowrap shrink-0"
                style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder, color: cardMuted }}
              >
                {sortedDiseases.length} Penyakit Aktif
              </span>
            </div>

            <div className="mt-4 space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {sortedDiseases.length === 0 ? (
                <div className="text-center py-8 text-xs" style={{ color: cardMuted }}>
                  Tidak ada kasus dilaporkan pada periode ini
                </div>
              ) : (
                sortedDiseases.map((item, idx) => {
                  const percentage = Math.round((item.count / (currentWeekCases.length || 1)) * 100);
                  const isDengue = item.code === 'C';
                  const isDiarrhea = item.code === 'A';
                  const barColor = isDengue
                    ? theme.alertCaseColor
                    : isDiarrhea
                    ? '#F59E0B'
                    : theme.newCaseColor;
                  return (
                    <div
                      key={`${item.code}-${idx}`}
                      onClick={() => onViewCaseTable({ diseaseCode: item.code })}
                      className="group cursor-pointer p-2.5 rounded-xl border transition-colors hover:opacity-90"
                      style={{
                        backgroundColor: theme.cardBg,
                        borderColor: theme.cardBorder,
                        color: cardText,
                      }}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                        <span className="flex items-center gap-2" style={{ color: cardText }}>
                          <span
                            className="w-6 h-6 rounded-md border flex items-center justify-center font-mono text-[11px] font-bold"
                            style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder, color: cardText }}
                          >
                            {item.code}
                          </span>
                          <span>{item.name}</span>
                        </span>
                        <span className="font-mono text-xs font-bold" style={{ color: cardMuted }}>
                          {item.count} kasus ({percentage}%)
                        </span>
                      </div>

                      <div
                        className="w-full h-2.5 rounded-full overflow-hidden border"
                        style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder }}
                      >
                        <div
                          style={{ width: `${percentage}%`, backgroundColor: barColor }}
                          className="h-full rounded-full transition-all duration-300"
                        ></div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Demographic Breakdown (Age & Gender) */}
        <div
          className="rounded-2xl p-5 border shadow-xs flex flex-col justify-between transition-colors"
          style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder, color: cardText }}
        >
          <div>
            <div
              className="flex items-center justify-between pb-3 border-b gap-2 flex-wrap"
              style={{ borderColor: theme.cardBorder }}
            >
              <h3 className="text-base font-bold flex items-center gap-2" style={{ color: cardText }}>
                <Users className="w-4 h-4 shrink-0" style={{ color: theme.primaryColor }} />
                <span>Karakteristik Usia & Jenis Kelamin</span>
              </h3>
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="font-bold px-2 py-0.5 rounded border whitespace-nowrap"
                  style={{
                    backgroundColor: hexToRgba(theme.maleColor, isDarkCard ? 0.24 : 0.12),
                    borderColor: hexToRgba(theme.maleColor, 0.35),
                    color: isDarkCard ? '#F8FAFC' : theme.maleColor,
                  }}
                >
                  L: {maleTotal} ({Math.round((maleTotal / (currentWeekCases.length || 1)) * 100)}%)
                </span>
                <span
                  className="font-bold px-2 py-0.5 rounded border whitespace-nowrap"
                  style={{
                    backgroundColor: hexToRgba(theme.femaleColor, isDarkCard ? 0.24 : 0.12),
                    borderColor: hexToRgba(theme.femaleColor, 0.35),
                    color: isDarkCard ? '#F8FAFC' : theme.femaleColor,
                  }}
                >
                  P: {femaleTotal} ({Math.round((femaleTotal / (currentWeekCases.length || 1)) * 100)}%)
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {ageGroupCounts.length === 0 ? (
                <div className="text-center py-8 text-xs" style={{ color: cardMuted }}>
                  Belum ada data demografi pasien pada periode ini
                </div>
              ) : (
                ageGroupCounts.map((ag) => (
                  <div
                    key={ag.group}
                    className="text-xs p-2 rounded-lg border"
                    style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder }}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-semibold" style={{ color: cardText }}>{ag.group}</span>
                      <span className="font-mono font-medium" style={{ color: cardMuted }}>
                        {ag.total} kasus (L:{ag.male}, P:{ag.female})
                      </span>
                    </div>
                    <div
                      className="w-full h-2 rounded-full overflow-hidden flex border"
                      style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
                    >
                      <div
                        style={{
                          width: `${(ag.male / (currentWeekCases.length || 1)) * 100}%`,
                          backgroundColor: theme.maleColor,
                        }}
                        className="h-full"
                        title={`Laki-laki: ${ag.male}`}
                      ></div>
                      <div
                        style={{
                          width: `${(ag.female / (currentWeekCases.length || 1)) * 100}%`,
                          backgroundColor: theme.femaleColor,
                        }}
                        className="h-full"
                        title={`Perempuan: ${ag.female}`}
                      ></div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div
            className="mt-4 pt-3.5 border-t flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: theme.cardBorder }}
          >
            <button
              onClick={onOpenAiPanel}
              className="text-xs text-purple-700 hover:text-purple-800 font-semibold flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50/90 hover:bg-purple-100 transition-colors shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              <span>Analisis Kerentanan AI &rarr;</span>
            </button>
            <button
              onClick={() => onOpenBulletin(typeof dashboardWeek === 'number' ? dashboardWeek : undefined)}
              className="text-xs font-semibold flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-opacity hover:opacity-90 shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: hexToRgba(theme.primaryColor, isDarkCard ? 0.24 : 0.1),
                borderColor: hexToRgba(theme.primaryColor, 0.35),
                color: isDarkCard ? '#F8FAFC' : theme.primaryColor,
              }}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Generate Buletin &rarr;</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
