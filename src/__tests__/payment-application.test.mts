import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildUsagePrintLines,
  cleanApplicantDisplayName,
  formatRupiahVoucher,
  generatePaymentDocumentNo,
  generatePaymentWhatsAppText,
  getPaymentStatusMeta,
  getPaymentTypeLabel,
  padToFixedBoxes,
  splitDateTo6Boxes,
  splitDateTo8Boxes,
  toRomanMonth,
} from '../lib/payment-utils.ts';
import type {
  PaymentApplication,
  PaymentApplicationStatus,
  PaymentType,
} from '../types/payment.ts';

function makePaymentApplication(
  overrides: Partial<PaymentApplication> = {}
): PaymentApplication {
  return {
    id: 'pa-004',
    site_id: 'site-1',
    document_no: 'PA/SXY/26/XII/004',
    revision: 0,
    company_name: 'PT. Sekolah Guang Ming',
    application_date: '2026-12-18',
    payee_name: 'Valentinus Nanang Wibisono',
    applicant_name: 'Felix Salim (Project Director)',
    number_of_evidences: 2,
    invoice_files: [
      {
        id: 'inv-1',
        category: 'invoice',
        name: 'invoice-004.pdf',
        url: 'https://example.com/invoice-004.pdf',
        provider: 'supabase',
        uploaded_at: '2026-12-18T02:00:00.000Z',
      },
    ],
    evidence_files: [
      {
        id: 'ev-1',
        category: 'evidence',
        name: 'evidence-1.jpg',
        url: 'https://example.com/evidence-1.jpg',
        provider: 'supabase',
        uploaded_at: '2026-12-18T02:05:00.000Z',
      },
      {
        id: 'ev-2',
        category: 'evidence',
        name: 'evidence-2.jpg',
        url: 'https://example.com/evidence-2.jpg',
        provider: 'supabase',
        uploaded_at: '2026-12-18T02:06:00.000Z',
      },
    ],
    usage_description:
      'Pembayaran termin ke-2\nPekerjaan struktur bangunan\nProyek Sekolah Guang Ming',
    bank_name: 'Mandiri',
    bank_account_no: '137-000-5124-272',
    bank_account_holder: 'Valentinus Nanang Wibisono',
    is_for_payment: true,
    payment_amount: 23000000,
    is_write_off_advance: false,
    write_off_amount: 0,
    payment_type: 'telegraphic_transfer',
    status: 'submitted',
    superior_name: 'Mariana & Efendy',
    payment_approved_by: 'Agustinus Tan',
    payment_approved_title: 'Project Director',
    created_at: '2026-12-18T02:00:00.000Z',
    ...overrides,
  };
}

describe('toRomanMonth', () => {
  it('converts months 1..12 to Roman numerals I..XII', () => {
    const expected = [
      'I',
      'II',
      'III',
      'IV',
      'V',
      'VI',
      'VII',
      'VIII',
      'IX',
      'X',
      'XI',
      'XII',
    ];
    expected.forEach((roman, idx) => {
      assert.equal(toRomanMonth(idx + 1), roman);
    });
  });

  it('clamps out-of-range and handles invalid numeric inputs safely', () => {
    assert.equal(toRomanMonth(0), 'I');
    assert.equal(toRomanMonth(-5), 'I');
    assert.equal(toRomanMonth(13), 'XII');
    assert.equal(toRomanMonth(99), 'XII');
    assert.equal(toRomanMonth(4.9), 'IV');
    assert.equal(toRomanMonth(Number.NaN), 'I');
    assert.equal(toRomanMonth(Number.POSITIVE_INFINITY), 'I');
    assert.equal(toRomanMonth(Number.NEGATIVE_INFINITY), 'I');
  });
});

describe('generatePaymentDocumentNo', () => {
  it('generates PA/SXY/26/XII/001 when existingDocNos is empty', () => {
    assert.equal(generatePaymentDocumentNo('2026-12-18', []), 'PA/SXY/26/XII/001');
  });

  it('increments PA/SXY/26/XII/004 to PA/SXY/26/XII/005', () => {
    assert.equal(
      generatePaymentDocumentNo('2026-12-18', ['PA/SXY/26/XII/004']),
      'PA/SXY/26/XII/005'
    );
  });

  it('ignores documents from different months, years, or project codes', () => {
    const existing = [
      'PA/SXY/26/XI/099',
      'PA/SXY/25/XII/050',
      'PA/ABC/26/XII/077',
      'INV/SXY/26/XII/010',
      'PA/SXY/26/XII/002',
    ];
    assert.equal(generatePaymentDocumentNo('2026-12-18', existing), 'PA/SXY/26/XII/003');
  });

  it('takes max sequence + 1 across non-sequential gaps and matches case-insensitively', () => {
    const existing = [
      'PA/SXY/26/XII/001',
      'pa/sxy/26/xii/012',
      'PA/SXY/26/XII/004',
      '  Pa/Sxy/26/Xii/007  ',
    ];
    assert.equal(generatePaymentDocumentNo('2026-12-18', existing), 'PA/SXY/26/XII/013');
  });

  it('supports a custom projectCode with trimming and uppercasing', () => {
    assert.equal(
      generatePaymentDocumentNo('2026-12-18', ['PA/GMP/26/XII/009'], ' gmp '),
      'PA/GMP/26/XII/010'
    );
    assert.equal(
      generatePaymentDocumentNo('2026-01-05', [], 'PRJ'),
      'PA/PRJ/26/I/001'
    );
  });
});

describe('cleanApplicantDisplayName', () => {
  it('strips trailing parenthetical role suffix', () => {
    assert.equal(cleanApplicantDisplayName('Felix Salim (Project Director)'), 'Felix Salim');
  });

  it('returns plain name unchanged', () => {
    assert.equal(cleanApplicantDisplayName('Felix Salim'), 'Felix Salim');
  });

  it('returns default Admin Proyek for empty, undefined, or whitespace-only inputs', () => {
    assert.equal(cleanApplicantDisplayName(''), 'Admin Proyek');
    assert.equal(cleanApplicantDisplayName('   '), 'Admin Proyek');
    assert.equal(cleanApplicantDisplayName(undefined), 'Admin Proyek');
    assert.equal(cleanApplicantDisplayName('(Project Director)'), 'Admin Proyek');
  });
});

describe('formatRupiahVoucher', () => {
  it('formats positive numbers and zero with comma thousand separators', () => {
    assert.equal(formatRupiahVoucher(23000000), 'Rp 23,000,000');
    assert.equal(formatRupiahVoucher(0), 'Rp 0');
  });

  it('omits Rp prefix when includePrefix is false', () => {
    assert.equal(formatRupiahVoucher(23000000, false), '23,000,000');
    assert.equal(formatRupiahVoucher(0, false), '0');
  });

  it('handles negative values, decimals, and non-finite inputs safely', () => {
    assert.equal(formatRupiahVoucher(-1500000), '-Rp 1,500,000');
    assert.equal(formatRupiahVoucher(1234.6), 'Rp 1,235');
    assert.equal(formatRupiahVoucher(Number.NaN), 'Rp 0');
  });
});

describe('splitDateTo8Boxes & splitDateTo6Boxes', () => {
  it('splits YYYY-MM-DD into DDMMYYYY (8 boxes) and DDMMYY (6 boxes)', () => {
    assert.deepEqual(splitDateTo8Boxes('2026-12-18'), [
      '1',
      '8',
      '1',
      '2',
      '2',
      '0',
      '2',
      '6',
    ]);
    assert.deepEqual(splitDateTo6Boxes('2026-12-18'), ['1', '8', '1', '2', '2', '6']);
  });

  it('returns arrays of empty strings for empty, null, undefined, or invalid dates', () => {
    const empty8 = ['', '', '', '', '', '', '', ''];
    const empty6 = ['', '', '', '', '', ''];

    for (const input of ['', '   ', null, undefined, '2026-13-40', 'not-a-date']) {
      assert.deepEqual(splitDateTo8Boxes(input), empty8);
      assert.deepEqual(splitDateTo6Boxes(input), empty6);
    }
  });
});

describe('padToFixedBoxes', () => {
  it('uppercases, pads short codes with empty strings, and truncates long codes cleanly', () => {
    assert.deepEqual(padToFixedBoxes('sxy', 6), ['S', 'X', 'Y', '', '', '']);
    assert.deepEqual(padToFixedBoxes(' ab12cd ', 4), ['A', 'B', '1', '2']);
    assert.deepEqual(padToFixedBoxes(undefined, 3), ['', '', '']);
    assert.deepEqual(padToFixedBoxes(null, 2), ['', '']);
    assert.deepEqual(padToFixedBoxes('abc', 0), []);
  });
});

describe('buildUsagePrintLines', () => {
  it('always returns length 6 and formats specimen PA/SXY/26/XII/004 accurately', () => {
    const usage = [
      'Pembayaran termin ke-2',
      'Pekerjaan struktur bangunan',
      'Proyek Sekolah Guang Ming',
    ].join('\n');

    const lines = buildUsagePrintLines(
      usage,
      'Mandiri',
      '137-000-5124-272',
      'Valentinus Nanang Wibisono'
    );

    assert.equal(lines.length, 6);
    assert.deepEqual(lines, [
      'Pembayaran termin ke-2',
      'Pekerjaan struktur bangunan',
      'Proyek Sekolah Guang Ming',
      '',
      'Mandiri : 137-000-5124-272',
      'a/n Valentinus Nanang Wibisono',
    ]);
  });

  it('does not duplicate bank account if bankAccountNo already appears in usageDescription', () => {
    const usage = [
      'Pelunasan invoice vendor',
      'Transfer ke Mandiri 137-000-5124-272',
      'a/n Valentinus Nanang Wibisono',
    ].join('\n');

    const lines = buildUsagePrintLines(
      usage,
      'Mandiri',
      '137-000-5124-272',
      'Valentinus Nanang Wibisono'
    );

    assert.equal(lines.length, 6);
    assert.deepEqual(lines, [
      'Pelunasan invoice vendor',
      'Transfer ke Mandiri 137-000-5124-272',
      'a/n Valentinus Nanang Wibisono',
      '',
      '',
      '',
    ]);
  });

  it('handles >4 usage lines gracefully without overflowing length 6 when bank info is appended', () => {
    const usage = [
      'Baris 1',
      'Baris 2',
      'Baris 3',
      'Baris 4',
      'Baris 5',
    ].join('\n');

    const lines = buildUsagePrintLines(
      usage,
      'Mandiri',
      '137-000-5124-272',
      'Valentinus Nanang Wibisono'
    );

    assert.equal(lines.length, 6);
    assert.equal(lines[0], 'Baris 1');
    assert.equal(lines[1], 'Baris 2');
    assert.equal(lines[2], 'Baris 3');
    assert.equal(lines[3], 'Baris 4 Baris 5');
    assert.equal(lines[4], 'Mandiri : 137-000-5124-272');
    assert.equal(lines[5], 'a/n Valentinus Nanang Wibisono');
  });

  it('handles >6 usage lines gracefully without bank info', () => {
    const usage = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'].join('\n');
    const lines = buildUsagePrintLines(usage);

    assert.equal(lines.length, 6);
    assert.deepEqual(lines, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6 L7']);
  });
});

describe('getPaymentStatusMeta & getPaymentTypeLabel', () => {
  it('returns valid Indonesian labels and badge classes for all status enum values', () => {
    const statuses: PaymentApplicationStatus[] = [
      'draft',
      'submitted',
      'verified',
      'approved',
      'paid',
      'rejected',
    ];

    for (const status of statuses) {
      const meta = getPaymentStatusMeta(status);
      assert.ok(meta.label.trim().length > 0, `label missing for ${status}`);
      assert.ok(meta.shortLabel.trim().length > 0, `shortLabel missing for ${status}`);
      assert.ok(meta.badgeClass.trim().length > 0, `badgeClass missing for ${status}`);
    }

    assert.equal(getPaymentStatusMeta('draft').label, 'Draf');
    assert.equal(getPaymentStatusMeta('submitted').label, 'Diajukan');
    assert.equal(getPaymentStatusMeta('verified').label, 'Terverifikasi Accounting');
    assert.equal(getPaymentStatusMeta('approved').label, 'Disetujui Direktur');
    assert.equal(getPaymentStatusMeta('paid').label, 'Sudah Dibayar');
    assert.equal(getPaymentStatusMeta('rejected').label, 'Ditolak');
  });

  it('returns valid labels for all payment type enum values', () => {
    const types: PaymentType[] = [
      'unset',
      'cash',
      'cheque_giro',
      'letter_transfer',
      'telegraphic_transfer',
      'others',
    ];

    for (const type of types) {
      const label = getPaymentTypeLabel(type);
      assert.ok(label.trim().length > 0, `label missing for ${type}`);
    }

    assert.equal(getPaymentTypeLabel('unset'), 'Belum Ditentukan');
    assert.equal(getPaymentTypeLabel('cash'), 'Cash / Tunai');
    assert.equal(getPaymentTypeLabel('cheque_giro'), 'Cheque / Giro');
    assert.equal(getPaymentTypeLabel('letter_transfer'), 'Letter Transfer');
    assert.equal(getPaymentTypeLabel('telegraphic_transfer'), 'Telegraphic Transfer (TT)');
    assert.equal(getPaymentTypeLabel('others'), 'Lainnya');
  });
});

describe('generatePaymentWhatsAppText', () => {
  it('includes document metadata, bank info, formatted Rupiah amount, approvers, and attachment counts', () => {
    const app = makePaymentApplication();
    const text = generatePaymentWhatsAppText(app);

    assert.ok(text.includes('PA/SXY/26/XII/004'));
    assert.ok(text.includes('PT. Sekolah Guang Ming'));
    assert.ok(text.includes('Valentinus Nanang Wibisono'));
    assert.ok(text.includes('Mandiri - 137-000-5124-272 (a/n Valentinus Nanang Wibisono)'));
    assert.ok(text.includes('Rp 23,000,000'));
    assert.ok(text.includes('Mariana & Efendy'));
    assert.ok(text.includes('Agustinus Tan'));
    assert.ok(text.includes('1 Invoice, 2 Evidence'));
  });

  it('falls back to number_of_evidences when evidence_files is empty and appends rejection reason', () => {
    const app = makePaymentApplication({
      invoice_files: [],
      evidence_files: [],
      number_of_evidences: 4,
      status: 'rejected',
      rejection_reason: 'Invoice kurang stempel basah',
    });
    const text = generatePaymentWhatsAppText(app);

    assert.ok(text.includes('0 Invoice, 4 Evidence'));
    assert.ok(text.includes('Status      : Ditolak'));
    assert.ok(text.includes('Catatan Penolakan : Invoice kurang stempel basah'));
  });
});
