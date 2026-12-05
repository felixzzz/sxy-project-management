'use client';

import React, { useState } from 'react';
import { Building, ChevronDown, ChevronUp, Plus, Trash2, Users } from 'lucide-react';
import { WorkerCategoryItem } from '@/types/attendance';

interface WorkforceBreakdownSectionProps {
  contractorName: string;
  staffList: WorkerCategoryItem[];
  manpowerList: WorkerCategoryItem[];
  staffTotal: number;
  manpowerTotal: number;
  grandTotalWorkers: number;
  onAddStaff: () => void;
  onUpdateStaff: (id: string, field: 'name' | 'count' | 'unit', val: string | number) => void;
  onDeleteStaff: (id: string) => void;
  onAddManpower: () => void;
  onUpdateManpower: (id: string, field: 'name' | 'count' | 'unit', val: string | number) => void;
  onDeleteManpower: (id: string) => void;
}

export function WorkforceBreakdownSection({
  contractorName,
  staffList,
  manpowerList,
  staffTotal,
  manpowerTotal,
  grandTotalWorkers,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  onAddManpower,
  onUpdateManpower,
  onDeleteManpower,
}: WorkforceBreakdownSectionProps) {
  const [showManpowerSection, setShowManpowerSection] = useState<boolean>(true);
  const [showStaffSection, setShowStaffSection] = useState<boolean>(false);

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3.5">
      {/* Grand Total Indicator */}
      <div className="p-3 rounded-xl bg-gradient-to-r from-blue-600/10 via-amber-500/10 to-emerald-500/10 border border-blue-500/20 flex items-center justify-between">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Karyawan Staff & Pekerja Harian
          </span>
          <div className="font-mono text-xl font-extrabold text-blue-600 dark:text-blue-400">
            {grandTotalWorkers} Orang Total
          </div>
        </div>
        <div className="text-right text-[11px] font-mono">
          <span className="text-slate-700 dark:text-slate-300 font-bold">
            {staffTotal} Staff
          </span>
          <span className="text-slate-400"> + </span>
          <span className="text-amber-600 dark:text-amber-400 font-bold">
            {manpowerTotal} Manpower
          </span>
        </div>
      </div>

      {/* A. Manpower Lapangan & Alat Berat */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowManpowerSection(!showManpowerSection)}
          className="w-full p-3 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Users className="w-4 h-4 text-amber-500" />
            Manpower & Alat Berat:{' '}
            <strong className="text-amber-600 dark:text-amber-400">
              {manpowerTotal} Orang
            </strong>
          </span>
          {showManpowerSection ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {showManpowerSection && (
          <div className="p-3 space-y-2 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800/60">
            {manpowerList.map((item, idx) => (
              <div
                key={item.id}
                className="pt-2 pb-1 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex-1 flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] text-slate-400 font-mono w-4 shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => onUpdateManpower(item.id, 'name', e.target.value)}
                    placeholder="Nama Kategori / Alat"
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-amber-500 bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:bg-white dark:focus:bg-slate-800 focus:outline-none transition-colors"
                  />
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateManpower(item.id, 'count', item.count - 1)}
                    className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 font-bold cursor-pointer transition-colors"
                    title="Kurang 1"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={item.count}
                    onChange={(e) => onUpdateManpower(item.id, 'count', e.target.value)}
                    className="w-10 py-1 text-center font-mono font-bold text-xs bg-slate-50 dark:bg-slate-800/80 rounded-md border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateManpower(item.id, 'count', item.count + 1)}
                    className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 font-bold cursor-pointer transition-colors"
                    title="Tambah 1"
                  >
                    +
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteManpower(item.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors ml-0.5 cursor-pointer"
                    title="Hapus Kategori"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  onAddManpower();
                  setShowManpowerSection(true);
                }}
                className="w-full py-2 px-3 border border-dashed border-amber-500/40 hover:border-amber-500 rounded-xl text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-500/5 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Kategori Manpower / Alat Berat
              </button>
            </div>
          </div>
        )}
      </div>

      {/* B. Staff Kontraktor */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowStaffSection(!showStaffSection)}
          className="w-full p-3 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Building className="w-4 h-4 text-blue-500" />
            Staff {contractorName}:{' '}
            <strong className="text-blue-600 dark:text-blue-400">
              {staffTotal} Orang
            </strong>
          </span>
          {showStaffSection ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {showStaffSection && (
          <div className="p-3 space-y-2 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800/60 max-h-72 overflow-y-auto">
            {staffList.map((item, idx) => (
              <div
                key={item.id}
                className="pt-2 pb-1 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex-1 flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] text-slate-400 font-mono w-4 shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => onUpdateStaff(item.id, 'name', e.target.value)}
                    placeholder="Posisi Staff (PM, SM, HSE...)"
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-blue-500 bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:bg-white dark:focus:bg-slate-800 focus:outline-none transition-colors"
                  />
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateStaff(item.id, 'count', item.count - 1)}
                    className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 font-bold cursor-pointer transition-colors"
                    title="Kurang 1"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={item.count}
                    onChange={(e) => onUpdateStaff(item.id, 'count', e.target.value)}
                    className="w-10 py-1 text-center font-mono font-bold text-xs bg-slate-50 dark:bg-slate-800/80 rounded-md border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateStaff(item.id, 'count', item.count + 1)}
                    className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 font-bold cursor-pointer transition-colors"
                    title="Tambah 1"
                  >
                    +
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteStaff(item.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors ml-0.5 cursor-pointer"
                    title="Hapus Posisi"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  onAddStaff();
                  setShowStaffSection(true);
                }}
                className="w-full py-2 px-3 border border-dashed border-blue-500/40 hover:border-blue-500 rounded-xl text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-500/5 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Posisi Staff BBS
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
