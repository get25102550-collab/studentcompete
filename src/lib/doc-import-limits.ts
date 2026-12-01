/** Limits for admin import from a file or pasted text (shared by the browser and the server). */
export const DOC_IMPORT_LIMITS = {
  maxFileBytes: 10 * 1024 * 1024,
  maxTextChars: 30_000,
  types: ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const,
  /** AI reads of files or pasted text per admin per hour, on top of the overall AI limit. */
  perHour: 10,
};
