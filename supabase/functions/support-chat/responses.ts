import { streamResponse, GatewayError, type ResponsesInputItem } from "npm:@lovable.dev/ai-gateway@0.1.11";
import { createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from "npm:ai@7.0.127";
import { attachmentText } from "./photos.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

export async function createResponsesCall(request: Request, messages: UIMessage[], instructions: string, onBlocked: (status: number, message: string) => Promise<void>) {
  const input: ResponsesInputItem[] = messages.map(m => m.role === "assistant" ? {
    role: "assistant", content: m.parts.flatMap(p => p.type === "text" ? [{ type: "output_text" as const, text: p.text }] : []),
  } : {
    role: "user", content: m.parts.flatMap(p => p.type === "text" ? [{ type: "input_text" as const, text: p.text }] : p.type === "file" ? fileInput(p.url, p.mediaType, p.filename || "file") : []),
  });
  // Stop well before the platform's 150s idle limit and show a clear message instead.
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 100_000);
  const signal = AbortSignal.any([request.signal, timeout.signal]);
  try {
    const native = await streamResponse({ model: "openai/gpt-6-astra", input, instructions, reasoning: { effort: "low", summary: "auto" }, include: ["reasoning.encrypted_content"] }, { signal, maxRetries: 0 });
    const stream = createUIMessageStream({
      originalMessages: messages,
      onError: e => e instanceof Error ? e.message : "AI response failed",
      execute: async ({ writer }) => {
        writer.write({ type: "start", messageId: crypto.randomUUID() });
        let textStarted = false;
        let reasoningStarted = false;
        let completed = false;
        try {
          for await (const event of native) {
            if (event.type === "response.output_text.delta" || event.type === "response.refusal.delta") {
              if (!textStarted) { writer.write({ type: "text-start", id: "answer" }); textStarted = true; }
              writer.write({ type: "text-delta", id: "answer", delta: event.delta });
            } else if (event.type === "response.reasoning_summary_text.delta") {
              if (!reasoningStarted) { writer.write({ type: "reasoning-start", id: "thinking" }); reasoningStarted = true; }
              writer.write({ type: "reasoning-delta", id: "thinking", delta: event.delta });
            } else if (event.type === "response.completed") completed = true;
            else if (event.type === "response.incomplete") throw new Error("Assistant response was incomplete. Please try again.");
          }
          if (!completed) throw new Error("Assistant connection interrupted. Please try again.");
          if (reasoningStarted) writer.write({ type: "reasoning-end", id: "thinking" });
          if (textStarted) writer.write({ type: "text-end", id: "answer" });
          writer.write({ type: "finish", finishReason: "stop" });
        } catch (e) {
          if (timeout.signal.aborted) throw new Error("ასისტენტმა დროულად ვერ უპასუხა. სცადეთ თავიდან ან გააგზავნეთ უფრო პატარა ფაილი. / The assistant took too long — please try again.");
          if (e instanceof GatewayError && (e.httpStatus === 402 || e.httpStatus === 403)) await onBlocked(e.httpStatus, e.message);
          throw e;
        } finally { clearTimeout(timer); }
      },
    });
    return createUIMessageStreamResponse({ stream, headers: { ...corsHeaders, ...(native.runId ? { "X-Lovable-AIG-Run-ID": native.runId } : {}) } });
  } catch (e) {
    clearTimeout(timer);
    if (timeout.signal.aborted) throw new Error("The assistant took too long — please try again.");
    if (e instanceof GatewayError && (e.httpStatus === 402 || e.httpStatus === 403)) await onBlocked(e.httpStatus, e.message);
    throw e;
  }
}
function fileInput(url: string, mediaType: string, filename: string) {
  if (mediaType.startsWith("image/")) return [{ type: "input_image" as const, image_url: url, detail: "auto" as const }];
  if (mediaType.startsWith("text/")) return [{ type: "input_text" as const, text: `[Attached file: ${filename}]\n${attachmentText(url).slice(0, 200000)}\n[End of file]` }];
  return [{ type: "input_file" as const, filename, file_data: url }];
}
