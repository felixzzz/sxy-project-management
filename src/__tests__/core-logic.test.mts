import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateDistanceHaversine,
  isGpsAccuracyAcceptable,
  isWithinGeofence,
} from '../lib/geo/haversine.ts';
import {
  determineCheckInStatus,
  determineCheckOutStatus,
  escapeCsvCell,
  generateWhatsAppReportText,
  getDayNameID,
  getWIBDayBoundsISO,
  toWIBDateString,
} from '../lib/utils.ts';
import {
  autoChainWeatherTimeline,
  formatWeatherDuration,
  validateWeatherTimeline,
} from '../lib/report-weather.ts';

describe('Geofencing & Haversine Accuracy', () => {
  const siteLat = -6.1386571;
  const siteLng = 106.7420345;

  it('returns 0m when user is at exact site coordinates', () => {
    const dist = calculateDistanceHaversine(siteLat, siteLng, siteLat, siteLng);
    assert.equal(dist, 0);
  });

  it('approves coordinates inside 100m radius and rejects outside', () => {
    // ~35m away
    const inside = isWithinGeofence(-6.1384, 106.7421, siteLat, siteLng, 100);
    assert.equal(inside.isWithin, true);
    assert.ok(inside.distanceMeters < 100);

    // ~350m away
    const outside = isWithinGeofence(-6.1355, 106.742, siteLat, siteLng, 100);
    assert.equal(outside.isWithin, false);
    assert.ok(outside.excessMeters > 200);
  });

  it('enforces custom site max_gps_accuracy threshold', () => {
    assert.equal(isGpsAccuracyAcceptable(35, 50), true);
    assert.equal(isGpsAccuracyAcceptable(50, 50), true);
    assert.equal(isGpsAccuracyAcceptable(65, 50), false);
    assert.equal(isGpsAccuracyAcceptable(null, 50), true);
  });
});

describe('WIB Timezone & Attendance Work-Hour Rules', () => {
  it('maps pre-07:00 WIB check-ins (previous UTC day) to the right WIB date', () => {
    // 2026-12-04T23:30:00Z == 2026-12-05 06:30:00 WIB
    const earlyMorningUTC = '2026-12-04T23:30:00.000Z';
    assert.equal(toWIBDateString(earlyMorningUTC), '2026-12-05');
  });

  it('computes exact UTC bounds for a WIB calendar day', () => {
    const bounds = getWIBDayBoundsISO('2026-12-05');
    assert.equal(bounds.startISO, '2026-12-04T17:00:00.000Z');
    assert.equal(bounds.endISO, '2026-12-05T16:59:59.999Z');
    assert.equal(getDayNameID('2026-12-05'), 'Sabtu');
  });

  it('marks check-in present within tolerance and late after tolerance', () => {
    // Work start 08:00 WIB, tolerance 15m -> deadline 08:15 WIB (01:15 UTC)
    const onTime = '2026-12-05T01:15:00.000Z'; // 08:15 WIB
    const lateByOneMin = '2026-12-05T01:16:00.000Z'; // 08:16 WIB

    assert.equal(determineCheckInStatus(onTime, '08:00', 15), 'present');
    assert.equal(determineCheckInStatus(lateByOneMin, '08:00', 15), 'late');
  });

  it('marks overtime on check-out >= 30m past work_end_time while preserving late status', () => {
    // Work end 17:00 WIB (10:00 UTC); 18:00 WIB == 11:00 UTC
    const checkoutAt18WIB = '2026-12-05T11:00:00.000Z';
    assert.equal(determineCheckOutStatus('present', checkoutAt18WIB, '17:00', true), 'overtime');
    assert.equal(determineCheckOutStatus('present', checkoutAt18WIB, '17:00', false), 'present');
    assert.equal(determineCheckOutStatus('late', checkoutAt18WIB, '17:00', true), 'late');
  });
});

describe('Weather Timeline Validation & Auto-Chain', () => {
  it('detects overlapping weather periods and end <= start errors', () => {
    const invalidEnd = validateWeatherTimeline([
      { id: '1', startTime: '15:00', endTime: '14:00', condition: 'Cerah' },
    ]);
    assert.equal(invalidEnd.isValid, false);

    const overlapping = validateWeatherTimeline([
      { id: '1', startTime: '08:00', endTime: '15:30', condition: 'Cerah' },
      { id: '2', startTime: '15:00', endTime: '17:00', condition: 'Hujan' },
    ]);
    assert.equal(overlapping.isValid, false);

    const chained = autoChainWeatherTimeline([
      { id: '1', startTime: '08:00', endTime: '15:30', condition: 'Cerah' },
      { id: '2', startTime: '15:00', endTime: '17:00', condition: 'Hujan' },
    ]);
    assert.equal(validateWeatherTimeline(chained).isValid, true);
    assert.equal(chained[1].startTime, '15:30');
    assert.equal(formatWeatherDuration('08:00', '15:30'), '7 jam 30 mnt');
  });
});

describe('CSV Escaping & WhatsApp Report Generator', () => {
  it('escapes quotes, commas, newlines, and hash characters safely for CSV', () => {
    assert.equal(escapeCsvCell('Zona #1, "Tower"\nBaris 2'), '"Zona #1, ""Tower"" Baris 2"');
    assert.equal(escapeCsvCell(42), '42');
  });

  it('generates formatted WhatsApp daily report text', () => {
    const text = generateWhatsAppReportText({
      report_date: '2026-12-05',
      work_day_name: 'Sabtu',
      work_hours: 'Jam 08.00 sd 17.00 WIB',
      contractor_name: 'PT. BERCA BUANA SAKTI',
      work_category: 'PEKERJAAN STRUKTUR',
      work_completed: '1. Pengecoran kolom K1\n2. Bekisting balok',
      staff_total: 10,
      manpower_total: 20,
      total_workers: 30,
      photos: [{ id: 'p1', url: 'https://example.com/1.jpg', caption: 'Pengecoran K1' }],
    });

    assert.ok(text.includes('Sekolah GJ - Guang Ming Pusat'));
    assert.ok(text.includes('PEKERJAAN STRUKTUR'));
    assert.ok(text.includes('Total karyawan staff dan pekerja harian = 30 orang'));
    assert.ok(text.includes('Foto 1: Pengecoran K1'));
  });
});
