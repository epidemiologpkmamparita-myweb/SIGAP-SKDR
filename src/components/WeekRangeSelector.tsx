import React from 'react';
import { Calendar, RefreshCw, ArrowRight, Layers, Sparkles } from 'lucide-react';
import { AVAILABLE_EPI_WEEKS, CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import { getEpiWeekDetails } from '../utils/epidemiology';

export interface WeekRangeSelectorProps {
  startWeek: number;
  endWeek: number;
  onChangeRange: (start: number, end: number) => void;
  onRefresh?: () => void;
  compact?: boolean;
}

export const WeekRangeSelector: React.FC<WeekRangeSelectorProps> = ({
  startWeek,
  endWeek,
  onChangeRange,
  onRefresh,
  compact = false,
}) => {
  const minW = Math.min(startWeek, endWeek);
  const maxW = Math.max(startWeek, endWeek);

  const startDetails = getEpiWeekDetails(minW, CURRENT_YEAR);
  const endDetails = getEpiWeekDetails(maxW, CURRENT_YEAR);

  const quickPresets = [
    { label: 'W01 - W02', start: 1, end: 2 },
    { label: 'W01 - W04', start: 1, end: 4 },
    {
      label: `W${Math.max(1, CURRENT_EPI_WEEK - 4)} - W${CURRENT_EPI_WEEK}`,
      start: Math.max(1, CURRENT_EPI_WEEK - 4),
      end: CURRENT_EPI_WEEK,
    },
    {
      label: `W${CURRENT_EPI_WEEK < 10 ? '0' + CURRENT_EPI_WEEK : CURRENT_EPI_WEEK} (Acuan)`,
      start: CURRENT_EPI_WEEK,
      end: CURRENT_EPI_WEEK,
    },
    {
      label: 'Semua (W01-W52)',
      start: 1,
      end: 52,
    },
  ];

  const handleStartChange = (val: number) => {
    onChangeRange(val, Math.max(val, maxW));
  };

  const handleEndChange = (val: number) => {
    onChangeRange(Math.min(minW, val), val);
  };

  return (
    <div className={`bg-white rounded-xl border border-slate-200 shadow-2xs ${compact ? 'p-3' : 'p-4 sm:p-5'}`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Range Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
              <Calendar className="w-4 h-4" />
            </span>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Rentang Minggu Analisis
              </span>
              <span className="text-xs text-slate-800 font-semibold">
                Kalender Epidemiologi {CURRENT_YEAR}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-lg border border-slate-200">
            {/* Start Week Selector */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="start-week-select" className="text-[11px] font-semibold text-slate-600 pl-1">
                Dari:
              </label>
              <select
                id="start-week-select"
                aria-label="Pilih Minggu Awal"
                value={minW}
                onChange={(e) => handleStartChange(Number(e.target.value))}
                className="bg-white text-xs font-mono font-bold text-emerald-900 border border-slate-300 rounded px-2 py-1 outline-hidden focus:ring-1 focus:ring-emerald-500 cursor-pointer shadow-2xs"
              >
                {AVAILABLE_EPI_WEEKS.map((w) => (
                  <option key={`start-${w}`} value={w}>
                    Minggu W{w < 10 ? '0' + w : w}
                  </option>
                ))}
              </select>
            </div>

            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />

            {/* End Week Selector */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="end-week-select" className="text-[11px] font-semibold text-slate-600">
                Sampai:
              </label>
              <select
                id="end-week-select"
                aria-label="Pilih Minggu Akhir"
                value={maxW}
                onChange={(e) => handleEndChange(Number(e.target.value))}
                className="bg-white text-xs font-mono font-bold text-emerald-900 border border-slate-300 rounded px-2 py-1 outline-hidden focus:ring-1 focus:ring-emerald-500 cursor-pointer shadow-2xs"
              >
                {AVAILABLE_EPI_WEEKS.map((w) => (
                  <option key={`end-${w}`} value={w}>
                    Minggu W{w < 10 ? '0' + w : w} {w === CURRENT_EPI_WEEK ? '(Terkini)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date Range Description */}
          <div className="text-xs text-slate-600 bg-emerald-50/60 border border-emerald-100 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
            <span className="font-semibold text-emerald-900">Periode:</span>
            <span className="font-mono text-emerald-800">
              {startDetails.startDateFormatted} s/d {endDetails.endDateFormatted}
            </span>
            <span className="text-[10px] bg-emerald-200 text-emerald-900 px-1.5 py-0.2 rounded font-bold">
              {maxW - minW + 1} Minggu
            </span>
          </div>
        </div>

        {/* Right: Quick Range Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 mr-1 flex items-center gap-1">
            <Layers className="w-3 h-3" /> Cepat:
          </span>
          {quickPresets.map((preset) => {
            const isActive = minW === preset.start && maxW === preset.end;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChangeRange(preset.start, preset.end)}
                className={`text-[11px] font-mono px-2.5 py-1 rounded-md transition-all ${
                  isActive
                    ? 'bg-emerald-700 text-white font-bold shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {preset.label}
              </button>
            );
          })}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="ml-1 p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors border border-slate-200"
              title="Perbarui & Analisis Ulang Data"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
