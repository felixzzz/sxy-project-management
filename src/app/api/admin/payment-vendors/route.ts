import { NextRequest, NextResponse } from 'next/server';
import { MOCK_PAYMENT_VENDORS } from '@/lib/mock-data';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
  createPrivilegedOrSessionClient,
  requireAdminUser,
} from '@/lib/supabase/server';
import type { PaymentType, PaymentVendor } from '@/types/payment';

const ALLOWED_PAYMENT_TYPES = new Set<PaymentType>([
  'unset',
  'cash',
  'cheque_giro',
  'letter_transfer',
  'telegraphic_transfer',
  'others',
]);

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
  if (!ALLOWED_PAYMENT_TYPES.has(str)) return null;
  return str;
}

function parseNonNegativeAmount(value: unknown, fallback = 0): number | null {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 9999999999999.99) return null;
  return Math.round(num * 100) / 100;
}

function matchesVendorSearch(vendor: PaymentVendor, queryLower: string): boolean {
  const haystacks = [
    vendor.company_name,
    vendor.company_code,
    vendor.location_name,
    vendor.payee_name,
    vendor.bank_name,
    vendor.bank_account_no,
    vendor.bank_account_holder,
    vendor.notes,
  ];
  return haystacks.some((val) => typeof val === 'string' && val.toLowerCase().includes(queryLower));
}

function isMissingTableError(error?: { code?: string; message?: string } | null): boolean {
  return Boolean(error && error.code === 'PGRST205');
}

const MISSING_TABLE_ERROR_MESSAGE =
  'Tabel database Payment Application belum dibuat di Supabase. Silakan jalankan MODUL 3 di supabase/schema.sql pada Supabase SQL Editor.';

function sortVendorsByCompanyName(vendors: PaymentVendor[]): PaymentVendor[] {
  return [...vendors].sort((a, b) =>
    (a.company_name || '').localeCompare(b.company_name || '', 'id', { sensitivity: 'base' })
  );
}

// GET: Ambil daftar master vendor (Khusus Admin)
export async function GET(req: NextRequest) {
  try {
    const configured = isSupabaseConfigured();
    if (configured) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;
    }

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim().toLowerCase();
    const activeOnly = searchParams.get('activeOnly') === 'true';

    if (configured) {
      const supabase = await createPrivilegedOrSessionClient();
      if (!supabase) {
        return NextResponse.json(
          { error: 'Koneksi database Supabase tidak tersedia.' },
          { status: 500 }
        );
      }

      let query = supabase
        .from('payment_vendors')
        .select('*')
        .order('company_name', { ascending: true });

      if (activeOnly) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;
      if (error) {
        if (isMissingTableError(error)) {
          const fallback = sortVendorsByCompanyName(MOCK_PAYMENT_VENDORS).filter((v) => {
            if (activeOnly && v.is_active === false) return false;
            if (search && !matchesVendorSearch(v, search)) return false;
            return true;
          });
          return NextResponse.json({ success: true, data: fallback, migrationPending: true });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      const rows = ((data || []) as PaymentVendor[]).filter((v) =>
        search ? matchesVendorSearch(v, search) : true
      );

      return NextResponse.json({ success: true, data: rows });
    }

    const filtered = sortVendorsByCompanyName(MOCK_PAYMENT_VENDORS).filter((v) => {
      if (activeOnly && v.is_active === false) return false;
      if (search && !matchesVendorSearch(v, search)) return false;
      return true;
    });

    return NextResponse.json({ success: true, data: filtered });
  } catch (err: unknown) {
    console.error('[payment-vendors GET]', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// POST: Tambah master vendor baru (Khusus Admin)
export async function POST(req: NextRequest) {
  try {
    const configured = isSupabaseConfigured();
    if (configured) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Format JSON tidak valid.' }, { status: 400 });
    }

    const companyName = normalizeOptionalString(body.company_name);
    const payeeName = normalizeOptionalString(body.payee_name);

    if (!companyName || !payeeName) {
      return NextResponse.json(
        { error: 'Nama perusahaan (company_name) dan nama penerima (payee_name) wajib diisi.' },
        { status: 400 }
      );
    }

    const defaultPaymentType = parsePaymentType(body.default_payment_type, 'unset');
    if (!defaultPaymentType) {
      return NextResponse.json(
        { error: 'Nilai default_payment_type tidak valid.' },
        { status: 400 }
      );
    }

    const defaultAmount = parseNonNegativeAmount(body.default_amount, 0);
    if (defaultAmount === null) {
      return NextResponse.json(
        { error: 'Nilai default_amount harus berupa angka non-negatif yang valid.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const insertPayload = {
      company_name: companyName,
      company_code: normalizeNullableString(body.company_code),
      location_name: normalizeNullableString(body.location_name),
      location_code: normalizeNullableString(body.location_code),
      payee_name: payeeName,
      payee_id_no: normalizeNullableString(body.payee_id_no),
      payee_ext_no: normalizeNullableString(body.payee_ext_no),
      bank_name: normalizeNullableString(body.bank_name),
      bank_account_no: normalizeNullableString(body.bank_account_no),
      bank_account_holder: normalizeNullableString(body.bank_account_holder),
      default_cost_center_code: normalizeNullableString(body.default_cost_center_code),
      default_project_no: normalizeNullableString(body.default_project_no),
      default_usage: normalizeNullableString(body.default_usage),
      default_amount: defaultAmount,
      default_payment_type: defaultPaymentType,
      notes: normalizeNullableString(body.notes),
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
      created_at: now,
      updated_at: now,
    };

    if (configured) {
      const supabase = await createPrivilegedOrSessionClient();
      if (!supabase) {
        return NextResponse.json(
          { error: 'Koneksi database Supabase tidak tersedia.' },
          { status: 500 }
        );
      }

      const { data, error } = await supabase
        .from('payment_vendors')
        .insert(insertPayload)
        .select('*')
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          return NextResponse.json({ error: MISSING_TABLE_ERROR_MESSAGE }, { status: 503 });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      return NextResponse.json({ success: true, data }, { status: 201 });
    }

    const newVendor: PaymentVendor = {
      id: crypto.randomUUID(),
      company_name: insertPayload.company_name,
      company_code: insertPayload.company_code ?? undefined,
      location_name: insertPayload.location_name ?? undefined,
      location_code: insertPayload.location_code ?? undefined,
      payee_name: insertPayload.payee_name,
      payee_id_no: insertPayload.payee_id_no ?? undefined,
      payee_ext_no: insertPayload.payee_ext_no ?? undefined,
      bank_name: insertPayload.bank_name ?? undefined,
      bank_account_no: insertPayload.bank_account_no ?? undefined,
      bank_account_holder: insertPayload.bank_account_holder ?? undefined,
      default_cost_center_code: insertPayload.default_cost_center_code ?? undefined,
      default_project_no: insertPayload.default_project_no ?? undefined,
      default_usage: insertPayload.default_usage ?? undefined,
      default_amount: insertPayload.default_amount,
      default_payment_type: insertPayload.default_payment_type,
      notes: insertPayload.notes ?? undefined,
      is_active: insertPayload.is_active,
      created_at: now,
      updated_at: now,
    };

    MOCK_PAYMENT_VENDORS.unshift(newVendor);
    return NextResponse.json({ success: true, data: newVendor }, { status: 201 });
  } catch (err: unknown) {
    console.error('[payment-vendors POST]', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// PATCH / PUT: Perbarui data master vendor (Khusus Admin)
export async function PATCH(req: NextRequest) {
  try {
    const configured = isSupabaseConfigured();
    if (configured) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Format JSON tidak valid.' }, { status: 400 });
    }

    const id = normalizeOptionalString(body.id);
    if (!id) {
      return NextResponse.json({ error: 'Parameter id vendor wajib disertakan.' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.company_name !== undefined) {
      const val = normalizeOptionalString(body.company_name);
      if (!val) {
        return NextResponse.json(
          { error: 'Nama perusahaan (company_name) tidak boleh kosong.' },
          { status: 400 }
        );
      }
      updates.company_name = val;
    }

    if (body.payee_name !== undefined) {
      const val = normalizeOptionalString(body.payee_name);
      if (!val) {
        return NextResponse.json(
          { error: 'Nama penerima (payee_name) tidak boleh kosong.' },
          { status: 400 }
        );
      }
      updates.payee_name = val;
    }

    const nullableStringFields = [
      'company_code',
      'location_name',
      'location_code',
      'payee_id_no',
      'payee_ext_no',
      'bank_name',
      'bank_account_no',
      'bank_account_holder',
      'default_cost_center_code',
      'default_project_no',
      'default_usage',
      'notes',
    ] as const;

    for (const field of nullableStringFields) {
      if (body[field] !== undefined) {
        updates[field] = normalizeNullableString(body[field]);
      }
    }

    if (body.default_amount !== undefined) {
      const amt = parseNonNegativeAmount(body.default_amount, 0);
      if (amt === null) {
        return NextResponse.json(
          { error: 'Nilai default_amount harus berupa angka non-negatif yang valid.' },
          { status: 400 }
        );
      }
      updates.default_amount = amt;
    }

    if (body.default_payment_type !== undefined) {
      const pt = parsePaymentType(body.default_payment_type, 'unset');
      if (!pt) {
        return NextResponse.json(
          { error: 'Nilai default_payment_type tidak valid.' },
          { status: 400 }
        );
      }
      updates.default_payment_type = pt;
    }

    if (body.is_active !== undefined) {
      updates.is_active = Boolean(body.is_active);
    }

    if (configured) {
      const supabase = await createPrivilegedOrSessionClient();
      if (!supabase) {
        return NextResponse.json(
          { error: 'Koneksi database Supabase tidak tersedia.' },
          { status: 500 }
        );
      }

      const { data, error } = await supabase
        .from('payment_vendors')
        .update(updates)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) {
        if (isMissingTableError(error)) {
          return NextResponse.json({ error: MISSING_TABLE_ERROR_MESSAGE }, { status: 503 });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      if (!data) {
        return NextResponse.json({ error: 'Vendor tidak ditemukan.' }, { status: 404 });
      }

      return NextResponse.json({ success: true, data });
    }

    const idx = MOCK_PAYMENT_VENDORS.findIndex((v) => v.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: 'Vendor tidak ditemukan.' }, { status: 404 });
    }

    const current = MOCK_PAYMENT_VENDORS[idx];
    const updated: PaymentVendor = {
      ...current,
      company_name: (updates.company_name as string | undefined) ?? current.company_name,
      payee_name: (updates.payee_name as string | undefined) ?? current.payee_name,
      company_code:
        'company_code' in updates
          ? (updates.company_code as string | null) ?? undefined
          : current.company_code,
      location_name:
        'location_name' in updates
          ? (updates.location_name as string | null) ?? undefined
          : current.location_name,
      location_code:
        'location_code' in updates
          ? (updates.location_code as string | null) ?? undefined
          : current.location_code,
      payee_id_no:
        'payee_id_no' in updates
          ? (updates.payee_id_no as string | null) ?? undefined
          : current.payee_id_no,
      payee_ext_no:
        'payee_ext_no' in updates
          ? (updates.payee_ext_no as string | null) ?? undefined
          : current.payee_ext_no,
      bank_name:
        'bank_name' in updates
          ? (updates.bank_name as string | null) ?? undefined
          : current.bank_name,
      bank_account_no:
        'bank_account_no' in updates
          ? (updates.bank_account_no as string | null) ?? undefined
          : current.bank_account_no,
      bank_account_holder:
        'bank_account_holder' in updates
          ? (updates.bank_account_holder as string | null) ?? undefined
          : current.bank_account_holder,
      default_cost_center_code:
        'default_cost_center_code' in updates
          ? (updates.default_cost_center_code as string | null) ?? undefined
          : current.default_cost_center_code,
      default_project_no:
        'default_project_no' in updates
          ? (updates.default_project_no as string | null) ?? undefined
          : current.default_project_no,
      default_usage:
        'default_usage' in updates
          ? (updates.default_usage as string | null) ?? undefined
          : current.default_usage,
      default_amount:
        'default_amount' in updates
          ? (updates.default_amount as number)
          : current.default_amount,
      default_payment_type:
        'default_payment_type' in updates
          ? (updates.default_payment_type as PaymentType)
          : current.default_payment_type,
      notes: 'notes' in updates ? (updates.notes as string | null) ?? undefined : current.notes,
      is_active:
        'is_active' in updates ? Boolean(updates.is_active) : current.is_active,
      updated_at: updates.updated_at as string,
    };

    MOCK_PAYMENT_VENDORS[idx] = updated;
    return NextResponse.json({ success: true, data: updated });
  } catch (err: unknown) {
    console.error('[payment-vendors PATCH]', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export const PUT = PATCH;

// DELETE: Hapus master vendor (Khusus Admin)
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

      const { data, error } = await supabase
        .from('payment_vendors')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) {
        if (isMissingTableError(error)) {
          return NextResponse.json({ error: MISSING_TABLE_ERROR_MESSAGE }, { status: 503 });
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      if (!data) {
        return NextResponse.json({ error: 'Vendor tidak ditemukan.' }, { status: 404 });
      }

      return NextResponse.json({ success: true, id: data.id });
    }

    const idx = MOCK_PAYMENT_VENDORS.findIndex((v) => v.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: 'Vendor tidak ditemukan.' }, { status: 404 });
    }

    MOCK_PAYMENT_VENDORS.splice(idx, 1);
    return NextResponse.json({ success: true, id });
  } catch (err: unknown) {
    console.error('[payment-vendors DELETE]', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
