import { useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, X, Trash2, Paperclip, Loader2, FileText, Download } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n/LanguageContext";
import { useSiteSettings } from "@/context/SiteSettingsContext";
import { Button } from "@/components/ui/button";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { attachmentError, attachmentType, formatSize } from "@/lib/chatPhoto";
import { Progress } from "@/components/ui/progress";

export default function SupportChat() {
  const { lang, t } = useLanguage();
  const { settings, loading } = useSiteSettings();
  const ai = settings.aiChat;
  const c = t.chat;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const readerRef = useRef<FileReader | null>(null);
  const [photo, setPhoto] = useState<{ url: string; filename: string; mediaType: string; size: number } | null>(null);
  const [zoom, setZoom] = useState<{ url: string; alt: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [photoProgress, setPhotoProgress] = useState<number | null>(null);
  const [photoFailure, setPhotoFailure] = useState("");
  const removePhoto = () => { readerRef.current?.abort(); readerRef.current = null; setPhoto(null); setPhotoProgress(null); setPhotoFailure(""); };
  useEffect(() => () => readerRef.current?.abort(), []);
  const choosePhoto = (file?: File) => {
    if (!file) return;
    removePhoto();
    const invalid = attachmentError(file);
    if (invalid) { setPhotoFailure(lang === "ka" ? (invalid === "type" ? "ეს ფორმატი არ არის მხარდაჭერილი. აირჩიეთ JPG, PNG, WEBP, PDF, TXT, DOCX ან CSV ფაილი." : "ფაილი ძალიან დიდია — მაქსიმალური ზომაა 10 MB.") : (invalid === "type" ? "Unsupported format. Choose a JPG, PNG, WEBP, PDF, TXT, DOCX or CSV file." : "File is too large — the limit is 10 MB.")); return; }
    const mediaType = attachmentType(file)!;
    const reader = new FileReader();
    readerRef.current = reader;
    setPhotoProgress(0);
    reader.onprogress = e => { if (e.lengthComputable) setPhotoProgress(Math.round(e.loaded / e.total * 100)); };
    reader.onerror = () => { setPhotoProgress(null); setPhotoFailure(lang === "ka" ? "ფაილის წაკითხვა ვერ მოხერხდა. სცადეთ თავიდან." : "Could not read the photo. Please try again."); };
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const url = `data:${mediaType};base64,` + reader.result.slice(reader.result.indexOf(",") + 1);
      if (!mediaType.startsWith("image/")) { setPhoto({ url, filename: file.name, mediaType, size: file.size }); setPhotoProgress(null); return; }
      const image = new Image();
      image.onload = () => {
        if (readerRef.current !== reader) return;
        // Shrink large photos so the assistant answers quickly instead of timing out.
        const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
        let finalUrl = url, finalType = mediaType, finalSize = file.size;
        try {
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const ctx = canvas.getContext("2d");
          if (ctx && (scale < 1 || file.size > 600 * 1024)) {
            ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
            const out = canvas.toDataURL("image/jpeg", 0.82);
            if (out.startsWith("data:image/jpeg;base64,")) { finalUrl = out; finalType = "image/jpeg"; finalSize = Math.round((out.length - 23) * 0.75); }
          }
        } catch { /* keep original */ }
        setPhoto({ url: finalUrl, filename: file.name, mediaType: finalType, size: finalSize }); setPhotoProgress(null);
      };
      image.onerror = () => { if (readerRef.current !== reader) return; setPhotoProgress(null); setPhotoFailure(lang === "ka" ? "ფოტო დაზიანებულია ან ვერ იხსნება." : "Photo is damaged or cannot be opened."); };
      image.src = url;
    };
    reader.readAsDataURL(file);
  };
  const transport = useMemo(() => new DefaultChatTransport({
    api: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/support-chat`,
    body: { lang },
    headers: async () => {
      const { data } = await supabase.auth.getSession();
      const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      return { apikey: key, Authorization: `Bearer ${data.session?.access_token || key}` };
    },
  }), [lang]);
  const { messages, sendMessage, status, error, setMessages, stop, clearError } = useChat({ transport });
  const busy = status === "submitted" || status === "streaming";
  const greeting = (lang === "en" ? ai?.greetingEn : ai?.greetingKa)?.trim() || c.greeting;
  const title = (lang === "en" ? ai?.titleEn : ai?.titleKa)?.trim() || c.title;
  useEffect(() => { if (open && !busy) inputRef.current?.focus(); }, [open, busy]);
  useEffect(() => { if (ai?.enabled === false) { stop(); setOpen(false); } }, [ai?.enabled, stop]);
  const send = (text: string) => {
    if ((!text.trim() && !photo) || busy || photoProgress !== null) return;
    clearError();
    setPhotoFailure("");
    setInput("");
    void sendMessage({ text: text.trim(), ...(photo ? { files: [{ type: "file" as const, url: photo.url, filename: photo.filename, mediaType: photo.mediaType }] } : {}) });
    setPhoto(null);
    inputRef.current?.focus();
  };
  if (loading || ai?.enabled === false) return null;
  return <>
    {!open && <Button onClick={() => setOpen(true)} aria-label={c.open} className="fixed bottom-5 right-5 z-50 rounded-full h-auto px-4 py-3 shadow-lg"><MessageCircle className="h-5 w-5" /><span className="hidden sm:inline">{ai?.assistantName?.trim() || c.open}</span></Button>}
    {open && <div role="dialog" aria-label={title} onDragOver={e => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }} onDrop={e => { e.preventDefault(); setDragging(false); if (!busy) choosePhoto(e.dataTransfer.files?.[0]); }} className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[380px] h-[min(600px,75dvh)] flex flex-col bg-card border border-border rounded-lg shadow-2xl overflow-hidden">
      {dragging && <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/90 border-2 border-dashed border-primary rounded-lg pointer-events-none text-sm font-medium text-primary">{lang === "ka" ? "ჩააგდეთ ფაილი აქ" : "Drop the file here"}</div>}
      <div className="flex items-center gap-2 px-3 py-3 bg-primary text-primary-foreground">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary-foreground/30 font-bold" aria-hidden="true">{(ai?.assistantName || settings.storeNameKa || "ა").slice(0,1)}</span>
        <div className="flex-1 min-w-0"><div className="text-sm font-semibold break-words">{title}</div><div className="text-xs break-words">{ai?.assistantName || c.subtitle}</div></div>
        <Button variant="ghost" size="icon-sm" disabled={busy} title={c.clear} aria-label={c.clear} onClick={() => { setMessages([]); clearError(); removePhoto(); }} className="shrink-0 hover:bg-primary-foreground/10 hover:text-primary-foreground"><Trash2 /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={() => setOpen(false)} className="shrink-0 hover:bg-primary-foreground/10 hover:text-primary-foreground"><X /></Button>
      </div>
      <Conversation className="min-h-0"><ConversationContent className="gap-4 p-4">
        <Message from="assistant"><MessageContent><MessageResponse>{greeting}</MessageResponse></MessageContent></Message>
        {messages.map(m => <Message key={m.id} from={m.role}><MessageContent className={m.role === "user" ? "group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground" : ""}>{m.parts.map((part,i) => part.type === "file" && part.mediaType.startsWith("image/") ? <button key={i} type="button" onClick={() => setZoom({ url: part.url, alt: part.filename || "" })} aria-label={lang === "ka" ? "ფოტოს გადიდება" : "Enlarge photo"} className="block cursor-zoom-in"><img src={part.url} alt={part.filename || (lang === "ka" ? "გაგზავნილი ფოტო" : "Sent photo")} className="max-w-full w-56 max-h-56 object-contain rounded-md" /></button> : part.type === "file" ? <FileCard key={i} url={part.url} name={part.filename || "file"} label={lang === "ka" ? "გახსნა" : "Open"} /> : part.type === "text" ? <MessageResponse key={i}>{part.text}</MessageResponse> : part.type === "reasoning" && status === "streaming" && m.id === messages.at(-1)?.id ? <span key={i} className="text-xs text-muted-foreground">{lang === "ka" ? "ვფიქრობ…" : "Thinking…"}</span> : null)}</MessageContent></Message>)}
        {status === "submitted" && <Shimmer>{lang === "ka" ? "ვფიქრობ…" : "Thinking…"}</Shimmer>}
        {error && <p role="alert" className="text-sm text-destructive break-words">{error.message || c.error}</p>}
        {messages.length === 0 && <div className="flex flex-col gap-2">{(ai?.suggestions || []).map((q,i) => { const text = lang === "en" ? q.en : q.ka; return text.trim() ? <Button key={i} variant="outline" className="h-auto whitespace-normal text-left justify-start py-2" onClick={() => send(text)}>{text}</Button> : null; })}</div>}
      </ConversationContent><ConversationScrollButton /></Conversation>
      <div className="p-3 border-t border-border shrink-0">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,text/plain,text/csv,.csv,.txt,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" aria-label={lang === "ka" ? "ფაილის არჩევა" : "Choose file"} className="hidden" onChange={e => { choosePhoto(e.target.files?.[0]); e.target.value = ""; }} />
        {photo && <div className="flex items-center gap-2 mb-2">{photo.mediaType.startsWith("image/") ? <img src={photo.url} alt={lang === "ka" ? "ფოტოს წინასწარი ნახვა" : "Photo preview"} className="w-16 h-16 object-contain rounded-md bg-muted" /> : <span className="flex w-12 h-12 shrink-0 items-center justify-center rounded-md bg-muted"><FileText className="w-6 h-6 text-muted-foreground" /></span>}<span className="text-xs min-w-0 flex-1"><span className="block break-all line-clamp-2">{photo.filename}</span><span className="text-muted-foreground">{formatSize(photo.size)}</span></span><Button type="button" variant="ghost" size="icon" aria-label={lang === "ka" ? "ფაილის წაშლა" : "Remove file"} title={lang === "ka" ? "ფაილის წაშლა" : "Remove file"} onClick={removePhoto}><X className="w-4 h-4" /></Button></div>}
        {photoProgress !== null && <div role="status" className="space-y-1 mb-2"><p className="text-xs text-muted-foreground">{lang === "ka" ? "ფაილი იტვირთება" : "Loading file"} {photoProgress}%</p><Progress value={photoProgress} /></div>}
        {status === "submitted" && messages.at(-1)?.parts.some(p => p.type === "file") && <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground mb-2"><Loader2 className="w-3 h-3 animate-spin motion-reduce:animate-none" />{lang === "ka" ? "ფაილი იგზავნება…" : "Sending file…"}</p>}
        {photoFailure && <p role="alert" className="text-sm text-destructive mb-2">{photoFailure}</p>}
        <PromptInput onSubmit={({ text }) => send(text)}><PromptInputTextarea ref={inputRef} autoFocus aria-label={c.placeholder} placeholder={c.placeholder} value={input} maxLength={4000} onChange={e => setInput(e.target.value)} className="min-h-16 max-h-32" /><PromptInputFooter className="justify-between"><Button type="button" size="icon" variant="ghost" disabled={busy || photoProgress !== null} title={lang === "ka" ? "ფაილის ან ფოტოს მიმაგრება" : "Attach file or photo"} aria-label={lang === "ka" ? "ფაილის მიმაგრება" : "Attach file"} onClick={() => fileRef.current?.click()}><Paperclip className="h-5 w-5" /></Button><PromptInputSubmit status={status} onStop={stop} disabled={!busy && ((!input.trim() && !photo) || photoProgress !== null)} aria-label={busy ? (lang === "ka" ? "შეჩერება" : "Stop") : c.send} /></PromptInputFooter></PromptInput>
      </div>
    </div>}
    <Dialog open={!!zoom} onOpenChange={o => !o && setZoom(null)}><DialogContent className="max-w-3xl p-2"><DialogTitle className="sr-only">{zoom?.alt || (lang === "ka" ? "ფოტო" : "Photo")}</DialogTitle>{zoom && <img src={zoom.url} alt={zoom.alt} className="w-full max-h-[80dvh] object-contain rounded-md" />}</DialogContent></Dialog>
  </>;
}

function FileCard({ url, name, label }: { url: string; name: string; label: string }) {
  const open = () => {
    const [head, data] = url.split(",");
    const bin = atob(data);
    const blob = new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: head.slice(5, head.indexOf(";")) });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href; a.target = "_blank"; a.rel = "noopener";
    if (!blob.type.startsWith("application/pdf") && !blob.type.startsWith("text/")) a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  };
  return <div className="flex items-center gap-2 rounded-md border border-primary-foreground/30 px-2 py-2 max-w-56"><FileText className="w-5 h-5 shrink-0" /><span className="text-xs min-w-0 flex-1 break-all line-clamp-2">{name}</span><button type="button" onClick={open} aria-label={`${label}: ${name}`} title={label} className="shrink-0 rounded p-1 hover:bg-primary-foreground/10"><Download className="w-4 h-4" /></button></div>;
}