/**
 * Local draft persistence for the assignment runner (pure, unit-tested).
 *
 * The server stores only submitted attempts, so a refresh while writing
 * would lose the answer. The draft lives in the student's own browser
 * (localStorage), never leaves the device, and is cleared on submit.
 */

export interface AssignmentDraft {
  content: string;
  savedAt: number;
}

export function draftStorageKey(assignmentId: string): string {
  return `sanad:assignment-draft:${assignmentId}`;
}

export function serializeDraft(draft: AssignmentDraft): string {
  return JSON.stringify({ content: draft.content, savedAt: draft.savedAt });
}

export function parseDraft(raw: string | null): AssignmentDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.content !== "string") return null;
    if (!parsed.content.trim()) return null;
    const savedAt =
      typeof parsed.savedAt === "number" && Number.isFinite(parsed.savedAt)
        ? parsed.savedAt
        : 0;
    return { content: parsed.content, savedAt };
  } catch {
    return null;
  }
}

/**
 * The draft wins only when it holds more work than the server copy;
 * otherwise the server content (an active attempt) stays authoritative.
 */
export function pickDraftContent(
  serverContent: string,
  draft: AssignmentDraft | null,
): string | null {
  if (!draft) return null;
  if (draft.content.trim().length <= serverContent.trim().length) return null;
  return draft.content;
}
