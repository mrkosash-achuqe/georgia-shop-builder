import { ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES, MAX_PHOTO_BYTES, PHOTO_TYPES } from "../../supabase/functions/support-chat/photos";
export { ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES, MAX_PHOTO_BYTES, PHOTO_TYPES };

const BY_EXT: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf", txt: "text/plain", csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** Resolves the attachment type from the file extension, since phones and Windows often report CSV/DOCX inconsistently. */
export function attachmentType(file: Pick<File, "name" | "type">): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const t = BY_EXT[ext];
  return t && ATTACHMENT_TYPES.includes(t) ? t : null;
}

export function attachmentError(file: Pick<File, "name" | "type" | "size">): "type" | "size" | null {
  if (!attachmentType(file)) return "type";
  if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) return "size";
  return null;
}

export function photoError(file: Pick<File, "type" | "size">): "type" | "size" | null {
  if (!PHOTO_TYPES.includes(file.type)) return "type";
  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) return "size";
  return null;
}

export function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
