'use client';

import React from 'react';
import {
  UserPlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import { UserProfile } from '@/types/attendance';

interface AdminStaffTabProps {
  profiles: UserProfile[];
  onOpenAddModal: () => void;
  onEditStaff: (staff: UserProfile) => void;
  onDeleteStaff: (staff: UserProfile) => void;
  onToggleActive: (staff: UserProfile) => void;
}

export function AdminStaffTab({
  profiles,
  onOpenAddModal,
  onEditStaff,
  onDeleteStaff,
  onToggleActive,
}: AdminStaffTabProps) {
  const activeCount = profiles.filter((p) => p.is_active !== false).length;

  return (
    <div className="space-y-4">
      <div className="bg-slate-900/90 p-4 rounded-2xl border border-amber-500/15 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-white">Daftar Tim & Pekerja Proyek</h3>
          <p className="text-xs text-slate-400">
            {activeCount} akun aktif dari {profiles.length} total personil
          </p>
        </div>

        <button
          onClick={onOpenAddModal}
          className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
        >
          <UserPlus className="w-4 h-4 stroke-[2.5]" />
          <span>Tambah Staf Baru</span>
        </button>
      </div>

      {/* Roster Table */}
      <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Nama Personil</th>
                <th className="py-3 px-4">Peran / Role</th>
                <th className="py-3 px-4">Jabatan Lapangan</th>
                <th className="py-3 px-4">Email Login</th>
                <th className="py-3 px-4">No. HP / WA</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {profiles.map((p) => (
                <tr key={p.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                    {p.full_name}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      p.role === 'admin'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : p.role === 'mandor'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {p.role}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                    {p.job_position}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                    {p.email}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                    {p.phone_number || '-'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <button
                      onClick={() => onToggleActive(p)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-all ${
                        p.is_active !== false
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800 hover:bg-emerald-900'
                          : 'bg-rose-950 text-rose-400 border border-rose-800 hover:bg-rose-900'
                      }`}
                      title="Klik untuk toggle status aktif"
                    >
                      {p.is_active !== false ? '● Aktif' : '○ Nonaktif'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => onEditStaff(p)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-amber-500/20 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                        title="Edit Staf"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteStaff(p)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                        title="Hapus Akun"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
