function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, totalMinutes));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

// 30-Minute Increment Options strictly between 08:00 and 22:00
export const TIME_OPTIONS_30MIN = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
  '17:00', '17:30', '18:00', '18:30', '19:00', '19:30',
  '20:00', '20:30', '21:00', '21:30', '22:00',
];

export interface WeatherTimelineRow {
  id: string;
  startTime: string; // e.g. "08:00"
  endTime: string;   // e.g. "15:30"
  condition: string; // e.g. "Cerah"
}

export interface WeatherValidationResult {
  isValid: boolean;
  rowErrors: Record<string, string>;
  generalError?: string;
}

// Convert "HH:mm" to minutes from midnight
export function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

// Calculate duration string (e.g. "7 jam 30 mnt")
export function formatWeatherDuration(startTime: string, endTime: string): string {
  const startM = timeToMinutes(startTime);
  const endM = timeToMinutes(endTime);
  if (endM <= startM) return '';
  const diff = endM - startM;
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hours > 0 && mins > 0) return `${hours} jam ${mins} mnt`;
  if (hours > 0) return `${hours} jam`;
  return `${mins} mnt`;
}

// Strictly Validate No-Overlap and Start < End
export function validateWeatherTimeline(rows: WeatherTimelineRow[]): WeatherValidationResult {
  const errorsMap: Record<string, string> = {};
  let generalError: string | undefined;

  // 1. Validasi jam selesai harus lebih besar dari jam mulai
  rows.forEach((row) => {
    const startM = timeToMinutes(row.startTime);
    const endM = timeToMinutes(row.endTime);

    if (endM <= startM) {
      errorsMap[row.id] = `Jam selesai (${row.endTime}) harus lebih akhir dari jam mulai (${row.startTime}).`;
      if (!generalError) generalError = errorsMap[row.id];
    }
  });

  // 2. Validasi tumpang tindih (overlap)
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const rowA = rows[i];
      const rowB = rows[j];
      const startA = timeToMinutes(rowA.startTime);
      const endA = timeToMinutes(rowA.endTime);
      const startB = timeToMinutes(rowB.startTime);
      const endB = timeToMinutes(rowB.endTime);

      if (startA < endB && endA > startB) {
        const msgA = `Tumpang tindih dengan Periode #${j + 1} (${rowB.startTime} - ${rowB.endTime}).`;
        const msgB = `Tumpang tindih dengan Periode #${i + 1} (${rowA.startTime} - ${rowA.endTime}).`;
        errorsMap[rowA.id] = errorsMap[rowA.id] ? `${errorsMap[rowA.id]} & ${msgA}` : msgA;
        errorsMap[rowB.id] = errorsMap[rowB.id] ? `${errorsMap[rowB.id]} & ${msgB}` : msgB;
        if (!generalError) {
          generalError = `Periode cuaca #${i + 1} dan #${j + 1} tumpang tindih (overlapping). Waktu cuaca tidak boleh overlapping.`;
        }
      }
    }
  }

  return {
    isValid: Object.keys(errorsMap).length === 0,
    rowErrors: errorsMap,
    generalError,
  };
}

// Auto-chain: Rapatkan waktu berurutan agar otomatis tidak ada celah & tanpa overlap (maks 22:00)
export function autoChainWeatherTimeline(rows: WeatherTimelineRow[]): WeatherTimelineRow[] {
  if (rows.length <= 1) return rows;
  const sorted = [...rows].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );
  const chained: WeatherTimelineRow[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) {
      chained.push(sorted[i]);
    } else {
      const prevRow = chained[i - 1];
      const prevEndM = timeToMinutes(prevRow.endTime);
      const currentDurationM = Math.max(
        30,
        timeToMinutes(sorted[i].endTime) - timeToMinutes(sorted[i].startTime)
      );
      const newEndM = Math.min(22 * 60, prevEndM + currentDurationM);
      chained.push({
        ...sorted[i],
        startTime: prevRow.endTime,
        endTime: minutesToTime(newEndM),
      });
    }
  }
  return chained;
}
