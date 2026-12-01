import { describe, expect, it } from "vitest";
import { attachmentError, attachmentType } from "./chatPhoto";
import { isChatAttachment, isChatPhoto } from "../../supabase/functions/support-chat/photos";

const MB = 1024 * 1024;
describe("chat attachments", () => {
  it.each(["a.jpg", "a.JPEG", "a.png", "a.webp", "a.pdf", "a.txt", "a.docx", "a.csv"])("accepts %s", name => {
    expect(attachmentError({ name, type: "", size: 100 })).toBeNull();
  });
  it("rejects other formats", () => {
    expect(attachmentError({ name: "a.gif", type: "image/gif", size: 100 })).toBe("type");
    expect(attachmentError({ name: "a.exe", type: "", size: 100 })).toBe("type");
    expect(attachmentError({ name: "a.doc", type: "application/msword", size: 100 })).toBe("type");
  });
  it("enforces the 10 MB limit", () => {
    expect(attachmentError({ name: "a.pdf", type: "", size: 10 * MB })).toBeNull();
    expect(attachmentError({ name: "a.pdf", type: "", size: 10 * MB + 1 })).toBe("size");
  });
  it("maps CSV by extension even when the browser reports Excel", () => {
    expect(attachmentType({ name: "list.csv", type: "application/vnd.ms-excel" })).toBe("text/csv");
  });
  it("accepts real file bytes, not a file name or remote URL", () => {
    expect(isChatPhoto("data:image/png;base64," + btoa("\x89PNG\r\n\x1a\n"), "image/png")).toBe(true);
    expect(isChatPhoto("https://example.com/photo.png", "image/png")).toBe(false);
    expect(isChatAttachment("data:application/pdf;base64," + btoa("%PDF-1.4"), "application/pdf")).toBe(true);
    expect(isChatAttachment("data:application/pdf;base64," + btoa("hello"), "application/pdf")).toBe(false);
  });
});
