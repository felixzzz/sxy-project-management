export type PaymentType =
  | 'unset'
  | 'cash'
  | 'cheque_giro'
  | 'letter_transfer'
  | 'telegraphic_transfer'
  | 'others';

export type PaymentApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'verified'
  | 'approved'
  | 'paid'
  | 'rejected';

export type PaymentStorageProvider = 'supabase' | 'gdrive' | 'gdrive_link' | 'mock';

export interface PaymentAttachmentFile {
  id: string;
  category: 'invoice' | 'evidence';
  name: string;
  url: string;
  storage_path?: string;
  drive_file_id?: string;
  provider: PaymentStorageProvider;
  mime_type?: string;
  size_bytes?: number;
  uploaded_at: string;
}

export interface PaymentVendor {
  id: string;
  company_name: string;
  company_code?: string;
  location_name?: string;
  location_code?: string;
  payee_name: string;
  payee_id_no?: string;
  payee_ext_no?: string;
  bank_name?: string;
  bank_account_no?: string;
  bank_account_holder?: string;
  default_cost_center_code?: string;
  default_project_no?: string;
  default_usage?: string;
  default_amount?: number;
  default_payment_type?: PaymentType;
  notes?: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface PaymentApplication {
  id: string;
  site_id: string;
  vendor_id?: string | null;
  document_no: string;
  effective_date?: string | null;
  revision: number;
  company_name: string;
  company_code?: string;
  location_name?: string;
  location_code?: string;
  application_date: string; // YYYY-MM-DD
  cost_center_code?: string;
  payee_name: string;
  payee_id_no?: string;
  payee_ext_no?: string;
  project_no?: string;
  applicant_id?: string | null;
  applicant_name: string;
  applicant_id_no?: string;
  applicant_ext_no?: string;
  number_of_evidences: number;
  invoice_files: PaymentAttachmentFile[];
  evidence_files: PaymentAttachmentFile[];
  usage_description: string;
  bank_name?: string;
  bank_account_no?: string;
  bank_account_holder?: string;
  is_for_payment: boolean;
  payment_amount: number;
  is_write_off_advance: boolean;
  advance_no?: string;
  write_off_amount: number;
  payment_type: PaymentType;
  cheque_giro_no?: string;
  payment_type_other?: string;
  status: PaymentApplicationStatus;
  request_approved_by?: string;
  request_approved_date?: string | null;
  superior_name: string;
  accounting_verified_by?: string;
  accounting_verified_date?: string | null;
  payment_approved_by: string;
  payment_approved_title: string;
  payment_approved_date?: string | null;
  cashier_name?: string;
  cashier_date?: string | null;
  received_by_name?: string;
  received_date?: string | null;
  rejection_reason?: string;
  internal_notes?: string;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
}

export const DEFAULT_SUPERIOR_NAME = 'Mariana & Efendy';
export const DEFAULT_PAYMENT_APPROVER_NAME = 'Agustinus Tan';
export const DEFAULT_PAYMENT_APPROVER_TITLE = 'Project Director';
export const DEFAULT_PROJECT_DOC_CODE = 'SXY';
export const PAYMENT_DOCUMENT_BUCKET = 'payment-documents';
