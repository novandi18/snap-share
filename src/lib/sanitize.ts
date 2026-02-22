/**
 * SnapShare — Input Sanitization & Validation (A03:2021 — Injection / XSS)
 *
 * All peer-provided metadata is validated with a strict whitelist approach
 * before being used in the UI or file system operations.
 *
 * Defence-in-depth:
 *   1. Filename sanitization — strip path traversal, control chars, null bytes.
 *   2. MIME type whitelist validation.
 *   3. Size / chunk-count bounds checking (DoS prevention — A04:2021).
 *   4. Peer ID format validation.
 */

// ──────────────────────────────────────────────
// Constants / Limits
// ──────────────────────────────────────────────

/** Maximum file size: 2 GB (browser-safe) */
export const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024;

/** Maximum filename length after sanitization */
export const MAX_FILENAME_LENGTH = 255;

/** Maximum chunks for a single file (2 GB / 64 KB) */
export const MAX_CHUNK_COUNT = 32_768;

/** Maximum metadata string length to prevent memory abuse */
export const MAX_META_STRING_LENGTH = 512;

/** Snap ID regex: SNAP- followed by exactly 6 alphanumeric chars (no ambiguous) */
const SNAP_ID_REGEX = /^SNAP-[A-HJ-NP-Z2-9]{6}$/;

// ──────────────────────────────────────────────
// Filename Sanitization
// ──────────────────────────────────────────────

/**
 * Dangerous characters and patterns for filenames.
 * Covers path traversal, null bytes, control chars, and OS-reserved names.
 */
const DANGEROUS_PATTERNS = [
  /\.\./g,                 // path traversal
  /\0/g,                   // null bytes
  // eslint-disable-next-line no-control-regex
  /[\x00-\x1f\x7f]/g,     // control characters
  /[<>:"|?*\\]/g,          // Windows reserved chars
  /^(CON|PRN|AUX|NUL|COM\d|LPT\d)(\.|$)/i, // Windows reserved names
];

/**
 * Sanitize a peer-provided filename.
 *
 * - Strips directory components (path traversal protection)
 * - Removes null bytes and control characters
 * - Removes OS-reserved characters
 * - Truncates to MAX_FILENAME_LENGTH
 * - Falls back to "download" if nothing remains
 */
export function sanitizeFilename(raw: unknown): string {
  if (typeof raw !== "string" || raw.length === 0) return "download";

  let name = raw;

  // Take only the basename — strip any directory path
  const lastSlash = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
  if (lastSlash >= 0) {
    name = name.slice(lastSlash + 1);
  }

  // Apply dangerous-pattern removal
  for (const pattern of DANGEROUS_PATTERNS) {
    name = name.replace(pattern, "");
  }

  // Trim whitespace and dots from edges
  name = name.replace(/^[\s.]+|[\s.]+$/g, "");

  // Truncate
  if (name.length > MAX_FILENAME_LENGTH) {
    const ext = getExtension(name);
    const base = name.slice(0, MAX_FILENAME_LENGTH - ext.length);
    name = base + ext;
  }

  return name.length > 0 ? name : "download";
}

function getExtension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot > 0 ? filename.slice(dot) : "";
}

// ──────────────────────────────────────────────
// MIME Type Validation
// ──────────────────────────────────────────────

/**
 * Validates a MIME type string.
 * Accepts standard type/subtype format, rejects anything suspicious.
 */
const MIME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9!#$&\-.^_+]*\/[a-zA-Z0-9][a-zA-Z0-9!#$&\-.^_+]*$/;

export function sanitizeMimeType(raw: unknown): string {
  if (typeof raw !== "string") return "application/octet-stream";
  const trimmed = raw.trim().slice(0, MAX_META_STRING_LENGTH);
  return MIME_REGEX.test(trimmed) ? trimmed : "application/octet-stream";
}

// ──────────────────────────────────────────────
// Numeric Validation
// ──────────────────────────────────────────────

/**
 * Validate file size from peer metadata.
 */
export function validateFileSize(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw <= 0 || raw > MAX_FILE_SIZE) return null;
  return Math.floor(raw);
}

/**
 * Validate chunk count from peer metadata.
 */
export function validateChunkCount(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isInteger(raw)) return null;
  if (raw <= 0 || raw > MAX_CHUNK_COUNT) return null;
  return raw;
}

/**
 * Validate chunk index.
 */
export function validateChunkIndex(
  index: unknown,
  totalChunks: number
): number | null {
  if (typeof index !== "number" || !Number.isInteger(index)) return null;
  if (index < 0 || index >= totalChunks) return null;
  return index;
}

// ──────────────────────────────────────────────
// Peer ID Validation
// ──────────────────────────────────────────────

/**
 * Validate that a string matches the expected Snap ID format.
 * Prevents injection via crafted peer IDs.
 */
export function isValidSnapId(id: unknown): boolean {
  return typeof id === "string" && SNAP_ID_REGEX.test(id);
}

// ──────────────────────────────────────────────
// Full Metadata Validation
// ──────────────────────────────────────────────

export interface SanitizedFileMetadata {
  name: string;
  size: number;
  type: string;
  totalChunks: number;
}

/**
 * Validate and sanitize an entire FileMetadata object received from a peer.
 * Returns null if the metadata is fundamentally invalid (reject the transfer).
 */
export function validateFileMetadata(
  raw: unknown
): SanitizedFileMetadata | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const size = validateFileSize(obj.size);
  if (size === null) return null;

  const totalChunks = validateChunkCount(obj.totalChunks);
  if (totalChunks === null) return null;

  const name = sanitizeFilename(obj.name);
  const type = sanitizeMimeType(obj.type);

  return { name, size, type, totalChunks };
}

// ──────────────────────────────────────────────
// Safe Text Display Helper
// ──────────────────────────────────────────────

/**
 * Escape HTML entities for safe display in contexts where textContent
 * cannot be used (e.g., title attributes). React already escapes by
 * default via JSX, but this is a belt-and-suspenders utility.
 */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}
