export type SourceType = 'generated' | 'uploaded' | 'scanned';
export type LetterType = 'internal_inbox' | 'internal_outbox' | 'outside_inbox' | 'outside_outbox';
export type CaptureMethod = 'upload' | 'scanner' | 'camera';
export type RecipientGroup = 'department' | 'director' | 'admin' | 'other';

export interface DirectoryOption {
  directory_id: number;
  directory_name: string;
}

/** The logged-in user, shown as "From" on the form. */
export interface Sender {
  user_id: number;
  full_name: string;
  email: string;
  /** The user's role, printed under the name on the letter. */
  role_name: string | null;
}

export interface ComposeContext {
  sender: Sender | null;
  directories: DirectoryOption[];
  /** The department a new letter is sent from. Chosen by the server. */
  default_directory_id: number | null;
}

export interface SignatureOption {
  signature_id: number;
  signature_type: string;
  signature_reference: string | null;
  signature_image_url: string | null;
  is_active: boolean;
}

export interface StampOption {
  stamp_id: number;
  stamp_name: string;
  stamp_image_url: string;
  directory_id: number | null;
  is_active: boolean;
}

export interface TemplateOption {
  template_id: number;
  template_name: string;
  description: string | null;
  /** URL of the HTML template file (or a key under /uploads for local storage). */
  template_storage_key: string | null;
  directory_id: number | null;
  is_active: boolean;
}

export interface Recipient {
  user_id: number;
  full_name: string;
  email: string;
  role_name: string;
  directory_id: number;
  directory_name: string;
  group: RecipientGroup;
}

export interface ApiLetterFile {
  file_id: number;
  original_filename?: string;
  file_name?: string;
  mime_type: string | null;
  file_size_bytes: number | null;
  file_role: 'original' | 'scan' | 'generated_pdf' | 'response';
  capture_method: string;
  page_number: number | null;
  url?: string;
  file_url?: string;
}

export interface ApiLetterAttachment {
  attachment_id: number;
  original_filename?: string;
  file_name?: string;
  mime_type: string | null;
  file_size_bytes: number | null;
  url?: string;
  file_url?: string;
}

export type LetterCondition = 'initial' | 'response';
export type ApiLetterStatus = 'send' | 'received' | 'responded' | 'closed' | 'archived';
export type ResponseStatus = 'send' | 'seen' | 'closed' | 'archived';

/** A person on a letter, with the department they act for. */
export interface LetterParty {
  user_id: number;
  full_name: string;
  title?: string | null;
  directory_id: number | null;
  directory_name: string | null;
}

export interface ApiLetter {
  letter_id: number;
  tracking_number: string;
  subject: string;
  description: string | null;
  /** አድራሻ: city / sub-city of the receiving office. */
  address: string | null;
  letter_content: string | null;
  source_type: SourceType;
  letter_type: LetterType;
  letter_condition: LetterCondition;
  template_id: number | null;
  created_by: number;
  received_by: number;
  owning_directory_id: number;
  owning_directory_name?: string | null;
  received_directory_id: number;
  stamp_id: number | null;
  signature_id: number | null;
  status: ApiLetterStatus;
  letter_date: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  sender: LetterParty | null;
  recipient: LetterParty | null;
  template?: { template_name?: string; template_storage_key?: string } | null;
  signature?: { signature_image_url?: string; signature_reference?: string } | null;
  stamp?: { stamp_image_url?: string; stamp_name?: string } | null;
  files: ApiLetterFile[];
  attachments: ApiLetterAttachment[];
}

export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface LetterListParams {
  page?: number;
  limit?: number;
  sort?: string;
  q?: string;
  status?: ApiLetterStatus;
  letter_condition?: LetterCondition;
  source_type?: SourceType;
  letter_type?: LetterType;
  owning_directory_id?: number;
  received_directory_id?: number;
  received_by?: number;
  created_by?: number;
  date_from?: string;
  date_to?: string;
  archived?: boolean;
  assigned_to_me?: boolean;
}

export interface LetterListResult {
  letters: ApiLetter[];
  meta: ListMeta;
}

export interface LetterEvent {
  type: string;
  at: string;
  actor_user_id: number | null;
  detail: string | null;
}

export interface LetterTimelineData {
  letter: ApiLetter;
  events: LetterEvent[];
}

export interface LetterResponseItem {
  response_id: number;
  letter_id: number;
  response_letter_id: number;
  responded_by: number;
  responding_directory_id: number;
  response_status: ResponseStatus;
  responded_at: string;
  created_at: string;
}

export interface LetterFormValues {
  source_type: SourceType;
  subject: string;
  description: string;
  address: string;
  letter_content: string;
  letter_date: string; // YYYY-MM-DD
  recipient: Recipient | null;
  signature_id: number | '';
  stamp_id: number | '';
  template_id: number | '';
  capture_method: 'scanner' | 'camera';
}

export type FieldErrors = Partial<Record<string, string>>;
