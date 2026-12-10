/**
 * Shared client-side form and file validation helpers aligned with
 * the backend OpenAPI (api-design.json) and portal business rules.
 */

export const MIN_HISTORICAL_LETTER_DATE_ISO = '2020-01-01';

const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DIR_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,29}$/;
const PERM_CODE_REGEX = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;
const PHONE_ALLOWED_REGEX = /^[+\d\s()-]+$/;

const hasExtension = (name: string, extensions: string[]): boolean => {
  const lower = name.trim().toLowerCase();
  return extensions.some((ext) => lower.endsWith(ext));
};

export function maxFutureDateIso(yearsAhead = 1): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + yearsAhead);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function validateImageUpload(
  file: File | null,
  options?: { required?: boolean; maxMb?: number; label?: string }
): string | null {
  const { required = false, maxMb = 5, label = 'image' } = options ?? {};
  if (!file) {
    return required ? `Please choose a ${label} file (PNG, JPEG, or WebP).` : null;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty (0 bytes). Please choose a valid ${label} file.`;
  }
  const validMime = file.type ? IMAGE_MIME_TYPES.includes(file.type.toLowerCase()) : false;
  const validExt = hasExtension(file.name, IMAGE_EXTENSIONS);
  if (!validExt && !validMime) {
    return `"${file.name}" is not a supported image. Use PNG, JPEG, or WebP.`;
  }
  if (file.type && !validMime) {
    return `"${file.name}" has unsupported file type (${file.type}). Use PNG, JPEG, or WebP.`;
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `"${file.name}" exceeds the ${maxMb} MB maximum file size.`;
  }
  return null;
}

export function validateDocumentFile(
  file: File | null,
  options: {
    required?: boolean;
    allowedMimeTypes?: string[];
    allowedExtensions?: string[];
    maxMb?: number;
    label?: string;
  }
): string | null {
  const {
    required = false,
    allowedMimeTypes = [],
    allowedExtensions = [],
    maxMb = 10,
    label = 'file',
  } = options;

  if (!file) {
    return required ? `Please choose a ${label}.` : null;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty (0 bytes).`;
  }

  const extOk = allowedExtensions.length === 0 || hasExtension(file.name, allowedExtensions);
  const mimeOk =
    !file.type ||
    allowedMimeTypes.length === 0 ||
    allowedMimeTypes.includes(file.type.toLowerCase());

  if (!extOk || !mimeOk) {
    return `"${file.name}" is not an allowed file format.`;
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `"${file.name}" exceeds the ${maxMb} MB limit.`;
  }
  return null;
}

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 255 && EMAIL_REGEX.test(trimmed);
}

export function validateOptionalPhone(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '+251 91') return null;
  if (trimmed.length > 30) {
    return 'Phone number must be 30 characters or fewer.';
  }
  if (!PHONE_ALLOWED_REGEX.test(trimmed)) {
    return 'Phone number may contain only digits, spaces, "+", "-", and parentheses.';
  }
  const digitCount = trimmed.replace(/\D/g, '').length;
  if (digitCount < 7 || digitCount > 15) {
    return 'Phone number must include between 7 and 15 digits.';
  }
  return null;
}

export function validatePassword(value: string, label = 'Password'): string | null {
  if (!value || !value.trim()) {
    return `${label} is required and cannot be blank.`;
  }
  if (value !== value.trim()) {
    return `${label} cannot start or end with spaces.`;
  }
  if (value.length < 8) {
    return `${label} must be at least 8 characters.`;
  }
  if (value.length > 128) {
    return `${label} must be 128 characters or fewer.`;
  }
  return null;
}

export function validateTextRange(
  value: string,
  options: { label: string; required?: boolean; min?: number; max?: number }
): string | null {
  const { label, required = false, min = 2, max = 255 } = options;
  const trimmed = value.trim();
  if (!trimmed) {
    return required ? `${label} is required.` : null;
  }
  if (trimmed.length < min) {
    return `${label} must be at least ${min} characters.`;
  }
  if (trimmed.length > max) {
    return `${label} must be ${max} characters or fewer.`;
  }
  return null;
}

export function validateDirectoryCode(code: string): string | null {
  const trimmed = code.trim().toUpperCase();
  if (!trimmed) return 'Official Code is required.';
  if (!DIR_CODE_REGEX.test(trimmed)) {
    return 'Code must be 2–30 characters using A–Z, 0–9, "-" or "_" (e.g. FIN-01).';
  }
  return null;
}

export function validatePermissionCode(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) return 'Permission Code is required.';
  if (trimmed.length > 100 || !PERM_CODE_REGEX.test(trimmed)) {
    return 'Use lowercase dot notation such as "letter.create" or "user.manage_status".';
  }
  return null;
}

export function validateLetterDate(
  iso: string,
  options: { minIso: string; maxIso: string; isPartial?: boolean; allowPastWarning?: string }
): string | null {
  if (options.isPartial) {
    return 'Complete Day, Month, and Year — or click Clear to use today’s date.';
  }
  if (!iso) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return 'Enter a valid calendar date.';

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return 'Selected calendar date is invalid.';
  }

  if (iso < MIN_HISTORICAL_LETTER_DATE_ISO) {
    return 'Letter date cannot be before 2020. Please choose a valid current date.';
  }
  if (iso < options.minIso) {
    return (
      options.allowPastWarning ||
      'Letter date cannot be in the past. Leave blank for today or choose today/a future date.'
    );
  }
  if (iso > options.maxIso) {
    return 'Letter date cannot be more than 1 year in the future.';
  }
  return null;
}
