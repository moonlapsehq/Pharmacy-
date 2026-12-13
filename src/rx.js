// Prescription file validation and sanitization rules (max 10 MB, JPG/JPEG/PNG/PDF only).

export const MAX_RX_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EXTS = ['jpg', 'jpeg', 'png', 'pdf'];
export const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'application/pdf'];
export const RX_STATUSES = ['Pending Review', 'Verified', 'Rejected', 'Requires Clarification'];

export function sanitizeFilename(name) {
  const base = String(name || 'prescription')
    .split(/[/\\]/)
    .pop()
    .replace(/[^\w.\- ]+/g, '_')
    .trim();
  return base || 'prescription.pdf';
}

export function fileExtension(name) {
  const clean = sanitizeFilename(name);
  const idx = clean.lastIndexOf('.');
  return idx > 0 ? clean.slice(idx + 1).toLowerCase() : '';
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateRxFile(file) {
  if (!file || typeof file.name !== 'string') {
    return { ok: false, error: 'Missing file metadata.' };
  }
  const cleanName = sanitizeFilename(file.name);
  const ext = fileExtension(cleanName);
  const mime = String(file.type || '').toLowerCase();
  const size = Number(file.size) || 0;

  if (!ALLOWED_EXTS.includes(ext)) {
    return {
      ok: false,
      error: `"${cleanName}" is not an accepted file format. Allowed: JPG, JPEG, PNG, PDF.`,
    };
  }
  if (!ALLOWED_MIMES.includes(mime)) {
    return {
      ok: false,
      error: `"${cleanName}" failed MIME verification (${mime || 'unknown'}). Allowed: image/jpeg, image/png, application/pdf.`,
    };
  }
  if ((ext === 'pdf' && mime !== 'application/pdf') || (ext !== 'pdf' && mime === 'application/pdf')) {
    return {
      ok: false,
      error: `"${cleanName}" extension and file content type do not match.`,
    };
  }
  if (size <= 0) {
    return { ok: false, error: `"${cleanName}" appears to be empty.` };
  }
  if (size > MAX_RX_BYTES) {
    return {
      ok: false,
      error: `"${cleanName}" (${formatBytes(size)}) exceeds the 10 MB per-file limit.`,
    };
  }
  return { ok: true, cleanName, ext, mime, size };
}
