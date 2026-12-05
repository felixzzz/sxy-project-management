'use client';

import React from 'react';
import { AlertTriangle, Plus, Sun, Trash2 } from 'lucide-react';
import {
  formatWeatherDuration,
  TIME_OPTIONS_30MIN,
  WeatherTimelineRow,
  WeatherValidationResult,
} from '@/lib/report-weather';

interface WeatherTimelineSectionProps {
  weatherTimeline: WeatherTimelineRow[];
  weatherValidation: WeatherValidationResult;
  onAddWeatherRow: () => void;
  onUpdateWeather: (
    id: string,
    field: 'startTime' | 'endTime' | 'condition',
    val: string
  ) => void;
  onDeleteWeather: (id: string) => void;
  onAutoChainWeather: () => void;
}

const WEATHER_CHIPS = [
  { label: 'Cerah', icon: '☀️' },
  { label: 'Berawan', icon: '⛅' },
  { label: 'Hujan', icon: '🌧️' },
  { label: 'Hujan Lebat', icon: '⛈️' },
  { label: 'Gerimis', icon: '🌦️' },
];

export function WeatherTimelineSection({
  weatherTimeline,
  weatherValidation,
  onAddWeatherRow,
  onUpdateWeather,
  onDeleteWeather,
  onAutoChainWeather,
}: WeatherTimelineSectionProps) {
  return (
    <div
      id="weather-section"
      className="w-full bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3.5"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Sun className="w-4 h-4 text-amber-500" />
            Kondisi Cuaca Lapangan
          </label>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Default: Jam 09:00 s/d 17:00 • Cerah (Kelipatan 30 Menit)
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {weatherTimeline.length > 1 && (
            <button
              type="button"
              onClick={onAutoChainWeather}
              className="text-[10px] font-bold text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              title="Ratakan urutan jam bersambung tanpa ada overlap"
            >
              Rapatkan Urutan
            </button>
          )}

          <button
            type="button"
            onClick={onAddWeatherRow}
            className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:text-amber-500 flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-xl border border-amber-500/30 hover:bg-amber-500/10 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Periode
          </button>
        </div>
      </div>

      {!weatherValidation.isValid && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 text-xs flex items-center gap-2 animate-in fade-in">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="font-medium">{weatherValidation.generalError}</span>
        </div>
      )}

      <div className="w-full space-y-3">
        {weatherTimeline.map((row, idx) => {
          const rowError = weatherValidation.rowErrors[row.id];
          const duration = formatWeatherDuration(row.startTime, row.endTime);

          return (
            <div
              key={row.id}
              className={`w-full p-3.5 rounded-2xl border transition-all ${
                rowError
                  ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900/80 shadow-xs'
                  : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-800'
              } space-y-3`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Periode #{idx + 1}
                  </span>
                  {duration && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/25">
                      ⏱️ {duration}
                    </span>
                  )}
                </div>

                {weatherTimeline.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteWeather(row.id)}
                    className="text-[11px] font-bold text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-1 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                    title="Hapus Periode Ini"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                )}
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  Kondisi Cuaca:
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {WEATHER_CHIPS.map((item) => {
                    const isSelected = row.condition === item.label;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => onUpdateWeather(row.id, 'condition', item.label)}
                        className={`py-1.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500 text-slate-950 shadow-xs ring-2 ring-amber-400 font-black'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <span>{item.icon}</span>
                        <span className="text-[11px]">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 items-center pt-0.5">
                <div>
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                    Jam Mulai (WIB):
                  </label>
                  <select
                    value={row.startTime}
                    onChange={(e) => onUpdateWeather(row.id, 'startTime', e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-xs"
                  >
                    {TIME_OPTIONS_30MIN.slice(0, -1).map((t) => (
                      <option key={t} value={t}>
                        {t} WIB
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                    Jam Selesai (WIB):
                  </label>
                  <select
                    value={row.endTime}
                    onChange={(e) => onUpdateWeather(row.id, 'endTime', e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-xs"
                  >
                    {TIME_OPTIONS_30MIN.slice(1).map((t) => (
                      <option key={t} value={t}>
                        {t} WIB
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {rowError && (
                <div className="text-[10px] font-bold text-rose-500 flex items-center gap-1 pt-0.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{rowError}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
