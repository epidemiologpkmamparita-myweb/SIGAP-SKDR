import React, { useState, useEffect, useMemo, useRef } from 'react';
import { apiFetch } from '../utils/authSession';
import {
  Bot,
  Sparkles,
  AlertTriangle,
  TrendingUp,
  Send,
  MessageSquare,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  Calendar,
  Layers,
  FileText,
  Activity,
  UserCheck,
  PieChart as PieIcon,
  BarChart3,
  Users,
} from 'lucide-react';
import { SkdrCase, WeeklyAlert, AiOutbreakAnalysisResult, User } from '../types';
import { CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import { useMasterDiseases } from '../utils/diseaseStorage';
import { WeekRangeSelector } from './WeekRangeSelector';
import { EpidemiologyCharts } from './EpidemiologyCharts';
import {
  filterCasesByWeekRange,
  getWeeklyTrendData,
  getDiseaseDistribution,
  getVillageDistribution,
  getDemographicDistribution,
  calculateAlertsFromThreshold,
} from '../utils/epidemiology';
import { getFormalUnitName, getPuskesmasDisplayName } from '../utils/puskesmasFormatter';
import { buildVillageAlertCountMap } from '../utils/bulletinAnalysis';
import { InteractiveEpiMap } from './InteractiveEpiMap';

interface AiEpidemiologyPanelProps {
  cases: SkdrCase[];
  alerts: WeeklyAlert[];
  currentUser?: User;
  onOpenBulletin: () => void;
  onAddNotification?: (notif: {
    type: 'alert' | 'update' | 'pe' | 'ai';
    title: string;
    message: string;
    linkTab?: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs';
  }) => void;
  onViewCaseTable?: (filter?: { village?: string; diseaseCode?: string; category?: string }) => void;
  onTogglePE?: (caseId: string) => void;
  onOpenVillageManagement?: () => void;
}

export const AiEpidemiologyPanel: React.FC<AiEpidemiologyPanelProps> = ({
  cases,
  alerts,
  currentUser,
  onOpenBulletin,
  onAddNotification,
  onViewCaseTable,
  onTogglePE,
  onOpenVillageManagement,
}) => {
  const masterDiseases = useMasterDiseases();
  const [activeTab, setActiveTab] = useState<'outbreak' | 'forecast' | 'consultant'>('outbreak');

  const { maxDataWeek, latestActiveWeek } = useMemo(() => {
    let maxW = CURRENT_EPI_WEEK;
    let latestDataW = 0;
    for (const c of cases) {
      const w = Number(c.epiWeek);
      if (w >= 1 && w <= 53) {
        if (w > latestDataW) latestDataW = w;
        if (w > maxW) maxW = w;
      }
    }
    return {
      maxDataWeek: Math.min(53, Math.max(52, maxW)),
      latestActiveWeek: latestDataW > 0 ? latestDataW : CURRENT_EPI_WEEK,
    };
  }, [cases]);

  // Multi-Week Range Selection (Default mencakup seluruh minggu aktif W01-W52/53 agar seluruh data teranalisis)
  const [startWeek, setStartWeek] = useState(1);
  const [endWeek, setEndWeek] = useState(() => maxDataWeek);

  // Outbreak Analysis State
  const [analysisResult, setAnalysisResult] = useState<AiOutbreakAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const analysisReqIdRef = useRef(0);

  // Forecasting State
  const [selectedForecastDisease, setSelectedForecastDisease] = useState(
    () => masterDiseases.find((d) => d.code === 'C')?.name || masterDiseases[0]?.name || 'Demam Berdarah Dengue (DBD)'
  );
  const [forecastResult, setForecastResult] = useState<any>(null);
  const [isForecasting, setIsForecasting] = useState(false);
  const forecastReqIdRef = useRef(0);

  const buildWelcomeText = () => {
    const locationPart = [
      currentUser?.kecamatan ? `Kecamatan ${currentUser.kecamatan}` : '',
      currentUser?.kabupaten || '',
    ].filter(Boolean).join(', ');
    return `Halo! Saya Asisten AI Epidemiolog SKDR ${getPuskesmasDisplayName(currentUser?.unit)}. Saya siap membantu Anda melakukan evaluasi multi-minggu (W01 s/d W${maxDataWeek}), verifikasi sinyal alert KLB, panduan teknis Penyelidikan Epidemiologi (PE), formulir W1, atau rekomendasi intervensi lintas sektor${locationPart ? ` di ${locationPart}` : ''}.`;
  };

  // Consultant Chat State
  const [chatMessages, setChatMessages] = useState<Array<{ sender: 'user' | 'ai'; text: string; time: string }>>([
    {
      sender: 'ai',
      text: buildWelcomeText(),
      time: '08:00',
    },
  ]);

  useEffect(() => {
    setChatMessages((prev) => {
      if (prev.length === 1 && prev[0].sender === 'ai') {
        return [{ ...prev[0], text: buildWelcomeText() }];
      }
      return prev;
    });
  }, [currentUser?.puskesmasId, currentUser?.unit, currentUser?.kecamatan, currentUser?.kabupaten, maxDataWeek]);

  const [inputMessage, setInputMessage] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);

  // Dynamic memoized datasets computed for the selected week range across all recorded years
  const rangeCases = useMemo(() => filterCasesByWeekRange(cases, startWeek, endWeek, 0), [cases, startWeek, endWeek]);
  const rangeAlerts = useMemo(() => calculateAlertsFromThreshold(cases, [startWeek, endWeek], 0), [cases, startWeek, endWeek]);
  const trendData = useMemo(() => getWeeklyTrendData(cases, startWeek, endWeek, 0), [cases, startWeek, endWeek]);
  const diseaseData = useMemo(() => getDiseaseDistribution(cases, startWeek, endWeek, 0), [cases, startWeek, endWeek]);
  const villageData = useMemo(() => getVillageDistribution(cases, startWeek, endWeek, 0), [cases, startWeek, endWeek]);
  const demographicData = useMemo(() => getDemographicDistribution(cases, startWeek, endWeek, 0), [cases, startWeek, endWeek]);

  const periodLabel =
    startWeek === endWeek
      ? `Minggu W${startWeek < 10 ? '0' + startWeek : startWeek}`
      : `Minggu W${startWeek < 10 ? '0' + startWeek : startWeek} s/d W${endWeek < 10 ? '0' + endWeek : endWeek}`;

  const getYearLabelFromCases = (subset: SkdrCase[]): { apiYear: number; label: string } => {
    const years = Array.from(
      new Set(subset.map((c) => Number(c.year)).filter((y) => Number.isFinite(y) && y >= 2000 && y <= 2100))
    ).sort((a, b) => a - b);
    if (years.length === 0) return { apiYear: CURRENT_YEAR, label: String(CURRENT_YEAR) };
    if (years.length === 1) return { apiYear: years[0], label: String(years[0]) };
    return { apiYear: years[years.length - 1], label: `${years[0]}–${years[years.length - 1]}` };
  };

  // Trigger Outbreak Analysis for the chosen week range
  const runOutbreakAnalysis = async (
    customStart?: number,
    customEnd?: number,
    options?: { silent?: boolean }
  ) => {
    const reqId = ++analysisReqIdRef.current;
    const sW = customStart ?? startWeek;
    const eW = customEnd ?? endWeek;
    const minW = Math.min(sW, eW);
    const maxW = Math.max(sW, eW);
    const dynamicPeriod =
      minW === maxW
        ? `Minggu W${minW < 10 ? '0' + minW : minW}`
        : `Minggu W${minW < 10 ? '0' + minW : minW} s/d W${maxW < 10 ? '0' + maxW : maxW}`;

    setIsAnalyzing(true);
    try {
      const targetCases = filterCasesByWeekRange(cases, minW, maxW, 0);
      const targetAlerts = calculateAlertsFromThreshold(cases, [minW, maxW], 0);
      const { apiYear, label: yearLabel } = getYearLabelFromCases(targetCases);
      const authoritativeLabel = `${dynamicPeriod} (${yearLabel})`;

      const res = await apiFetch('/api/ai/outbreak-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startWeek: minW,
          endWeek: maxW,
          week: maxW,
          year: apiYear,
          yearLabel,
          cases: targetCases,
          alerts: targetAlerts,
        }),
      });
      const data = await res.json();
      // Guard against older slow requests overwriting a newer week range selection
      if (reqId !== analysisReqIdRef.current) return;

      const normalizedData: AiOutbreakAnalysisResult = {
        ...data,
        startWeek: minW,
        endWeek: maxW,
        periodLabel: authoritativeLabel,
      };
      setAnalysisResult(normalizedData);

      if (data && onAddNotification && !options?.silent) {
        onAddNotification({
          type: data.riskLevel === 'TINGGI' ? 'alert' : 'ai',
          title: `Analisis AI Selesai (${dynamicPeriod})`,
          message: `Status Risiko: ${data.riskLevel || 'Terkendali'}. ${data.summary?.slice(0, 85) || 'Analisis selesai.'}...`,
          linkTab: 'ai',
        });
      }
    } catch (err) {
      if (reqId === analysisReqIdRef.current) {
        console.error(err);
      }
    } finally {
      if (reqId === analysisReqIdRef.current) {
        setIsAnalyzing(false);
      }
    }
  };

  const handleRangeChange = (start: number, end: number) => {
    setStartWeek(start);
    setEndWeek(end);
    // User can trigger analysis repeatedly without limit
    runOutbreakAnalysis(start, end);
  };

  const forecastNextW1 = latestActiveWeek >= maxDataWeek ? 1 : latestActiveWeek + 1;
  const forecastNextW2 = forecastNextW1 >= maxDataWeek ? 1 : forecastNextW1 + 1;

  // Trigger Forecasting
  const runForecasting = async (diseaseName: string) => {
    const reqId = ++forecastReqIdRef.current;
    setSelectedForecastDisease(diseaseName);
    setIsForecasting(true);
    try {
      // Find matching disease in masterDiseases
      const diseaseObj = masterDiseases.find(
        (d) => d.name.toLowerCase() === diseaseName.toLowerCase() || diseaseName.toLowerCase().includes(d.name.toLowerCase())
      );

      // Compute actual past 5 weeks counts anchored on latestActiveWeek (wrap properly across year boundary)
      const last5 = Array.from({ length: 5 }, (_, i) => {
        let w = latestActiveWeek - 4 + i;
        if (w < 1) w += maxDataWeek;
        return w;
      });
      const trendPoints = last5.map((w) => {
        const count = cases.filter((c) => {
          if (Number(c.epiWeek) !== w) return false;
          if (diseaseObj) return c.diseaseCode === diseaseObj.code;
          return c.diseaseName.toLowerCase().includes(diseaseName.toLowerCase());
        }).length;
        return { week: `W${w < 10 ? '0' + w : w}`, count };
      });

      const res = await apiFetch('/api/ai/forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diseaseName,
          weeklyTrend: trendPoints,
        }),
      });
      const data = await res.json();
      if (reqId !== forecastReqIdRef.current) return;
      setForecastResult(data);
    } catch (err) {
      if (reqId === forecastReqIdRef.current) {
        console.error(err);
      }
    } finally {
      if (reqId === forecastReqIdRef.current) {
        setIsForecasting(false);
      }
    }
  };

  // Send Chat to AI Consultant
  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isSendingChat) return;

    const userText = inputMessage;
    const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setChatMessages((prev) => [...prev, { sender: 'user', text: userText, time: currentTime }]);
    setInputMessage('');
    setIsSendingChat(true);

    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          context: {
            currentWeek: endWeek,
            startWeek,
            period: periodLabel,
            casesCount: rangeCases.length,
            alertsCount: rangeAlerts.length,
          },
        }),
      });
      const data = await res.json();
      setChatMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: data.reply || 'Mohon maaf, sistem sedang sibuk. Silakan coba kembali.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      console.error(err);
      setChatMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: 'Terjadi gangguan jaringan saat menghubungi AI Epidemiolog.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsSendingChat(false);
    }
  };

  // Reset stale AI results when switching unit
  useEffect(() => {
    setAnalysisResult(null);
    setForecastResult(null);
  }, [currentUser?.puskesmasId]);

  // Only clamp endWeek if it exceeds the maximum supported week (do NOT snap shorter user ranges back to W52)
  useEffect(() => {
    if (endWeek > maxDataWeek) {
      setEndWeek(maxDataWeek);
    }
  }, [maxDataWeek, endWeek]);

  // Track length, category (Baru vs Alert), disease/week/village mutations, and verification/PE flags
  const casesSyncKey = useMemo(() => {
    let alertCount = 0;
    let verPeSum = 0;
    let weekSum = 0;
    let catHash = 0;
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      if (c.caseCategory === 'Kasus Alert') alertCount += 1;
      verPeSum += (c.peConducted ? 1 : 0) + (c.verified ? 2 : 0);
      weekSum += Number(c.epiWeek || 0);
      catHash = (catHash * 31 + (c.diseaseCode?.charCodeAt(0) || 0) + (c.village?.length || 0)) % 1000003;
    }
    return `${currentUser?.puskesmasId || 'all'}:${cases.length}:${alertCount}:${verPeSum}:${weekSum}:${catHash}:${cases[0]?.id || ''}`;
  }, [cases, currentUser?.puskesmasId]);

  useEffect(() => {
    runOutbreakAnalysis(startWeek, endWeek, { silent: true });
    runForecasting(selectedForecastDisease);
    // Re-run silently when underlying cases or active unit change while mounted so AI outputs stay synchronized
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casesSyncKey]);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-purple-800/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-purple-600/30 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0">
              <Bot className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold">
                  Sistem Analisis AI Epidemiologi & Multi-Minggu SKDR
                </h2>
                <span className="bg-purple-500/30 text-purple-200 text-[10px] font-bold px-2 py-0.5 rounded border border-purple-400/40">
                  AI Epidemiologi Engine
                </span>
              </div>
              <p className="text-xs text-purple-200 mt-1 max-w-2xl leading-relaxed">
                Pilih rentang minggu (W01 s/d W{maxDataWeek}) tanpa batasan untuk dianalisis berkali-kali. Hasil analisis dilengkapi penjelasan epidemiologi mendalam yang terhubung langsung dengan Kurva Tren, Diagram Lingkaran, Diagram Batang Wilayah, dan Diagram Demografi.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              onClick={() => runOutbreakAnalysis()}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-sm cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              {isAnalyzing ? 'Menganalisis...' : 'Analisis Ulang AI'}
            </button>
          </div>
        </div>
      </div>

      {/* Feature 1: Multi-Week Range Selector (Bisa dipilih berkali-kali tanpa batasan) */}
      <WeekRangeSelector
        startWeek={startWeek}
        endWeek={endWeek}
        onChangeRange={handleRangeChange}
        onRefresh={() => runOutbreakAnalysis()}
      />

      {/* Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-1.5 flex gap-1 text-xs font-bold">
        <button
          onClick={() => setActiveTab('outbreak')}
          className={`flex-1 py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'outbreak'
              ? 'bg-purple-100 text-purple-900 font-extrabold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-rose-600" />
          <span>Analisis AI & Visualisasi Diagram Komprehensif</span>
        </button>

        <button
          onClick={() => setActiveTab('forecast')}
          className={`flex-1 py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'forecast'
              ? 'bg-purple-100 text-purple-900 font-extrabold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <TrendingUp className="w-4 h-4 text-indigo-600" />
          <span>Proyeksi Tren & Peramalan (W+1 & W+2)</span>
        </button>

        <button
          onClick={() => setActiveTab('consultant')}
          className={`flex-1 py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'consultant'
              ? 'bg-purple-100 text-purple-900 font-extrabold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <MessageSquare className="w-4 h-4 text-emerald-600" />
          <span>Asisten Konsultasi Epidemiolog</span>
        </button>
      </div>

      {/* Tab 1: Outbreak Detection & Comprehensive Diagram Explanations */}
      {activeTab === 'outbreak' && (
        <div className="space-y-6">
          {isAnalyzing ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-xs">
              <RefreshCw className="w-8 h-8 text-purple-600 animate-spin mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">
                Memproses Analisis AI untuk {periodLabel}...
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Menghubungkan data kasus rentang {startWeek} sampai {endWeek} dengan Kurva Epidemiologi, Diagram Lingkaran, dan Diagram Batang Wilayah/Demografi.
              </p>
            </div>
          ) : analysisResult ? (
            <div className="space-y-6">
              {/* Executive Summary & Active Alerts */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column: Summary & Active Outbreak Alerts */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Executive Summary Card */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-purple-700" />
                        Kesimpulan Analisis AI Epidemiologi: {analysisResult.periodLabel || periodLabel}
                      </h3>
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          analysisResult.riskLevel === 'TINGGI'
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : analysisResult.riskLevel === 'SEDANG'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        Tingkat Risiko: {analysisResult.riskLevel}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 mt-3 leading-relaxed">
                      {analysisResult.summary}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-4 border-t border-slate-100">
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                        <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-purple-700" />
                          Analisis Klaster Spasial Wilayah
                        </h4>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {analysisResult.clusterFindings}
                        </p>
                      </div>

                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                        <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-blue-700" />
                          Kerentanan Demografi (Kelompok Usia & Gender)
                        </h4>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {analysisResult.demographicRisk}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Active Alerts List */}
                  <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                      Sinyal Peringatan Dini SKDR Terdeteksi ({analysisResult.activeAlerts?.length || 0})
                    </h3>

                    <div className="space-y-3">
                      {!analysisResult.activeAlerts || analysisResult.activeAlerts.length === 0 ? (
                        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 flex items-center gap-3">
                          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                          <div>
                            <div className="text-xs font-bold text-emerald-950">
                              Tidak Ada Sinyal Alert KLB Aktif
                            </div>
                            <p className="text-xs text-emerald-800 mt-0.5">
                              Seluruh indikator penyakit potensial KLB pada {periodLabel} masih berada dalam batas aman dan terkendali.
                            </p>
                          </div>
                        </div>
                      ) : (
                        analysisResult.activeAlerts.map((alertItem, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-lg border border-rose-200 bg-rose-50/70 flex items-start justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 mt-1.5 shrink-0"></span>
                              <div>
                                <div className="text-xs font-bold text-rose-950 flex items-center gap-2">
                                  <span>{alertItem.disease}</span>
                                  <span className="text-slate-500 font-normal">&bull;</span>
                                  <span className="text-rose-800">{alertItem.village}</span>
                                </div>
                                <p className="text-xs text-rose-900 mt-1 leading-relaxed">
                                  {alertItem.description}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded">
                              Wajib PE
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Recommendations Matrix & Action Plan */}
                <div className="space-y-6">
                  <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        Matriks Intervensi Terpadu
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 mb-4">
                      Rencana aksi respon KLB berdasarkan pedoman teknis surveilans
                    </p>

                    <div className="space-y-3">
                      {analysisResult.recommendations?.map((rec, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-lg border border-slate-200 hover:border-purple-300 transition-colors bg-white"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-bold text-purple-900 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                              {rec.target}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                rec.urgency.includes('Segera')
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {rec.urgency}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                            {rec.action}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Bulletin Generation CTA */}
                    <div className="mt-5 pt-4 border-t border-slate-100">
                      <button
                        onClick={onOpenBulletin}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        Buka & Cetak Buletin Epidemiologi ({periodLabel})
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Feature 2: Visualisasi Diagram Komprehensif dengan Penjelasan Lengkap (Kurva, Lingkaran, Batang) */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center font-bold">
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Visualisasi Diagram Epidemiologi & Narasi Analisis AI ({periodLabel})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Penjelasan narasi mendalam yang merujuk langsung ke Kurva Tren, Diagram Lingkaran, Diagram Batang Desa, dan Diagram Demografi.
                      </p>
                    </div>
                  </div>
                </div>

                <EpidemiologyCharts
                  trendData={trendData}
                  diseaseData={diseaseData}
                  villageData={villageData}
                  demographicData={demographicData}
                  periodLabel={periodLabel}
                  chartNarratives={analysisResult.chartNarratives}
                  villageAlertCounts={buildVillageAlertCountMap(rangeAlerts)}
                />

                {/* Peta Klaster Spasial Interaktif dalam Analisis AI */}
                <div className="mt-6">
                  <InteractiveEpiMap
                    cases={rangeCases}
                    alerts={rangeAlerts}
                    selectedWeek={startWeek === endWeek ? startWeek : 'all'}
                    onViewCaseTable={onViewCaseTable}
                    onTogglePE={onTogglePE}
                    onOpenVillageManagement={onOpenVillageManagement}
                    currentUser={currentUser}
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Tab 2: Time-Series Forecasting */}
      {activeTab === 'forecast' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-700" />
                  Pilih Penyakit untuk Proyeksi AI (W+1 & W+2)
                </h3>
                <p className="text-xs text-slate-500">
                  Model probabilistik prediktif time-series mempertimbangkan faktor curah hujan, mobilitas warga, dan riwayat kurva epidemiologi.
                </p>
              </div>

              {/* Disease selector dynamically populated from Master Penyakit */}
              <div className="flex items-center gap-2">
                <select
                  value={selectedForecastDisease}
                  onChange={(e) => runForecasting(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white outline-hidden focus:ring-2 focus:ring-purple-500 max-w-[260px]"
                >
                  {masterDiseases.map((d) => (
                    <option key={d.code} value={d.name}>
                      [{d.code}] {d.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => runForecasting(selectedForecastDisease)}
                  disabled={isForecasting}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  {isForecasting ? 'Memproses...' : 'Proyeksikan'}
                </button>
              </div>
            </div>

            {isForecasting ? (
              <div className="py-12 text-center">
                <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-3" />
                <p className="text-xs text-slate-600 font-semibold">
                  Menjalankan kalkulasi time-series forecasting untuk {selectedForecastDisease}...
                </p>
              </div>
            ) : forecastResult ? (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg">
                    <span className="text-xs text-indigo-700 font-semibold block">
                      Proyeksi Minggu W{forecastNextW1 < 10 ? '0' + forecastNextW1 : forecastNextW1}
                    </span>
                    <strong className="text-lg font-bold text-indigo-950 font-mono">
                      {forecastResult.forecastNextWeek ?? forecastResult.projectedWeekNext?.expectedCases ?? 0} Kasus
                    </strong>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Rentang Keyakinan: {forecastResult.confidenceInterval?.min ?? forecastResult.projectedWeekNext?.minCases ?? 0} - {forecastResult.confidenceInterval?.max ?? forecastResult.projectedWeekNext?.maxCases ?? 0}
                    </span>
                  </div>

                  <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg">
                    <span className="text-xs text-indigo-700 font-semibold block">
                      Proyeksi Minggu W{forecastNextW2 < 10 ? '0' + forecastNextW2 : forecastNextW2}
                    </span>
                    <strong className="text-lg font-bold text-indigo-950 font-mono">
                      {forecastResult.forecastTwoWeeksAhead ?? forecastResult.projectedWeekAfter?.expectedCases ?? 0} Kasus
                    </strong>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Rentang Keyakinan: {forecastResult.projectedWeekAfter?.minCases ?? 0} - {forecastResult.projectedWeekAfter?.maxCases ?? 0}
                    </span>
                  </div>

                  <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg">
                    <span className="text-xs text-purple-700 font-semibold block">Arah Tren Kasus</span>
                    <strong className="text-base font-bold text-purple-950">
                      {forecastResult.riskTrajectory || forecastResult.predictedTrend || 'Stabil'}
                    </strong>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Tingkat Kepercayaan: {forecastResult.confidenceLevel || `${forecastResult.confidenceScore || 85}%`}
                    </span>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  <h4 className="font-bold text-slate-800 mb-1">Ulasan Prediktif Epidemiolog AI:</h4>
                  <p>{forecastResult.forecastReasoning}</p>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Tab 3: AI Epidemiologist Consultant Chat */}
      {activeTab === 'consultant' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col h-[520px]">
          {/* Chat Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 rounded-t-xl">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">
                  Konsultasi Surveilans Epidemiologi AI
                </h4>
                <p className="text-[10px] text-slate-500">
                  Terlatih dengan SOP SKDR, Pedoman DBD, Diare, & Difteri
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Online &bull; {getFormalUnitName(currentUser?.unit)}
            </span>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3">
            {chatMessages.map((msg, index) => (
              <div
                key={index}
                className={`flex gap-2.5 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.sender === 'ai' && (
                  <div className="w-6 h-6 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center shrink-0 text-xs font-bold">
                    AI
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-xl p-3 text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-purple-600 text-white rounded-br-none'
                      : 'bg-slate-100 text-slate-800 rounded-bl-none border border-slate-200'
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.text}</p>
                  <span
                    className={`block text-[9px] mt-1 text-right ${
                      msg.sender === 'user' ? 'text-purple-200' : 'text-slate-400'
                    }`}
                  >
                    {msg.time}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Chat Input */}
          <div className="p-3 border-t border-slate-100 flex items-center gap-2 bg-slate-50/50 rounded-b-xl">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              placeholder={`Ketik pertanyaan seputar KLB, respon PE, batas NAB, atau intervensi ${getPuskesmasDisplayName(currentUser?.unit)}...`}
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg outline-hidden focus:ring-2 focus:ring-purple-500 bg-white"
            />
            <button
              onClick={handleSendMessage}
              disabled={isSendingChat || !inputMessage.trim()}
              className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Kirim</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
