export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const DOC_TYPES = ["application/pdf", "text/plain", "text/csv", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
export const ATTACHMENT_TYPES = [...PHOTO_TYPES, ...DOC_TYPES];
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = MAX_PHOTO_BYTES;
export const MAX_ATTACHMENTS = 5;

/** Decodes a validated base64 data URL; returns null when type, size or file signature is wrong. */
export function decodeAttachment(url: unknown, mediaType: unknown): string | null {
  if (typeof url !== "string" || typeof mediaType !== "string" || !ATTACHMENT_TYPES.includes(mediaType)) return null;
  const prefix = `data:${mediaType};base64,`;
  if (!url.startsWith(prefix)) return null;
  const encoded = url.slice(prefix.length);
  if (!encoded.length || encoded.length > Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  try {
    const bytes = atob(encoded);
    if (bytes.length > MAX_ATTACHMENT_BYTES) return null;
    const ok = mediaType === "image/jpeg" ? bytes.startsWith("\xff\xd8\xff")
      : mediaType === "image/png" ? bytes.startsWith("\x89PNG\r\n\x1a\n")
      : mediaType === "image/webp" ? bytes.startsWith("RIFF") && bytes.slice(8, 12) === "WEBP"
      : mediaType === "application/pdf" ? bytes.startsWith("%PDF")
      : mediaType.startsWith("text/") ? !bytes.includes("\0")
      : bytes.startsWith("PK\x03\x04");
    return ok ? bytes : null;
  } catch { return null; }
}

export function isChatPhoto(url: unknown, mediaType: unknown): url is string {
  return PHOTO_TYPES.includes(String(mediaType)) && decodeAttachment(url, mediaType) !== null;
}

export function isChatAttachment(url: unknown, mediaType: unknown): url is string {
  return decodeAttachment(url, mediaType) !== null;
}

/** Text of a TXT/CSV attachment, decoded as UTF-8. */
export function attachmentText(url: string): string {
  const bin = atob(url.slice(url.indexOf(",") + 1));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
