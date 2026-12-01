import { api, type AssignmentListItem, type ExamListItem } from "@/app/lib/api";
import type { PendingRow, PendingSummary } from "../components/dashboard/types";

export function failedPending(): PendingSummary {
  return { rows: [], total: null, capped: false, failed: true, byExam: {}, byAssignment: {} };
}

/** Single pending-grading read shared by dashboard, indexes, and queues. */
export async function readPendingQueues(
  token: string,
  assignments: AssignmentListItem[],
  exams: ExamListItem[],
): Promise<PendingSummary> {
  let failed = false;
  let capped = false;
  const rows: PendingRow[] = [];

  // Same backend queries, same published-only filter, same pending statuses
  // everywhere: SUBMITTED + LATE (assignments), SUBMITTED + TIMED_OUT (exams).
  const publishedAssignments = assignments.filter((assignment) => assignment.status === "PUBLISHED");
  const publishedExams = exams.filter((exam) => exam.status === "PUBLISHED");

  const readAssignments = publishedAssignments.map(async (assignment) => {
    try {
      const [submitted, late] = await Promise.all([
        api.getSubmissionQueue(token, assignment.id, "SUBMITTED", 100),
        api.getSubmissionQueue(token, assignment.id, "LATE", 100),
      ]);
      if (submitted.nextCursor || late.nextCursor) capped = true;
      for (const submission of [...submitted.submissions, ...late.submissions]) {
        rows.push({
          id: submission.id,
          kind: "assignment",
          title: assignment.title,
          studentName: submission.student.name,
          studentPhone: submission.student.phone ?? null,
          submittedAt: submission.submittedAt,
          status: submission.status,
          href: `/teacher/assignments/${assignment.id}`,
        });
      }
    } catch {
      failed = true;
    }
  });

  const readExams = publishedExams.map(async (exam) => {
    try {
      const [submitted, timedOut] = await Promise.all([
        api.getGradingQueue(token, exam.id, "SUBMITTED", 100),
        api.getGradingQueue(token, exam.id, "TIMED_OUT", 100),
      ]);
      if (submitted.nextCursor || timedOut.nextCursor) capped = true;
      for (const attempt of [...submitted.attempts, ...timedOut.attempts]) {
        rows.push({
          id: attempt.id,
          kind: "exam",
          title: exam.title,
          studentName: attempt.student.name,
          studentPhone: attempt.student.phone ?? null,
          submittedAt: attempt.submittedAt ?? attempt.startedAt,
          status: attempt.status,
          href: `/teacher/exams/${exam.id}`,
        });
      }
    } catch {
      failed = true;
    }
  });

  await Promise.all([...readAssignments, ...readExams]);

  rows.sort((a, b) => {
    const aTime = new Date(a.submittedAt).getTime();
    const bTime = new Date(b.submittedAt).getTime();
    return (Number.isNaN(aTime) ? 0 : aTime) - (Number.isNaN(bTime) ? 0 : bTime);
  });

  const byAssignment: Record<string, number> = {};
  const byExam: Record<string, number> = {};
  for (const assignment of publishedAssignments) byAssignment[assignment.id] = 0;
  for (const exam of publishedExams) byExam[exam.id] = 0;
  for (const row of rows) {
    const id = row.kind === "assignment" ? row.href.split("/").pop() ?? row.id : row.href.split("/").pop() ?? row.id;
    if (row.kind === "assignment") byAssignment[id] = (byAssignment[id] ?? 0) + 1;
    else byExam[id] = (byExam[id] ?? 0) + 1;
  }

  return { rows, total: failed ? null : rows.length, capped, failed, byExam, byAssignment };
}
