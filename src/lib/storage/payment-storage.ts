import type { SupabaseClient } from '@supabase/supabase-js';
import { PAYMENT_DOCUMENT_BUCKET, type PaymentAttachmentFile } from '@/types/payment';

const SIGNED_URL_EXPIRES_SECONDS = 3600;
const MAX_MOCK_DATA_URI_BYTES = 4 * 1024 * 1024;
const inFlightDriveFolders = new Map<string, Promise<string>>();

function sanitizeDriveFolderLabel(value: string): string {
  return value
    .replace(/[/\\]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function buildPaymentDriveFolderName(documentNo: string, vendorName?: string): string {
  const cleanDoc = sanitizeDriveFolderLabel(documentNo || '') || 'PA-Unassigned';
  const cleanVendor = sanitizeDriveFolderLabel(vendorName || '');
  return cleanVendor ? `${cleanDoc} - ${cleanVendor}` : cleanDoc;
}

function sanitizePathSegment(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

function sanitizeFileName(originalName: string): string {
  const base = originalName.trim().split(/[/\\]/).pop() || 'lampiran';
  const lastDot = base.lastIndexOf('.');
  if (lastDot <= 0) {
    return sanitizePathSegment(base, 'lampiran').slice(0, 80);
  }
  const stem = sanitizePathSegment(base.slice(0, lastDot), 'lampiran').slice(0, 64);
  const ext = base
    .slice(lastDot + 1)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);
  return ext ? `${stem}.${ext}` : stem;
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim()
  );
}

export function getActiveStorageProviderInfo(): {
  defaultProvider: 'supabase' | 'gdrive';
  gdriveReady: boolean;
  supabaseReady: boolean;
} {
  const gdriveReady = isGoogleDriveConfigured();
  const rawDefault = process.env.PAYMENT_STORAGE_PROVIDER?.trim().toLowerCase();
  const defaultProvider: 'supabase' | 'gdrive' =
    rawDefault === 'gdrive' && gdriveReady ? 'gdrive' : 'supabase';
  const supabaseReady = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim())
  );
  return { defaultProvider, gdriveReady, supabaseReady };
}

async function exchangeGoogleDriveAccessToken(): Promise<string> {
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Kredensial Google Drive belum lengkap.');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    throw new Error(`Gagal menukar refresh token Google Drive (${tokenRes.status}): ${errText}`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error('Respons OAuth Google Drive tidak menyertakan access_token.');
  }
  return tokenJson.access_token;
}

async function findOrCreateGoogleDriveSubfolder(params: {
  accessToken: string;
  folderName: string;
  parentFolderId?: string;
}): Promise<string> {
  const { accessToken, folderName, parentFolderId } = params;
  const cacheKey = `${parentFolderId || 'root'}::${folderName}`;
  const existingPromise = inFlightDriveFolders.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<string> => {
    const queryParts = [
      `name = '${escapeDriveQueryValue(folderName)}'`,
      `mimeType = 'application/vnd.google-apps.folder'`,
      `trashed = false`,
    ];
    if (parentFolderId) {
      queryParts.push(`'${escapeDriveQueryValue(parentFolderId)}' in parents`);
    }

    const searchParams = new URLSearchParams({
      q: queryParts.join(' and '),
      fields: 'files(id,name)',
      pageSize: '5',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });

    const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?${searchParams.toString()}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (listRes.ok) {
      const listData = (await listRes.json()) as { files?: Array<{ id?: string }> };
      const existingId = listData.files?.[0]?.id;
      if (existingId) {
        return existingId;
      }
    }

    const metadata: Record<string, unknown> = {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    };
    if (parentFolderId) {
      metadata.parents = [parentFolderId];
    }

    const createRes = await fetch(
      'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(metadata),
      }
    );

    if (!createRes.ok) {
      const errText = await createRes.text().catch(() => '');
      throw new Error(`Gagal membuat subfolder Google Drive '${folderName}' (${createRes.status}): ${errText}`);
    }

    const created = (await createRes.json()) as { id?: string };
    if (!created.id) {
      throw new Error(`Google Drive tidak mengembalikan id subfolder '${folderName}'.`);
    }
    return created.id;
  })();

  inFlightDriveFolders.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightDriveFolders.delete(cacheKey);
  }
}

async function uploadToGoogleDrive(params: {
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
  subfolderName?: string;
}): Promise<{ id: string; url: string }> {
  const accessToken = await exchangeGoogleDriveAccessToken();
  const rootFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim();
  const targetFolderId = params.subfolderName
    ? await findOrCreateGoogleDriveSubfolder({
        accessToken,
        folderName: params.subfolderName,
        parentFolderId: rootFolderId || undefined,
      })
    : rootFolderId;

  const metadata: Record<string, unknown> = {
    name: params.fileName,
    mimeType: params.mimeType,
  };
  if (targetFolderId) {
    metadata.parents = [targetFolderId];
  }

  const boundary = `-------sxy-pa-${crypto.randomUUID().replace(/-/g, '')}`;
  const preamble = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${params.mimeType}\r\n\r\n`,
    'utf-8'
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8');
  const multipartBody = Buffer.concat([preamble, params.fileBuffer, epilogue]);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink,webContentLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': String(multipartBody.length),
      },
      body: multipartBody,
    }
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(`Upload ke Google Drive gagal (${uploadRes.status}): ${errText}`);
  }

  const data = (await uploadRes.json()) as {
    id?: string;
    webViewLink?: string;
    webContentLink?: string;
  };
  if (!data.id) {
    throw new Error('Google Drive tidak mengembalikan file id.');
  }

  return {
    id: data.id,
    url: data.webViewLink || data.webContentLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

export async function uploadPaymentFile(params: {
  supabase: SupabaseClient | null;
  fileBuffer: Buffer;
  originalName: string;
  mimeType: string;
  category: 'invoice' | 'evidence';
  documentNo: string;
  vendorName?: string;
  preferredProvider?: 'supabase' | 'gdrive';
}): Promise<PaymentAttachmentFile> {
  const {
    supabase,
    fileBuffer,
    originalName,
    mimeType,
    category,
    documentNo,
    vendorName,
    preferredProvider,
  } = params;
  const safeDocFolder = sanitizePathSegment(documentNo, 'unassigned');
  const safeFileName = sanitizeFileName(originalName);
  const safeMimeType = mimeType?.trim() || 'application/octet-stream';
  const uploadedAt = new Date().toISOString();
  const id = crypto.randomUUID();

  const target: 'supabase' | 'gdrive' =
    preferredProvider ||
    (process.env.PAYMENT_STORAGE_PROVIDER?.trim().toLowerCase() === 'gdrive'
      ? 'gdrive'
      : 'supabase');

  // 1. Google Drive (opsional jika diminta & terkonfigurasi)
  if (target === 'gdrive' && isGoogleDriveConfigured()) {
    try {
      const subfolderName = buildPaymentDriveFolderName(documentNo, vendorName);
      const driveName = `${category}_${Date.now()}_${safeFileName}`;
      const result = await uploadToGoogleDrive({
        fileBuffer,
        fileName: driveName,
        mimeType: safeMimeType,
        subfolderName,
      });
      return {
        id,
        category,
        name: originalName,
        url: result.url,
        drive_file_id: result.id,
        provider: 'gdrive',
        mime_type: safeMimeType,
        size_bytes: fileBuffer.length,
        uploaded_at: uploadedAt,
      };
    } catch (err) {
      console.warn('[payment-storage] Google Drive upload gagal, fallback ke Supabase Storage:', err);
    }
  }

  // 2. Supabase Storage (default utama)
  const storagePath = `${category}s/${safeDocFolder}/${Date.now()}-${safeFileName}`;
  if (supabase) {
    try {
      const { error: uploadError } = await supabase.storage
        .from(PAYMENT_DOCUMENT_BUCKET)
        .upload(storagePath, fileBuffer, {
          contentType: safeMimeType,
          upsert: false,
        });

      if (uploadError) {
        throw uploadError;
      }

      const { data: signedData, error: signError } = await supabase.storage
        .from(PAYMENT_DOCUMENT_BUCKET)
        .createSignedUrl(storagePath, SIGNED_URL_EXPIRES_SECONDS);

      if (signError || !signedData?.signedUrl) {
        throw signError || new Error('Gagal membuat signed URL.');
      }

      return {
        id,
        category,
        name: originalName,
        url: signedData.signedUrl,
        storage_path: storagePath,
        provider: 'supabase',
        mime_type: safeMimeType,
        size_bytes: fileBuffer.length,
        uploaded_at: uploadedAt,
      };
    } catch (err) {
      console.warn('[payment-storage] Supabase Storage upload gagal:', err);
      if (fileBuffer.length > MAX_MOCK_DATA_URI_BYTES) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(
          `Upload lampiran ke bucket '${PAYMENT_DOCUMENT_BUCKET}' gagal dan ukuran file melebihi batas fallback 4 MB: ${message}`
        );
      }
    }
  }

  // 3. Fallback mock data URI untuk demo lokal bila Supabase/bucket belum siap
  if (fileBuffer.length <= MAX_MOCK_DATA_URI_BYTES) {
    return {
      id,
      category,
      name: originalName,
      url: `data:${safeMimeType};base64,${fileBuffer.toString('base64')}`,
      provider: 'mock',
      mime_type: safeMimeType,
      size_bytes: fileBuffer.length,
      uploaded_at: uploadedAt,
    };
  }

  throw new Error(
    `Storage '${PAYMENT_DOCUMENT_BUCKET}' tidak tersedia dan ukuran file (${Math.round(
      fileBuffer.length / (1024 * 1024)
    )} MB) melebihi batas fallback lokal 4 MB.`
  );
}

export async function refreshAttachmentSignedUrls(
  supabase: SupabaseClient | null,
  files: PaymentAttachmentFile[]
): Promise<PaymentAttachmentFile[]> {
  if (!supabase || !Array.isArray(files) || files.length === 0) {
    return Array.isArray(files) ? files : [];
  }

  const supabaseItems: { index: number; path: string }[] = [];
  files.forEach((file, index) => {
    if (file.provider === 'supabase' && file.storage_path) {
      supabaseItems.push({ index, path: file.storage_path });
    }
  });

  if (supabaseItems.length === 0) {
    return files;
  }

  try {
    const paths = supabaseItems.map((item) => item.path);
    const { data, error } = await supabase.storage
      .from(PAYMENT_DOCUMENT_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_EXPIRES_SECONDS);

    if (error || !Array.isArray(data)) {
      console.warn('[payment-storage] Gagal memperbarui signed URL lampiran:', error);
      return files;
    }

    const updated = [...files];
    supabaseItems.forEach((item, i) => {
      const signedUrl = data[i]?.signedUrl;
      if (signedUrl) {
        updated[item.index] = {
          ...updated[item.index],
          url: signedUrl,
        };
      }
    });
    return updated;
  } catch (err) {
    console.warn('[payment-storage] Exception saat refresh signed URL:', err);
    return files;
  }
}
