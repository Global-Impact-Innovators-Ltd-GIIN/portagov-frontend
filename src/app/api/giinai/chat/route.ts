// GiinAI chat route: POST streams a chat answer, DELETE forgets a
// conversation.
//
// POST body: { message, session_id?, user_ref?, user_context?, page_url?, resume_from? }.
// The GiinAI answer streams back as server-sent events (start, token,
// tool, sources, done, error) exactly as GiinAI sends them, so the
// browser can show tokens as they arrive. A 429 or 503 from GiinAI
// becomes a friendly busy message; 401, 403 and 422 become a generic
// error with no upstream detail. The app key never leaves the server.
// page_url is the citizen page the question came from (the current
// hash route included); GiinAI uses it for context only. PortaGov
// has no services file, so GiinAI never returns tool actions or a
// reference id, and nothing here or in the browser relies on them.
//
// DELETE ?session_id=<id> forgets that conversation on GiinAI and
// clears the stored session on the browser side.
//
// GiinAI answers take 30 seconds to 4 minutes, so the upstream fetch
// allows 900 seconds, the real GiinAI timeout from the code study.
// Vercel Hobby caps a function at 60 seconds, so maxDuration is 60
// here; on a longer limit the 900 second upstream timeout applies.
//
// The 60 second cap cuts long answers short (Issue #23): the stream
// ends without a done event and the citizen would see half an answer.
// The browser therefore collects the answer in legs (see giinAiChat
// in src/portagov/remote.ts): each leg is one short request under
// the cap, and this route turns resume_from (the partial answer so
// far) into a continue prompt, so the next leg picks up exactly where
// the last one stopped. First-leg messages also ask GiinAI for a
// short answer (plain words, at most 3 short steps, under 80 words),
// so most answers finish in one or two legs. GiinAI has no async
// job endpoint, so legs are the pattern that fits the free tier. If
// a leg is still cut short, the browser falls back to the local
// assistant instead of losing the question.
//
// user_context must be an object, never a string (Issue #23): GiinAI
// declares user_context as dict[str, Any] and rejects a string with
// 422, which this route answers as a generic 502. Every panel
// question then failed with no tokens at all, so the panel fell back
// to the old backend assistant, which returns the same canned service
// summary for any question about a service (no steps, and two
// different questions got the identical text). This route therefore
// forwards an object as-is and chunks a string into an object, so a
// string can never 422 again. GiinAI renders at most 12 keys of at
// most 200 characters each into its system prompt, so the chunks are
// 190 characters and the tail is kept when the text is too long: the
// panel puts the knowledge-base answer and the citizen's own
// applications last, and those are the parts GiinAI cannot get
// anywhere else.

import {
  GIINAI_TIMEOUT_MS,
  giinAiConfigured,
  giinAiErrorResponse,
  giinAiFetch,
  giinAiNotConfiguredResponse,
  invalidBodyResponse,
} from "../giinai";

export const maxDuration = 60;

const QUESTION_MAX = 600;
const RESUME_MAX = 2000;
const USER_CONTEXT_MAX_KEYS = 12;
const USER_CONTEXT_VALUE_MAX = 190;

const SHORT_ANSWER_NOTE =
  "Answer in plain words. Keep it short: at most 3 short steps and under 80 words. Do not add anything else.\n\nQuestion: ";

function continuePrompt(resumeFrom: string, question: string): string {
  return (
    "Continue the answer below exactly where it stopped, even mid-word. " +
    "Do not repeat any of it and do not start again. Add only what is still " +
    "missing, then stop. Keep it short and in plain words.\n\n" +
    "Answer so far:\n" +
    resumeFrom +
    "\n\nOriginal question: " +
    question
  );
}

/** Shape the caller-supplied context into the object GiinAI accepts.
    An object passes through (at most 12 keys); a string is chunked
    into numbered keys, tail first, so nothing is lost to a 422. */
function toGiinAiUserContext(
  value: unknown,
): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .slice(0, USER_CONTEXT_MAX_KEYS);
    if (entries.length === 0) return undefined;
    return Object.fromEntries(entries);
  }
  if (typeof value === "string" && value.trim()) {
    const tail = value
      .trim()
      .slice(-(USER_CONTEXT_MAX_KEYS * USER_CONTEXT_VALUE_MAX));
    const chunks: Record<string, unknown> = {};
    for (let i = 0; i < USER_CONTEXT_MAX_KEYS; i += 1) {
      const part = tail.slice(
        i * USER_CONTEXT_VALUE_MAX,
        (i + 1) * USER_CONTEXT_VALUE_MAX,
      );
      if (!part) break;
      chunks[`context_${i + 1}`] = part;
    }
    return chunks;
  }
  return undefined;
}

export async function POST(req: Request): Promise<Response> {
  if (!giinAiConfigured()) return giinAiNotConfiguredResponse();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return invalidBodyResponse();
  }
  const b = body as Record<string, unknown>;
  const message = typeof b.message === "string" ? b.message.trim() : "";
  if (!message || message.length > QUESTION_MAX) return invalidBodyResponse();
  const sessionId =
    typeof b.session_id === "string" && b.session_id.trim()
      ? b.session_id.trim().slice(0, 200)
      : undefined;
  const userRef =
    typeof b.user_ref === "string" ? b.user_ref.trim().slice(0, 200) : undefined;
  const userContext = toGiinAiUserContext(b.user_context);
  const pageUrl =
    typeof b.page_url === "string" ? b.page_url.trim().slice(0, 2000) : undefined;
  const resumeFrom =
    typeof b.resume_from === "string"
      ? b.resume_from.trim().slice(0, RESUME_MAX)
      : "";
  const giinAiMessage = resumeFrom
    ? continuePrompt(resumeFrom, message)
    : SHORT_ANSWER_NOTE + message;

  let upstream: Response;
  try {
    upstream = await giinAiFetch("/api/v1/chat", {
      method: "POST",
      body: JSON.stringify({
        message: giinAiMessage,
        session_id: sessionId,
        stream: true,
        page_url: pageUrl,
        user_ref: userRef,
        user_context: userContext,
      }),
      signal: AbortSignal.timeout(GIINAI_TIMEOUT_MS),
    });
  } catch {
    return Response.json(
      { error: "GiinAI is busy, try again" },
      { status: 503 },
    );
  }
  if (!upstream.ok || !upstream.body) {
    return giinAiErrorResponse(upstream);
  }
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function DELETE(req: Request): Promise<Response> {
  if (!giinAiConfigured()) return giinAiNotConfiguredResponse();
  const sessionId = new URL(req.url).searchParams.get("session_id")?.trim();
  if (!sessionId) return invalidBodyResponse();
  let upstream: Response;
  try {
    upstream = await giinAiFetch(
      `/api/v1/chat/${encodeURIComponent(sessionId)}`,
      {
        method: "DELETE",
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch {
    return Response.json({ ok: true, forgotten: false }, { status: 200 });
  }
  // Already forgotten on GiinAI is still forgotten for the citizen.
  if (upstream.ok || upstream.status === 404) {
    return Response.json({ ok: true, forgotten: true });
  }
  return giinAiErrorResponse(upstream);
}
