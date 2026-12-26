import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_SITE,
  MOCK_PAYMENT_APPLICATIONS,
  MOCK_PAYMENT_VENDORS,
} from '@/lib/mock-data';
import {
  cleanApplicantDisplayName,
  generatePaymentDocumentNo,
} from '@/lib/payment-utils';
import {
  getActiveStorageProviderInfo,
  refreshAttachmentSignedUrls,
  uploadPaymentFile,
} from '@/lib/storage/payment-storage';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
  createPrivilegedOrSessionClient,
  requireAdminUser,
  type AuthenticatedContext,
} from '@/lib/supabase/server';
import { toWIBDateString } from '@/lib/utils';
import {
  DEFAULT_PAYMENT_APPROVER_NAME,
  DEFAULT_PAYMENT_APPROVER_TITLE,
  DEFAULT_PROJECT_DOC_CODE,
  DEFAULT_SUPERIOR_NAME,
  PAYMENT_DOCUMENT_BUCKET,
  type PaymentApplication,
  type PaymentApplicationStatus,
  type PaymentAttachmentFile,
  type PaymentStorageProvider,
  type PaymentType,
  type PaymentVendor,
} from '@/types/payment';

const ALLOWED_PAYMENT_TYPES = new Set<PaymentType>([
  'unset',
  'cash',
  'cheque_giro',
  'letter_transfer',
  'telegraphic_transfer',
  'others',
]);

const ALLOWED_STATUSES = new Set<PaymentApplicationStatus>([
  'draft',
  'submitted',
  'verified',
  'approved',
  'paid',
  'rejected',
]);

const ALLOWED_STORAGE_PROVIDERS = new Set<PaymentStorageProvider>([
  'supabase',
  'gdrive',
  'gdrive_link',
  'mock',
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 9999999999999.99;

function isValidUUID(value?: string | null): value is string {
  return Boolean(value && UUID_REGEX.test(value));
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeNullableString(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parsePaymentType(value: unknown, fallback: PaymentType = 'unset'): PaymentType | null {
  if (value === undefined || value === null || value === '') return fallback;
  const str = String(value).trim() as PaymentType;
  return ALLOWED_PAYMENT_TYPES.has(str) ? str : null;
}

function parseStatus(
  value: unknown,
  fallback: PaymentApplicationStatus = 'submitted'
): PaymentApplicationStatus | null {
  if (value === undefined || value === null || value === '') return fallback;
  const str = String(value).trim() as PaymentApplicationStatus;
  return ALLOWED_STATUSES.has(str) ? str : null;
}

function parseAmount(value: unknown, fallback = 0): number | null {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > MAX_AMOUNT) return null;
  return Math.round(num * 100) / 100;
}

function parseNonNegativeInt(value: unknown, fallback = 0): number | null {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num) || num > 100000) return null;
  return num;
}

function parseRevision(value: unknown, fallback = 1): number | null {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 1 || !Number.isInteger(num) || num > 9999) return null;
  return num;
}

function parseOptionalDate(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, value: null };
  const trimmed = String(value).trim();
  if (!trimmed) return { ok: true, value: null };
  if (!DATE_REGEX.test(trimmed)) return { ok: false };
  const [y, m, d] = trimmed.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return { ok: false };
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return { ok: false };
  }
  return { ok: true, value: trimmed };
}

function isHttpUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function parseStorageTarget(value: unknown): 'supabase' | 'gdrive' {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return normalized === 'gdrive' ? 'gdrive' : 'supabase';
}

function sanitizeAttachmentList(
  raw: unknown,
  category: 'invoice' | 'evidence'
): { ok: true; files: PaymentAttachmentFile[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, files: [] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: `Format ${category}_files harus berupa array.` };
  }

  const sanitized: PaymentAttachmentFile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: `Item lampiran pada ${category}_files tidak valid.` };
    }
    const obj = item as Record<string, unknown>;
    const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
    const rawProvider =
      typeof obj.provider === 'string' ? (obj.provider.trim() as PaymentStorageProvider) : 'gdrive_link';

    if (!ALLOWED_STORAGE_PROVIDERS.has(rawProvider)) {
      return { ok: false, error: `Provider lampiran '${rawProvider}' tidak valid.` };
    }

    if (!rawUrl) {
      return { ok: false, error: `URL lampiran pada ${category}_files wajib diisi.` };
    }

    if (rawProvider === 'gdrive_link' || rawProvider === 'gdrive') {
      if (!isHttpUrl(rawUrl)) {
        return {
          ok: false,
          error: `URL lampiran '${rawUrl}' harus menggunakan protokol http:// atau https://.`,
        };
      }
    } else if (rawProvider === 'supabase') {
      if (!isHttpUrl(rawUrl) && !obj.storage_path) {
        return {
          ok: false,
          error: `Lampiran Supabase pada ${category}_files tidak memiliki URL/path yang valid.`,
        };
      }
    } else if (rawProvider === 'mock') {
      if (!rawUrl.startsWith('data:') && !isHttpUrl(rawUrl)) {
        return {
          ok: false,
          error: `Lampiran mock pada ${category}_files tidak memiliki URL yang valid.`,
        };
      }
    }

    const sizeBytes =
      obj.size_bytes !== undefined && Number.isFinite(Number(obj.size_bytes)) && Number(obj.size_bytes) >= 0
        ? Math.round(Number(obj.size_bytes))
        : undefined;

    sanitized.push({
      id: normalizeOptionalString(obj.id) || crypto.randomUUID(),
      category,
      name: normalizeOptionalString(obj.name) || (category === 'invoice' ? 'Invoice' : 'Evidence'),
      url: rawUrl,
      storage_path: normalizeOptionalString(obj.storage_path),
      drive_file_id: normalizeOptionalString(obj.drive_file_id),
      provider: rawProvider,
      mime_type: normalizeOptionalString(obj.mime_type),
      size_bytes: sizeBytes,
      uploaded_at: normalizeOptionalString(obj.uploaded_at) || new Date().toISOString(),
    });
  }

  return { ok: true, files: sanitized };
}

interface ParsedRequestPayload {
  payload: Record<string, unknown>;
  invoiceFiles: File[];
  evidenceFiles: File[];
  storageTarget?: 'supabase' | 'gdrive';
}

async function parseIncomingRequest(
  req: NextRequest
): Promise<{ ok: true; data: ParsedRequestPayload } | { ok: false; error: string }> {
  const contentType = (req.headers.get('content-type') || '').toLowerCase();

  if (contentType.includes('multipart/form-data')) {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return { ok: false, error: 'Gagal membaca data multipart/form-data.' };
    }

    const rawPayload = formData.get('payload');
    let payload: Record<string, unknown> = {};
    if (typeof rawPayload === 'string' && rawPayload.trim().length > 0) {
      try {
        const parsed = JSON.parse(rawPayload);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { ok: false, error: 'Field payload harus berupa objek JSON.' };
        }
        payload = parsed as Record<string, unknown>;
      } catch {
        return { ok: false, error: 'Field payload bukan JSON yang valid.' };
      }
    }

    const invoiceFiles = formData
      .getAll('invoiceFiles')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const evidenceFiles = formData
      .getAll('evidenceFiles')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    const rawStorageTarget = formData.get('storageTarget') ?? payload.storageTarget;
    const storageTarget =
      rawStorageTarget !== undefined && rawStorageTarget !== null && String(rawStorageTarget).trim() !== ''
        ? parseStorageTarget(rawStorageTarget)
        : undefined;

    return { ok: true, data: { payload, invoiceFiles, evidenceFiles, storageTarget } };
  }

  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Body JSON harus berupa objek.' };
    }
    const payload = parsed as Record<string, unknown>;
    const storageTarget =
      payload.storageTarget !== undefined && payload.storageTarget !== null && String(payload.storageTarget).trim() !== ''
        ? parseStorageTarget(payload.storageTarget)
        : undefined;
    return {
      ok: true,
      data: { payload, invoiceFiles: [], evidenceFiles: [], storageTarget },
    };
  } catch {
    return { ok: false, error: 'Format JSON tidak valid.' };
  }
}

function sanitizePostgrestOrTerm(term: string): string {
  return term.replace(/[,()*\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchesApplicationSearch(app: PaymentApplication, queryLower: string): boolean {
  const haystacks = [
    app.document_no,
    app.company_name,
    app.payee_name,
    app.usage_description,
    app.bank_account_no,
  ];
  return haystacks.some((val) => typeof val === 'string' && val.toLowerCase().includes(queryLower));
}

function getMonthDateRange(year: number, month: number): { start: string; end: string } {
  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function isMissingTableError(error?: { code?: string; message?: string } | null): boolean {
  return Boolean(error && error.code === 'PGRST205');
}

const MISSING_TABLE_ERROR_MESSAGE =
  'Tabel database Payment Application belum dibuat di Supabase. Silakan jalankan MODUL 3 di supabase/schema.sql pada Supabase SQL Editor.';

function sortApplicationsDesc(items: PaymentApplication[]): PaymentApplication[] {
  return [...items].sort((a, b) => {
    const dateCmp = (b.application_date || '').localeCompare(a.application_date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

async function refreshApplicationUrls(
  supabase: SupabaseClient | null,
  app: PaymentApplication
): Promise<PaymentApplication> {
  const [invoiceFiles, evidenceFiles] = await Promise.all([
    refreshAttachmentSignedUrls(supabase, Array.isArray(app.invoice_files) ? app.invoice_files : []),
    refreshAttachmentSignedUrls(supabase, Array.isArray(app.evidence_files) ? app.evidence_files : []),
  ]);
  return {
    ...app,
    invoice_files: invoiceFiles,
    evidence_files: evidenceFiles,
  };
}

async function uploadAttachmentBatch(params: {
  supabase: SupabaseClient | null;
  files: File[];
  category: 'invoice' | 'evidence';
  documentNo: string;
  vendorName?: string;
  storageTarget: 'supabase' | 'gdrive';
}): Promise<PaymentAttachmentFile[]> {
  if (params.files.length === 0) return [];
  return Promise.all(
    params.files.map(async (file) => {
      const buffer = Buffer.from(await file.arrayBuffer());
      return uploadPaymentFile({
        supabase: params.supabase,
        fileBuffer: buffer,
        originalName: file.name || `${params.category}-${Date.now()}`,
        mimeType: file.type || 'application/octet-stream',
        category: params.category,
        documentNo: params.documentNo,
        vendorName: params.vendorName,
        preferredProvider: params.storageTarget,
      });
    })
  );
}

async function upsertVendorFromApplication(params: {
  supabase: SupabaseClient | null;
  configured: boolean;
  existingVendorId: string | null;
  appData: {
    company_name: string;
    company_code: string | null;
    location_name: string | null;
    location_code: string | null;
    payee_name: string;
    payee_id_no: string | null;
    payee_ext_no: string | null;
    bank_name: string | null;
    bank_account_no: string | null;
    bank_account_holder: string | null;
    cost_center_code: string | null;
    project_no: string | null;
    usage_description: string;
    payment_amount: number;
    payment_type: PaymentType;
  };
}): Promise<string | null> {
  const { supabase, configured, existingVendorId, appData } = params;
  const now = new Date().toISOString();

  const vendorPayload = {
    company_name: appData.company_name,
    company_code: appData.company_code,
    location_name: appData.location_name,
    location_code: appData.location_code,
    payee_name: appData.payee_name,
    payee_id_no: appData.payee_id_no,
    payee_ext_no: appData.payee_ext_no,
    bank_name: appData.bank_name,
    bank_account_no: appData.bank_account_no,
    bank_account_holder: appData.bank_account_holder,
    default_cost_center_code: appData.cost_center_code,
    default_project_no: appData.project_no,
    default_usage: appData.usage_description,
    default_amount: appData.payment_amount,
    default_payment_type: appData.payment_type,
    is_active: true,
    updated_at: now,
  };

  if (configured && supabase) {
    try {
      let targetVendorId: string | null = isValidUUID(existingVendorId) ? existingVendorId : null;

      if (!targetVendorId) {
        const { data: matched } = await supabase
          .from('payment_vendors')
          .select('id')
          .ilike('company_name', appData.company_name)
          .ilike('payee_name', appData.payee_name)
          .limit(1)
          .maybeSingle();
        if (matched?.id) {
          targetVendorId = matched.id as string;
        }
      }

      if (targetVendorId) {
        const { data: updated, error } = await supabase
          .from('payment_vendors')
          .update(vendorPayload)
          .eq('id', targetVendorId)
          .select('id')
          .maybeSingle();
        if (!error && updated?.id) {
          return updated.id as string;
        }
      }

      const { data: inserted, error: insertError } = await supabase
        .from('payment_vendors')
        .insert({ ...vendorPayload, created_at: now })
        .select('id')
        .single();

      if (insertError) {
        console.warn('[payment-applications] Gagal menyimpan master vendor:', insertError);
        return targetVendorId;
      }

      return (inserted?.id as string) || targetVendorId;
    } catch (err) {
      console.warn('[payment-applications] Exception saat upsert master vendor:', err);
      return isValidUUID(existingVendorId) ? existingVendorId : null;
    }
  }

  // Mode demo lokal
  const lowerCompany = appData.company_name.toLowerCase();
  const lowerPayee = appData.payee_name.toLowerCase();
  const idx = MOCK_PAYMENT_VENDORS.findIndex(
    (v) =>
      (existingVendorId && v.id === existingVendorId) ||
      (v.company_name.toLowerCase() === lowerCompany && v.payee_name.toLowerCase() === lowerPayee)
  );

  if (idx !== -1) {
    const existing = MOCK_PAYMENT_VENDORS[idx];
    MOCK_PAYMENT_VENDORS[idx] = {
      ...existing,
      company_name: appData.company_name,
      company_code: appData.company_code ?? existing.company_code,
      location_name: appData.location_name ?? existing.location_name,
      location_code: appData.location_code ?? existing.location_code,
      payee_name: appData.payee_name,
      payee_id_no: appData.payee_id_no ?? existing.payee_id_no,
      payee_ext_no: appData.payee_ext_no ?? existing.payee_ext_no,
      bank_name: appData.bank_name ?? existing.bank_name,
      bank_account_no: appData.bank_account_no ?? existing.bank_account_no,
      bank_account_holder: appData.bank_account_holder ?? existing.bank_account_holder,
      default_cost_center_code: appData.cost_center_code ?? existing.default_cost_center_code,
      default_project_no: appData.project_no ?? existing.default_project_no,
      default_usage: appData.usage_description,
      default_amount: appData.payment_amount,
      default_payment_type: appData.payment_type,
      is_active: true,
      updated_at: now,
    };
    return existing.id;
  }

  const newVendor: PaymentVendor = {
    id: crypto.randomUUID(),
    company_name: appData.company_name,
    company_code: appData.company_code ?? undefined,
    location_name: appData.location_name ?? undefined,
    location_code: appData.location_code ?? undefined,
    payee_name: appData.payee_name,
    payee_id_no: appData.payee_id_no ?? undefined,
    payee_ext_no: appData.payee_ext_no ?? undefined,
    bank_name: appData.bank_name ?? undefined,
    bank_account_no: appData.bank_account_no ?? undefined,
    bank_account_holder: appData.bank_account_holder ?? undefined,
    default_cost_center_code: appData.cost_center_code ?? undefined,
    default_project_no: appData.project_no ?? undefined,
    default_usage: appData.usage_description,
    default_amount: appData.payment_amount,
    default_payment_type: appData.payment_type,
    is_active: true,
    created_at: now,
    updated_at: now,
  };
  MOCK_PAYMENT_VENDORS.unshift(newVendor);
  return newVendor.id;
}

// GET: Ambil daftar payment applications dengan filter & refresh signed URLs (Khusus Admin)
export async function GET(req: NextRequest) {
  try {
    const configured = isSupabaseConfigured();
    if (configured) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;
    }

    const { searchParams } = new URL(req.url);
    const statusParam = normalizeOptionalString(searchParams.get('status'));
    const statusFilter =
      statusParam && statusParam !== 'all' && ALLOWED_STATUSES.has(statusParam as PaymentApplicationStatus)
        ? (statusParam as PaymentApplicationStatus)
        : null;

    const rawMonth = Number(searchParams.get('month'));
    const monthFilter =
      Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : null;

    const rawYear = Number(searchParams.get('year'));
    const yearFilter =
      Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100 ? rawYear : null;

    const search = (searchParams.get('search') || '').trim();
    const searchLower = search.toLowerCase();

    const limitParam = searchParams.get('limit');
    const rawLimit = limitParam !== null && limitParam.trim() !== '' ? Number(limitParam) : NaN;
    const limit = Number.isFinite(rawLimit)
      ? Math.min(500, Math.max(1, Math.trunc(rawLimit)))
      : 200;

    const storageInfo = getActiveStorageProviderInfo();

    if (configured) {
      const supabase = await createPrivilegedOrSessionClient();
      if (!supabase) {
        return NextResponse.json(
          { error: 'Koneksi database Supabase tidak tersedia.' },
          { status: 500 }
        );
      }

      let query = supabase
        .from('payment_applications')
        .select('*')
        .order('application_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (statusFilter) {
        query = query.eq('status', statusFilter);
      }

      if (yearFilter && monthFilter) {
        const range = getMonthDateRange(yearFilter, monthFilter);
        query = query.gte('application_date', range.start).lte('application_date', range.end);
      } else if (yearFilter) {
        query = query
          .gte('application_date', `${yearFilter}-01-01`)
          .lte('application_date', `${yearFilter}-12-31`);
      }

      if (search) {
        const safeTerm = sanitizePostgrestOrTerm(search);
        if (safeTerm) {
          query = query.or(
            [
              `document_no.ilike.%${safeTerm}%`,
              `company_name.ilike.%${safeTerm}%`,
              `payee_name.ilike.%${safeTerm}%`,
              `usage_description.ilike.%${safeTerm}%`,
              `bank_account_no.ilike.%${safeTerm}%`,
            ].join(',')
          );
        }
      }

      // Jika hanya month tanpa year yang diberikan, filter bulan dilakukan di JS sebelum pemotongan limit
      if (monthFilter && !yearFilter) {
        const { data, error } = await query;
        if (error) {
          if (isMissingTableError(error)) {
            const mm = String(monthFilter).padStart(2, '0');
            const fallback = sortApplicationsDesc(MOCK_PAYMENT_APPLICATIONS)
              .filter((row) => {
                if (statusFilter && row.status !== statusFilter) return false;
                if (row.application_date?.slice(5, 7) !== mm) return false;
                if (searchLower && !matchesApplicationSearch(row, searchLower)) return false;
                return true;
              })
              .slice(0, limit);
            return NextResponse.json({
              success: true,
              data: fallback,
              storageInfo,
              migrationPending: true,
            });
          }
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        const mm = String(monthFilter).padStart(2, '0');
        const filtered = ((data || []) as PaymentApplication[])
          .filter((row) => row.application_date?.slice(5, 7) === mm)
          .slice(0, limit);

        const refreshed = await Promise.all(
          filtered.map((row) => refreshApplicationUrls(supabase, row))
        );
        return NextResponse.json({ success: true, data: refreshed, storageInfo });
      }

      query = query.limit(limit);
      const { data, error } = await query;
      if (error) {
        if (isMissingTableError(error)) {
          const mm = monthFilter ? String(monthFilter).padStart(2, '0') : null;
          const yyyy = yearFilter ? String(yearFilter) : null;
          const fallback = sortApplicationsDesc(MOCK_PAYMENT_APPLICATIONS)
            .filter((row) => {
              if (statusFilter && row.status !== statusFilter) return false;
              if (yyyy && row.application_date?.slice(0, 4) !== yyyy) return false;
              if (mm && row.application_date?.slice(5, 7) !== mm) return false;
              if (searchLower && !matchesApplicationSearch(row, searchLower)) return false;
              return true;
            })
            .slice(0, limit);
          return NextResponse.json({
            success: true,
            data: fallback,
            storageInfo,
            migrationPending: true,
          });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      const refreshed = await Promise.all(
        ((data || []) as PaymentApplication[]).map((row) => refreshApplicationUrls(supabase, row))
      );

      return NextResponse.json({ success: true, data: refreshed, storageInfo });
    }

    // Mode demo lokal
    const mm = monthFilter ? String(monthFilter).padStart(2, '0') : null;
    const yyyy = yearFilter ? String(yearFilter) : null;

    const filtered = sortApplicationsDesc(MOCK_PAYMENT_APPLICATIONS)
      .filter((row) => {
        if (statusFilter && row.status !== statusFilter) return false;
        if (yyyy && row.application_date?.slice(0, 4) !== yyyy) return false;
        if (mm && row.application_date?.slice(5, 7) !== mm) return false;
        if (searchLower && !matchesApplicationSearch(row, searchLower)) return false;
        return true;
      })
      .slice(0, limit);

    return NextResponse.json({ success: true, data: filtered, storageInfo });
  } catch (err: unknown) {
    console.error('[payment-applications GET]', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// POST: Buat pengajuan pembayaran baru + upload lampiran (Khusus Admin)
export async function POST(req: NextRequest) {
  try {
    const configured = isSupabaseConfigured();
    let authContext: AuthenticatedContext | null = null;
    if (configured) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;
      authContext = auth.context;
    }

    const parsed = await parseIncomingRequest(req);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { payload, invoiceFiles, evidenceFiles, storageTarget } = parsed.data;
    const effectiveStorageTarget =
      storageTarget ?? getActiveStorageProviderInfo().defaultProvider;

    const companyName = normalizeOptionalString(payload.company_name);
    const payeeName = normalizeOptionalString(payload.payee_name);
    const usageDescription = normalizeOptionalString(payload.usage_description);

    if (!companyName || !payeeName || !usageDescription) {
      return NextResponse.json(
        {
          error:
            'Field company_name, payee_name, dan usage_description wajib diisi.',
        },
        { status: 400 }
      );
    }

    const isForPayment =
      payload.is_for_payment === undefined ? true : Boolean(payload.is_for_payment);
    const isWriteOffAdvance =
      payload.is_write_off_advance === undefined ? false : Boolean(payload.is_write_off_advance);

    const paymentAmount = parseAmount(payload.payment_amount, 0);
    if (paymentAmount === null) {
      return NextResponse.json(
        { error: 'Nilai payment_amount tidak valid atau melebihi batas.' },
        { status: 400 }
      );
    }

    const writeOffAmount = parseAmount(payload.write_off_amount, 0);
    if (writeOffAmount === null) {
      return NextResponse.json(
        { error: 'Nilai write_off_amount tidak valid atau melebihi batas.' },
        { status: 400 }
      );
    }

    const hasPositiveAmount =
      (isForPayment && paymentAmount > 0) || (isWriteOffAdvance && writeOffAmount > 0);
    if (!hasPositiveAmount) {
      return NextResponse.json(
        {
          error:
            'Minimal salah satu nominal positif harus diisi (For Payment atau Write-off Advance).',
        },
        { status: 400 }
      );
    }

    const paymentType = parsePaymentType(payload.payment_type, 'unset');
    if (!paymentType) {
      return NextResponse.json({ error: 'Nilai payment_type tidak valid.' }, { status: 400 });
    }

    const status = parseStatus(payload.status, 'submitted');
    if (!status) {
      return NextResponse.json({ error: 'Nilai status tidak valid.' }, { status: 400 });
    }

    const revision = parseRevision(payload.revision, 1);
    if (revision === null) {
      return NextResponse.json({ error: 'Nilai revision harus berupa bilangan bulat positif.' }, { status: 400 });
    }

    const requestedEvidencesCount = parseNonNegativeInt(payload.number_of_evidences, 0);
    if (requestedEvidencesCount === null) {
      return NextResponse.json(
        { error: 'Nilai number_of_evidences harus berupa bilangan bulat non-negatif.' },
        { status: 400 }
      );
    }

    const todayWIB = toWIBDateString(new Date());
    const appDateParsed = parseOptionalDate(payload.application_date);
    if (!appDateParsed.ok) {
      return NextResponse.json(
        { error: 'Format application_date harus YYYY-MM-DD.' },
        { status: 400 }
      );
    }
    const applicationDate = appDateParsed.value || todayWIB;

    const effectiveDateParsed = parseOptionalDate(payload.effective_date);
    const reqApprovedDateParsed = parseOptionalDate(payload.request_approved_date);
    const accVerifiedDateParsed = parseOptionalDate(payload.accounting_verified_date);
    const payApprovedDateParsed = parseOptionalDate(payload.payment_approved_date);
    const cashierDateParsed = parseOptionalDate(payload.cashier_date);
    const receivedDateParsed = parseOptionalDate(payload.received_date);

    if (
      !effectiveDateParsed.ok ||
      !reqApprovedDateParsed.ok ||
      !accVerifiedDateParsed.ok ||
      !payApprovedDateParsed.ok ||
      !cashierDateParsed.ok ||
      !receivedDateParsed.ok
    ) {
      return NextResponse.json(
        { error: 'Salah satu field tanggal tidak berformat YYYY-MM-DD yang valid.' },
        { status: 400 }
      );
    }

    const manualInvoices = sanitizeAttachmentList(payload.invoice_files, 'invoice');
    if (!manualInvoices.ok) {
      return NextResponse.json({ error: manualInvoices.error }, { status: 400 });
    }
    const manualEvidences = sanitizeAttachmentList(payload.evidence_files, 'evidence');
    if (!manualEvidences.ok) {
      return NextResponse.json({ error: manualEvidences.error }, { status: 400 });
    }

    const supabase = configured ? await createPrivilegedOrSessionClient() : null;
    if (configured && !supabase) {
      return NextResponse.json(
        { error: 'Koneksi database Supabase tidak tersedia.' },
        { status: 500 }
      );
    }

    // Generate nomor dokumen otomatis jika kosong
    let documentNo = normalizeOptionalString(payload.document_no) || '';
    if (!documentNo) {
      let existingDocNos: string[] = [];
      if (configured && supabase) {
        const { data: docRows, error: docError } = await supabase
          .from('payment_applications')
          .select('document_no');
        if (docError && isMissingTableError(docError)) {
          return NextResponse.json({ error: MISSING_TABLE_ERROR_MESSAGE }, { status: 503 });
        }
        existingDocNos = (docRows || [])
          .map((r) => (typeof r.document_no === 'string' ? r.document_no : ''))
          .filter(Boolean);
      } else {
        existingDocNos = MOCK_PAYMENT_APPLICATIONS.map((a) => a.document_no).filter(Boolean);
      }
      documentNo = generatePaymentDocumentNo(
        applicationDate,
        existingDocNos,
        DEFAULT_PROJECT_DOC_CODE
      );
    }

    // Upload lampiran invoice dan evidence secara paralel
    const [uploadedInvoices, uploadedEvidences] = await Promise.all([
      uploadAttachmentBatch({
        supabase,
        files: invoiceFiles,
        category: 'invoice',
        documentNo,
        vendorName: companyName,
        storageTarget: effectiveStorageTarget,
      }),
      uploadAttachmentBatch({
        supabase,
        files: evidenceFiles,
        category: 'evidence',
        documentNo,
        vendorName: companyName,
        storageTarget: effectiveStorageTarget,
      }),
    ]);

    const mergedInvoices = [...manualInvoices.files, ...uploadedInvoices];
    const mergedEvidences = [...manualEvidences.files, ...uploadedEvidences];

    const numberOfEvidences =
      requestedEvidencesCount > 0
        ? requestedEvidencesCount
        : mergedEvidences.length > 0
        ? mergedEvidences.length
        : 0;

    const rawVendorId = normalizeNullableString(payload.vendor_id);
    let vendorId: string | null =
      configured ? (isValidUUID(rawVendorId) ? rawVendorId : null) : rawVendorId;

    const companyCode = normalizeNullableString(payload.company_code);
    const locationName = normalizeNullableString(payload.location_name);
    const locationCode = normalizeNullableString(payload.location_code);
    const payeeIdNo = normalizeNullableString(payload.payee_id_no);
    const payeeExtNo = normalizeNullableString(payload.payee_ext_no);
    const bankName = normalizeNullableString(payload.bank_name);
    const bankAccountNo = normalizeNullableString(payload.bank_account_no);
    const bankAccountHolder = normalizeNullableString(payload.bank_account_holder);
    const costCenterCode = normalizeNullableString(payload.cost_center_code);
    const projectNo = normalizeNullableString(payload.project_no);

    if (payload.saveToVendorList === true) {
      const savedVendorId = await upsertVendorFromApplication({
        supabase,
        configured,
        existingVendorId: vendorId,
        appData: {
          company_name: companyName,
          company_code: companyCode,
          location_name: locationName,
          location_code: locationCode,
          payee_name: payeeName,
          payee_id_no: payeeIdNo,
          payee_ext_no: payeeExtNo,
          bank_name: bankName,
          bank_account_no: bankAccountNo,
          bank_account_holder: bankAccountHolder,
          cost_center_code: costCenterCode,
          project_no: projectNo,
          usage_description: usageDescription,
          payment_amount: paymentAmount,
          payment_type: paymentType,
        },
      });
      if (savedVendorId) {
        vendorId = savedVendorId;
      }
    }

    const siteId = isValidUUID(normalizeOptionalString(payload.site_id))
      ? (payload.site_id as string)
      : DEFAULT_SITE.id;

    const rawApplicantId = normalizeNullableString(payload.applicant_id);
    const applicantId = isValidUUID(rawApplicantId)
      ? rawApplicantId
      : authContext?.userId || null;

    const applicantName =
      normalizeOptionalString(payload.applicant_name) ||
      cleanApplicantDisplayName(authContext?.profile.full_name);

    const superiorName = normalizeOptionalString(payload.superior_name) || DEFAULT_SUPERIOR_NAME;
    const paymentApprovedBy =
      normalizeOptionalString(payload.payment_approved_by) || DEFAULT_PAYMENT_APPROVER_NAME;
    const paymentApprovedTitle =
      normalizeOptionalString(payload.payment_approved_title) || DEFAULT_PAYMENT_APPROVER_TITLE;

    const now = new Date().toISOString();
    const recordPayload = {
      site_id: siteId,
      vendor_id: vendorId,
      document_no: documentNo,
      effective_date: effectiveDateParsed.value,
      revision,
      company_name: companyName,
      company_code: companyCode,
      location_name: locationName,
      location_code: locationCode,
      application_date: applicationDate,
      cost_center_code: costCenterCode,
      payee_name: payeeName,
      payee_id_no: payeeIdNo,
      payee_ext_no: payeeExtNo,
      project_no: projectNo,
      applicant_id: applicantId,
      applicant_name: applicantName,
      applicant_id_no: normalizeNullableString(payload.applicant_id_no),
      applicant_ext_no: normalizeNullableString(payload.applicant_ext_no),
      number_of_evidences: numberOfEvidences,
      invoice_files: mergedInvoices,
      evidence_files: mergedEvidences,
      usage_description: usageDescription,
      bank_name: bankName,
      bank_account_no: bankAccountNo,
      bank_account_holder: bankAccountHolder,
      is_for_payment: isForPayment,
      payment_amount: paymentAmount,
      is_write_off_advance: isWriteOffAdvance,
      advance_no: normalizeNullableString(payload.advance_no),
      write_off_amount: writeOffAmount,
      payment_type: paymentType,
      cheque_giro_no: normalizeNullableString(payload.cheque_giro_no),
      payment_type_other: normalizeNullableString(payload.payment_type_other),
      status,
      request_approved_by: normalizeNullableString(payload.request_approved_by),
      request_approved_date: reqApprovedDateParsed.value,
      superior_name: superiorName,
      accounting_verified_by: normalizeNullableString(payload.accounting_verified_by),
      accounting_verified_date:
        accVerifiedDateParsed.value || (status === 'verified' ? todayWIB : null),
      payment_approved_by: paymentApprovedBy,
      payment_approved_title: paymentApprovedTitle,
      payment_approved_date:
        payApprovedDateParsed.value || (status === 'approved' ? todayWIB : null),
      cashier_name: normalizeNullableString(payload.cashier_name),
      cashier_date: cashierDateParsed.value || (status === 'paid' ? todayWIB : null),
      received_by_name: normalizeNullableString(payload.received_by_name),
      received_date: receivedDateParsed.value,
      rejection_reason: normalizeNullableString(payload.rejection_reason),
      internal_notes: normalizeNullableString(payload.internal_notes),
      created_by: authContext?.userId || null,
      created_at: now,
      updated_at: now,
    };

    const storageInfo = getActiveStorageProviderInfo();

    if (configured && supabase) {
      const { data, error } = await supabase
        .from('payment_applications')
        .insert(recordPayload)
        .select('*')
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          return NextResponse.json({ error: MISSING_TABLE_ERROR_MESSAGE }, { status: 503 });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      return NextResponse.json(
        { success: true, data: data as PaymentApplication, storageInfo },
        { status: 201 }
      );
    }

    const newApp: PaymentApplication = {
      id: `pa-${crypto.randomUUID()}`,
      site_id: recordPayload.site_id,
      vendor_id: recordPayload.vendor_id,
      document_no: recordPayload.document_no,
      effective_date: recordPayload.effective_date,
      revision: recordPayload.revision,
      company_name: recordPayload.company_name,
      company_code: recordPayload.company_code ?? undefined,
      location_name: recordPayload.location_name ?? undefined,
      location_code: recordPayload.location_code ?? undefined,
      application_date: recordPayload.application_date,
      cost_center_code: recordPayload.cost_center_code ?? undefined,
      payee_name: recordPayload.payee_name,
      payee_id_no: recordPayload.payee_id_no ?? undefined,
      payee_ext_no: recordPayload.payee_ext_no ?? undefined,
      project_no: recordPayload.project_no ?? undefined,
      applicant_id: recordPayload.applicant_id,
      applicant_name: recordPayload.applicant_name,
      applicant_id_no: recordPayload.applicant_id_no ?? undefined,
      applicant_ext_no: recordPayload.applicant_ext_no ?? undefined,
      number_of_evidences: recordPayload.number_of_evidences,
      invoice_files: recordPayload.invoice_files,
      evidence_files: recordPayload.evidence_files,
      usage_description: recordPayload.usage_description,
      bank_name: recordPayload.bank_name ?? undefined,
      bank_account_no: recordPayload.bank_account_no ?? undefined,
      bank_account_holder: recordPayload.bank_account_holder ?? undefined,
      is_for_payment: recordPayload.is_for_payment,
      payment_amount: recordPayload.payment_amount,
      is_write_off_advance: recordPayload.is_write_off_advance,
      advance_no: recordPayload.advance_no ?? undefined,
      write_off_amount: recordPayload.write_off_amount,
      payment_type: recordPayload.payment_type,
      cheque_giro_no: recordPayload.cheque_giro_no ?? undefined,
      payment_type_other: recordPayload.payment_type_other ?? undefined,
      status: recordPayload.status,
      request_approved_by: recordPayload.request_approved_by ?? undefined,
      request_approved_date: recordPayload.request_approved_date,
      superior_name: recordPayload.superior_name,
      accounting_verified_by: recordPayload.accounting_verified_by ?? undefined,
      accounting_verified_date: recordPayload.accounting_verified_date,
      payment_approved_by: recordPayload.payment_approved_by,
      payment_approved_title: recordPayload.payment_approved_title,
      payment_approved_date: recordPayload.payment_approved_date,
      cashier_name: recordPayload.cashier_name ?? undefined,
      cashier_date: recordPayload.cashier_date,
      received_by_name: recordPayload.received_by_name ?? undefined,
      received_date: recordPayload.received_date,
      rejection_reason: recordPayload.rejection_reason ?? undefined,
      internal_notes: recordPayload.internal_notes ?? undefined,
      created_by: recordPayload.created_by,
      created_at: recordPayload.created_at,
      updated_at: recordPayload.updated_at,
    };

    MOCK_PAYMENT_APPLICATIONS.unshift(newApp);
    return NextResponse.json({ success: true, data: newApp, storageInfo }, { status: 201 });
  } catch (err: unknown) {
    console.error('[payment-applications POST]', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// PATCH / PUT: Perbarui payment application, lampiran, atau transisi status (Khusus Admin)
export async function PATCH(req: NextRequest) {
  try {
    const configured = isSupabaseConfigured();
    if (configured) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;
    }

    const parsed = await parseIncomingRequest(req);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { payload, invoiceFiles, evidenceFiles, storageTarget } = parsed.data;
    const effectiveStorageTarget =
      storageTarget ?? getActiveStorageProviderInfo().defaultProvider;

    const id = normalizeOptionalString(payload.id);
    if (!id) {
      return NextResponse.json(
        { error: 'Parameter id payment application wajib disertakan.' },
        { status: 400 }
      );
    }

    const supabase = configured ? await createPrivilegedOrSessionClient() : null;
    if (configured && !supabase) {
      return NextResponse.json(
        { error: 'Koneksi database Supabase tidak tersedia.' },
        { status: 500 }
      );
    }

    let existing: PaymentApplication | null = null;
    let mockIndex = -1;

    if (configured && supabase) {
      const { data, error } = await supabase
        .from('payment_applications')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) {
          return NextResponse.json({ error: MISSING_TABLE_ERROR_MESSAGE }, { status: 503 });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      existing = data as PaymentApplication | null;
    } else {
      mockIndex = MOCK_PAYMENT_APPLICATIONS.findIndex((a) => a.id === id);
      existing = mockIndex !== -1 ? MOCK_PAYMENT_APPLICATIONS[mockIndex] : null;
    }

    if (!existing) {
      return NextResponse.json(
        { error: 'Payment application tidak ditemukan.' },
        { status: 404 }
      );
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    const requiredStringFields = [
      'document_no',
      'company_name',
      'payee_name',
      'usage_description',
      'applicant_name',
      'superior_name',
      'payment_approved_by',
      'payment_approved_title',
    ] as const;

    for (const field of requiredStringFields) {
      if (payload[field] !== undefined) {
        const val = normalizeOptionalString(payload[field]);
        if (!val) {
          return NextResponse.json(
            { error: `Field ${field} tidak boleh kosong.` },
            { status: 400 }
          );
        }
        updates[field] = val;
      }
    }

    const nullableStringFields = [
      'company_code',
      'location_name',
      'location_code',
      'cost_center_code',
      'payee_id_no',
      'payee_ext_no',
      'project_no',
      'applicant_id_no',
      'applicant_ext_no',
      'bank_name',
      'bank_account_no',
      'bank_account_holder',
      'advance_no',
      'cheque_giro_no',
      'payment_type_other',
      'request_approved_by',
      'accounting_verified_by',
      'cashier_name',
      'received_by_name',
      'rejection_reason',
      'internal_notes',
    ] as const;

    for (const field of nullableStringFields) {
      if (payload[field] !== undefined) {
        updates[field] = normalizeNullableString(payload[field]);
      }
    }

    if (payload.vendor_id !== undefined) {
      const rawVendorId = normalizeNullableString(payload.vendor_id);
      updates.vendor_id = configured
        ? isValidUUID(rawVendorId)
          ? rawVendorId
          : null
        : rawVendorId;
    }

    if (payload.site_id !== undefined) {
      const rawSiteId = normalizeOptionalString(payload.site_id);
      if (isValidUUID(rawSiteId)) {
        updates.site_id = rawSiteId;
      }
    }

    if (payload.applicant_id !== undefined) {
      const rawAppId = normalizeNullableString(payload.applicant_id);
      updates.applicant_id = configured
        ? isValidUUID(rawAppId)
          ? rawAppId
          : null
        : rawAppId;
    }

    if (payload.revision !== undefined) {
      const rev = parseRevision(payload.revision, existing.revision || 1);
      if (rev === null) {
        return NextResponse.json(
          { error: 'Nilai revision harus berupa bilangan bulat positif.' },
          { status: 400 }
        );
      }
      updates.revision = rev;
    }

    if (payload.is_for_payment !== undefined) {
      updates.is_for_payment = Boolean(payload.is_for_payment);
    }
    if (payload.is_write_off_advance !== undefined) {
      updates.is_write_off_advance = Boolean(payload.is_write_off_advance);
    }

    if (payload.payment_amount !== undefined) {
      const amt = parseAmount(payload.payment_amount, 0);
      if (amt === null) {
        return NextResponse.json(
          { error: 'Nilai payment_amount tidak valid atau melebihi batas.' },
          { status: 400 }
        );
      }
      updates.payment_amount = amt;
    }

    if (payload.write_off_amount !== undefined) {
      const amt = parseAmount(payload.write_off_amount, 0);
      if (amt === null) {
        return NextResponse.json(
          { error: 'Nilai write_off_amount tidak valid atau melebihi batas.' },
          { status: 400 }
        );
      }
      updates.write_off_amount = amt;
    }

    if (payload.payment_type !== undefined) {
      const pt = parsePaymentType(payload.payment_type, existing.payment_type || 'unset');
      if (!pt) {
        return NextResponse.json({ error: 'Nilai payment_type tidak valid.' }, { status: 400 });
      }
      updates.payment_type = pt;
    }

    if (payload.status !== undefined) {
      const nextStatus = parseStatus(payload.status, existing.status);
      if (!nextStatus) {
        return NextResponse.json({ error: 'Nilai status tidak valid.' }, { status: 400 });
      }
      updates.status = nextStatus;
    }

    const dateFields = [
      'effective_date',
      'application_date',
      'request_approved_date',
      'accounting_verified_date',
      'payment_approved_date',
      'cashier_date',
      'received_date',
    ] as const;

    for (const field of dateFields) {
      if (payload[field] !== undefined) {
        const parsedDate = parseOptionalDate(payload[field]);
        if (!parsedDate.ok) {
          return NextResponse.json(
            { error: `Format tanggal ${field} harus YYYY-MM-DD.` },
            { status: 400 }
          );
        }
        if (field === 'application_date' && !parsedDate.value) {
          return NextResponse.json(
            { error: 'Field application_date tidak boleh kosong.' },
            { status: 400 }
          );
        }
        updates[field] = parsedDate.value;
      }
    }

    // Validasi nominal positif jika field nominal diubah
    const amountFieldTouched =
      'is_for_payment' in updates ||
      'payment_amount' in updates ||
      'is_write_off_advance' in updates ||
      'write_off_amount' in updates;
    const effectiveStatus = (updates.status as PaymentApplicationStatus | undefined) ?? existing.status;
    if (amountFieldTouched && effectiveStatus !== 'draft' && effectiveStatus !== 'rejected') {
      const effForPayment =
        'is_for_payment' in updates ? Boolean(updates.is_for_payment) : existing.is_for_payment;
      const effPayAmount =
        'payment_amount' in updates ? Number(updates.payment_amount) : Number(existing.payment_amount);
      const effWriteOff =
        'is_write_off_advance' in updates
          ? Boolean(updates.is_write_off_advance)
          : existing.is_write_off_advance;
      const effWriteOffAmount =
        'write_off_amount' in updates
          ? Number(updates.write_off_amount)
          : Number(existing.write_off_amount);

      if (!((effForPayment && effPayAmount > 0) || (effWriteOff && effWriteOffAmount > 0))) {
        return NextResponse.json(
          {
            error:
              'Minimal salah satu nominal positif harus diisi (For Payment atau Write-off Advance).',
          },
          { status: 400 }
        );
      }
    }

    // Auto-stamp tanggal WIB pada transisi status jika masih kosong
    const todayWIB = toWIBDateString(new Date());
    if (effectiveStatus !== existing.status) {
      if (effectiveStatus === 'verified') {
        const currentVal =
          'accounting_verified_date' in updates
            ? updates.accounting_verified_date
            : existing.accounting_verified_date;
        if (!currentVal) updates.accounting_verified_date = todayWIB;
      } else if (effectiveStatus === 'approved') {
        const currentVal =
          'payment_approved_date' in updates
            ? updates.payment_approved_date
            : existing.payment_approved_date;
        if (!currentVal) updates.payment_approved_date = todayWIB;
      } else if (effectiveStatus === 'paid') {
        const currentVal =
          'cashier_date' in updates ? updates.cashier_date : existing.cashier_date;
        if (!currentVal) updates.cashier_date = todayWIB;
      }
    }

    // Lampiran: pertahankan list yang dikirim client (atau list existing), lalu gabungkan file baru
    let baseInvoices = Array.isArray(existing.invoice_files) ? existing.invoice_files : [];
    if (payload.invoice_files !== undefined) {
      const sanitized = sanitizeAttachmentList(payload.invoice_files, 'invoice');
      if (!sanitized.ok) {
        return NextResponse.json({ error: sanitized.error }, { status: 400 });
      }
      baseInvoices = sanitized.files;
    }

    let baseEvidences = Array.isArray(existing.evidence_files) ? existing.evidence_files : [];
    if (payload.evidence_files !== undefined) {
      const sanitized = sanitizeAttachmentList(payload.evidence_files, 'evidence');
      if (!sanitized.ok) {
        return NextResponse.json({ error: sanitized.error }, { status: 400 });
      }
      baseEvidences = sanitized.files;
    }

    const docNoForUpload = (updates.document_no as string | undefined) || existing.document_no;
    const vendorNameForUpload = (updates.company_name as string | undefined) || existing.company_name;
    const [uploadedInvoices, uploadedEvidences] = await Promise.all([
      uploadAttachmentBatch({
        supabase,
        files: invoiceFiles,
        category: 'invoice',
        documentNo: docNoForUpload,
        vendorName: vendorNameForUpload,
        storageTarget: effectiveStorageTarget,
      }),
      uploadAttachmentBatch({
        supabase,
        files: evidenceFiles,
        category: 'evidence',
        documentNo: docNoForUpload,
        vendorName: vendorNameForUpload,
        storageTarget: effectiveStorageTarget,
      }),
    ]);

    const finalInvoices = [...baseInvoices, ...uploadedInvoices];
    const finalEvidences = [...baseEvidences, ...uploadedEvidences];

    if (payload.invoice_files !== undefined || uploadedInvoices.length > 0) {
      updates.invoice_files = finalInvoices;
    }
    if (payload.evidence_files !== undefined || uploadedEvidences.length > 0) {
      updates.evidence_files = finalEvidences;
    }

    if (payload.number_of_evidences !== undefined) {
      const count = parseNonNegativeInt(payload.number_of_evidences, 0);
      if (count === null) {
        return NextResponse.json(
          { error: 'Nilai number_of_evidences harus berupa bilangan bulat non-negatif.' },
          { status: 400 }
        );
      }
      updates.number_of_evidences = count > 0 ? count : finalEvidences.length;
    } else if (
      uploadedEvidences.length > 0 &&
      (existing.number_of_evidences || 0) < finalEvidences.length
    ) {
      updates.number_of_evidences = finalEvidences.length;
    }

    if (payload.saveToVendorList === true) {
      const savedVendorId = await upsertVendorFromApplication({
        supabase,
        configured,
        existingVendorId:
          ('vendor_id' in updates ? (updates.vendor_id as string | null) : existing.vendor_id) ??
          null,
        appData: {
          company_name: (updates.company_name as string | undefined) ?? existing.company_name,
          company_code:
            'company_code' in updates
              ? (updates.company_code as string | null)
              : existing.company_code ?? null,
          location_name:
            'location_name' in updates
              ? (updates.location_name as string | null)
              : existing.location_name ?? null,
          location_code:
            'location_code' in updates
              ? (updates.location_code as string | null)
              : existing.location_code ?? null,
          payee_name: (updates.payee_name as string | undefined) ?? existing.payee_name,
          payee_id_no:
            'payee_id_no' in updates
              ? (updates.payee_id_no as string | null)
              : existing.payee_id_no ?? null,
          payee_ext_no:
            'payee_ext_no' in updates
              ? (updates.payee_ext_no as string | null)
              : existing.payee_ext_no ?? null,
          bank_name:
            'bank_name' in updates ? (updates.bank_name as string | null) : existing.bank_name ?? null,
          bank_account_no:
            'bank_account_no' in updates
              ? (updates.bank_account_no as string | null)
              : existing.bank_account_no ?? null,
          bank_account_holder:
            'bank_account_holder' in updates
              ? (updates.bank_account_holder as string | null)
              : existing.bank_account_holder ?? null,
          cost_center_code:
            'cost_center_code' in updates
              ? (updates.cost_center_code as string | null)
              : existing.cost_center_code ?? null,
          project_no:
            'project_no' in updates
              ? (updates.project_no as string | null)
              : existing.project_no ?? null,
          usage_description:
            (updates.usage_description as string | undefined) ?? existing.usage_description,
          payment_amount:
            'payment_amount' in updates
              ? Number(updates.payment_amount)
              : Number(existing.payment_amount),
          payment_type:
            (updates.payment_type as PaymentType | undefined) ?? existing.payment_type,
        },
      });
      if (savedVendorId) {
        updates.vendor_id = savedVendorId;
      }
    }

    const storageInfo = getActiveStorageProviderInfo();

    if (configured && supabase) {
      const { data, error } = await supabase
        .from('payment_applications')
        .update(updates)
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          return NextResponse.json({ error: MISSING_TABLE_ERROR_MESSAGE }, { status: 503 });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      const refreshed = await refreshApplicationUrls(supabase, data as PaymentApplication);
      return NextResponse.json({ success: true, data: refreshed, storageInfo });
    }

    const merged: PaymentApplication = { ...existing };
    for (const [key, value] of Object.entries(updates)) {
      if (value === null) {
        if (
          key === 'vendor_id' ||
          key === 'effective_date' ||
          key === 'applicant_id' ||
          key === 'request_approved_date' ||
          key === 'accounting_verified_date' ||
          key === 'payment_approved_date' ||
          key === 'cashier_date' ||
          key === 'received_date' ||
          key === 'created_by'
        ) {
          (merged as unknown as Record<string, unknown>)[key] = null;
        } else {
          (merged as unknown as Record<string, unknown>)[key] = undefined;
        }
      } else {
        (merged as unknown as Record<string, unknown>)[key] = value;
      }
    }

    MOCK_PAYMENT_APPLICATIONS[mockIndex] = merged;
    return NextResponse.json({ success: true, data: merged, storageInfo });
  } catch (err: unknown) {
    console.error('[payment-applications PATCH]', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export const PUT = PATCH;

// DELETE: Hapus payment application dan bersihkan file Supabase Storage (Khusus Admin)
export async function DELETE(req: NextRequest) {
  try {
    const configured = isSupabaseConfigured();
    if (configured) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;
    }

    const { searchParams } = new URL(req.url);
    let id = normalizeOptionalString(searchParams.get('id'));

    if (!id) {
      try {
        const body = (await req.json()) as Record<string, unknown>;
        id = normalizeOptionalString(body?.id);
      } catch {
        // Body mungkin kosong jika dikirim via query param
      }
    }

    if (!id) {
      return NextResponse.json({ error: 'Parameter id wajib disertakan.' }, { status: 400 });
    }

    if (configured) {
      const supabase = await createPrivilegedOrSessionClient();
      if (!supabase) {
        return NextResponse.json(
          { error: 'Koneksi database Supabase tidak tersedia.' },
          { status: 500 }
        );
      }

      const { data: existing, error: fetchError } = await supabase
        .from('payment_applications')
        .select('id, invoice_files, evidence_files')
        .eq('id', id)
        .maybeSingle();

      if (fetchError) {
        if (isMissingTableError(fetchError)) {
          return NextResponse.json({ error: MISSING_TABLE_ERROR_MESSAGE }, { status: 503 });
        }
        return NextResponse.json({ error: fetchError.message }, { status: 400 });
      }
      if (!existing) {
        return NextResponse.json(
          { error: 'Payment application tidak ditemukan.' },
          { status: 404 }
        );
      }

      const { error: deleteError } = await supabase
        .from('payment_applications')
        .delete()
        .eq('id', id);

      if (deleteError) {
        return NextResponse.json({ error: deleteError.message }, { status: 400 });
      }

      // Best-effort hapus objek dari bucket Supabase Storage
      const allFiles = [
        ...(Array.isArray(existing.invoice_files)
          ? (existing.invoice_files as PaymentAttachmentFile[])
          : []),
        ...(Array.isArray(existing.evidence_files)
          ? (existing.evidence_files as PaymentAttachmentFile[])
          : []),
      ];
      const storagePaths = allFiles
        .filter((f) => f?.provider === 'supabase' && typeof f.storage_path === 'string' && f.storage_path.trim().length > 0)
        .map((f) => f.storage_path!.trim());

      if (storagePaths.length > 0) {
        try {
          const { error: removeError } = await supabase.storage
            .from(PAYMENT_DOCUMENT_BUCKET)
            .remove(storagePaths);
          if (removeError) {
            console.warn('[payment-applications DELETE] Gagal menghapus file storage:', removeError);
          }
        } catch (storageErr) {
          console.warn('[payment-applications DELETE] Exception hapus file storage:', storageErr);
        }
      }

      return NextResponse.json({ success: true, id });
    }

    const idx = MOCK_PAYMENT_APPLICATIONS.findIndex((a) => a.id === id);
    if (idx === -1) {
      return NextResponse.json(
        { error: 'Payment application tidak ditemukan.' },
        { status: 404 }
      );
    }

    MOCK_PAYMENT_APPLICATIONS.splice(idx, 1);
    return NextResponse.json({ success: true, id });
  } catch (err: unknown) {
    console.error('[payment-applications DELETE]', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
