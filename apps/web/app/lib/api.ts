/**
 * Typed HTTP client for the NestJS API.
 *
 * - Base URL comes from NEXT_PUBLIC_API_URL when set. The fail-safe defaults
 *   keep a deploy alive without env vars:
 *     · Browser — same-origin (""), so `/api/*` rides the Next rewrite that
 *       next.config.mjs points at the API in every environment.
 *     · Server — Node's fetch cannot resolve relative URLs, so it targets the
 *       production API origin on Vercel and :3002 elsewhere.
 * - Auth is a Bearer access token obtained from POST /api/auth/login.
 *   The token is kept in memory (React context) — never in localStorage.
 * - Tenant is resolved server-side from the Host header, so the client
 *   sends no tenant identifier.
 * - Mutating exam calls carry an `idempotency-key` header for safe retries.
 */

const PRODUCTION_API_ORIGIN = "https://sanad-edtech-production.up.railway.app";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (typeof window === "undefined"
    ? process.env.VERCEL
      ? PRODUCTION_API_ORIGIN
      : "http://localhost:3002"
    : "");

export interface ApiOptions {
  token?: string;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
  /** Set on the login call so a rejected password is never mistaken for an expired session. */
  skipAuthRetry?: boolean;
  /** Lets the caller abort a long request (e.g. a SANAD search the student cancels). */
  signal?: AbortSignal;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** One Arabic message for service outages, without any backend detail. */
export const SERVICE_ERROR_MESSAGE =
  "تعذّر تحميل البيانات بسبب خطأ في الخدمة. حاول مرة أخرى بعد قليل.";

/**
 * Fired on the window when the session is no longer usable.
 *
 * The auth provider listens and triggers the soft-exit UX. It is a DOM event
 * rather than a direct callback so the HTTP layer never has to import a React
 * module (and so non-React callers can subscribe too).
 */
export const SESSION_EXPIRED_EVENT = "sanad:session-expired";

export type SessionExpiredDetail = {
  /** The API's code, so the UI can tell theft from a plain expiry. */
  reason?: string;
};

export function emitSessionExpired(reason?: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<SessionExpiredDetail>(SESSION_EXPIRED_EVENT, {
      detail: { reason },
    }),
  );
}

/**
 * Every request carries `credentials: "include"`, without which the browser
 * simply will not send the HttpOnly session cookies — and the whole
 * server-side session model silently does nothing.
 */
function requestInit(opts: ApiOptions): RequestInit {
  return {
    method: opts.method ?? "GET",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      // The free ngrok tier answers browser-shaped requests with an HTML
      // warning page (ERR_NGROK_6024). The demo tunnel proxies through
      // Vercel, so this header keeps every API call on the JSON path. It is
      // ignored by the API and harmless on any other host.
      "ngrok-skip-browser-warning": "true",
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.idempotencyKey
        ? { "idempotency-key": opts.idempotencyKey }
        : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: opts.signal,
  };
}

/** The one endpoint that must never itself trigger a refresh. */
const REFRESH_PATH = "/api/auth/refresh";

export type RefreshResult =
  { ok: true; accessToken: string } | { ok: false; code?: string };

/**
 * Single-flight silent refresh.
 *
 * Several in-flight requests can hit 401 at the same moment — a dashboard
 * fires four queries on mount. Without this guard that becomes four refresh
 * calls, and because rotation revokes the token it replaces, three of them are
 * guaranteed to look like a replay, so the family gets revoked and the student
 * is thrown out of their own session. All callers therefore share one promise
 * and one rotation.
 */
let refreshInFlight: Promise<RefreshResult> | null = null;

export function refreshSession(): Promise<RefreshResult> {
  if (refreshInFlight) return refreshInFlight;

  const attempt = (async (): Promise<RefreshResult> => {
    try {
      const res = await fetch(`${API_BASE_URL}${REFRESH_PATH}`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
      });
      const payload: any = await res.json().catch(() => null);

      if (!res.ok) {
        // Carry the server's own code: SESSION_FAMILY_REVOKED means theft was
        // detected, which the soft-exit UX should say out loud.
        return { ok: false, code: payload?.code };
      }

      const token = payload?.accessToken;
      return typeof token === "string"
        ? { ok: true, accessToken: token }
        : { ok: false, code: "REFRESH_MALFORMED" };
    } catch {
      return { ok: false, code: "NETWORK_ERROR" };
    }
  })();

  refreshInFlight = attempt;

  attempt
    .catch(() => null)
    .finally(() => {
      if (refreshInFlight === attempt) refreshInFlight = null;
    });

  return attempt;
}

/** The in-memory access token. The module holds it so every caller agrees. */
let memoryAccessToken: string | null = null;

export function setMemoryAccessToken(token: string | null): void {
  memoryAccessToken = token;
}

export function getMemoryAccessToken(): string | null {
  return memoryAccessToken;
}

async function sendRequest(
  path: string,
  opts: ApiOptions,
): Promise<{ response: Response; payload: any }> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, requestInit(opts));
  } catch (error) {
    // A deliberate abort is not a network outage: let the caller decide.
    if (opts.signal?.aborted) throw error;
    // Network failure: no server text exists, so use the shared service copy.
    throw new ApiError(0, SERVICE_ERROR_MESSAGE, "NETWORK_ERROR");
  }
  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  return { response: res, payload };
}

export async function apiFetch<T>(
  path: string,
  opts: ApiOptions = {},
): Promise<T> {
  let { response, payload } = await sendRequest(path, opts);

  // Silent recovery: the access token expired (it lives 15 minutes) but the
  // refresh cookie is still valid, so rotate and retry once. Only attempted for
  // authenticated calls, and never for the refresh endpoint itself.
  const isRefreshCall = path === REFRESH_PATH;
  const isAuthenticatedCall = Boolean(opts.token) || opts.method === undefined;

  if (
    response.status === 401 &&
    !isRefreshCall &&
    isAuthenticatedCall &&
    !opts.skipAuthRetry
  ) {
    const refreshed = await refreshSession();

    if (refreshed.ok) {
      const retried = await sendRequest(path, {
        ...opts,
        token: refreshed.accessToken,
      });
      response = retried.response;
      payload = retried.payload;
    } else {
      // The refresh cookie is gone too. Announce it with the server's own code
      // so the soft-exit screen can distinguish a theft revocation from a
      // plain weekly expiry.
      const code = refreshed.code ?? payload?.code;
      emitSessionExpired(code);
      throw new ApiError(401, payload?.message ?? "انتهت صلاحية الجلسة", code);
    }
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      response.status >= 500
        ? SERVICE_ERROR_MESSAGE
        : (payload?.message ?? `Request failed with status ${response.status}`),
      payload?.code,
    );
  }

  // Most controllers wrap results in `{ data }`; auth/login returns raw JSON.
  if (payload !== null && typeof payload === "object" && "data" in payload) {
    return payload.data as T;
  }
  return payload as T;
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// ---------------------------------------------------------------------------
// Domain types (mirror the API DTOs; student views never contain answers)
// ---------------------------------------------------------------------------

export type ExamQuestionType =
  "MCQ" | "TRUE_FALSE" | "SHORT_ANSWER" | "ESSAY" | "MATCHING";

export interface ExamOption {
  id: string;
  text: string;
}

export interface ExamQuestionView {
  id: string;
  type: ExamQuestionType;
  text: string;
  explanation?: string | null;
  points: number;
  position: number;
  options?: ExamOption[] | null;
}

export interface ActiveAttemptRef {
  id: string;
  status: string;
  startedAt: string;
}

export interface StudentExamView {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  timerMinutes: number;
  passingScore: number;
  maxAttempts: number;
  showResults: boolean;
  showCorrectAnswers: boolean;
  status: string;
  lessonId: string;
  questions: ExamQuestionView[];
  /** Count is always available; `questions` is empty until an attempt starts. */
  questionCount: number;
  studentAttemptCount: number;
  /** Highest score the server has recorded for this student, if any. */
  bestScore?: number | null;
  canAttempt: boolean;
  timeRemainingSeconds?: number;
  isExpired?: boolean;
  activeAttempt: ActiveAttemptRef | null;
}

export interface StartedAttempt {
  attemptId: string;
  examId: string;
  attemptNumber: number;
  startedAt: string;
  expiresAt: string;
  timeRemainingSeconds: number;
  timerMinutes: number;
  questions: ExamQuestionView[];
}

export interface EnterExamResult {
  attempt: StartedAttempt;
  unlocked: unknown;
}

export interface ExamTimer {
  expiresAt: string;
  timeRemainingSeconds: number;
  isExpired: boolean;
  status: string;
}

export interface ExamAnswer {
  questionId: string;
  answer: unknown;
}

export interface SubmitExamResult {
  attemptId: string;
  status: string;
  submittedAt: string;
  isTimedOut: boolean;
  message: string;
  autoGraded?: boolean;
  score?: number;
  passed?: boolean;
}

export interface AttemptReviewQuestion {
  id: string;
  type: string;
  text: string;
  points: number;
  options: { id: string; text: string }[] | null;
  studentAnswer: unknown;
  /** null for written questions: only the teacher can judge them. */
  isCorrect: boolean | null;
  correctAnswer: { correctOptionId?: string } | null;
  explanation: string | null;
}

export interface AttemptReview {
  attemptId: string;
  examId: string;
  examTitle: string;
  attemptNumber: number;
  status: string;
  submittedAt: string | null;
  gradedAt: string | null;
  score: number | null;
  passed: boolean | null;
  showCorrectAnswers: boolean;
  correctCount: number;
  questionCount: number;
  earnedPoints: number;
  totalPoints: number;
  questions: AttemptReviewQuestion[];
}

export interface StudentAttemptSummary {
  id: string;
  attemptNumber: number;
  status: string;
  score: number | null;
  passed: boolean | null;
  submittedAt: string | null;
  timeRemainingSeconds?: number;
  isExpired?: boolean;
}

export interface LoginResult {
  /**
   * Kept in React memory only — never written to localStorage/sessionStorage.
   * The refresh token is deliberately absent: it lives solely in the HttpOnly
   * cookie, so no script on the page can read it.
   */
  accessToken: string;
  user: {
    id: string;
    name: string;
    role: string;
    /** ISO join date from the API; the welcome card hides the row if absent. */
    createdAt?: string;
    /** ISO previous-session timestamp; null on the account's first login. */
    previousLoginAt?: string | null;
  };
}

export interface RegisterInput {
  name: string;
  phone: string;
  password: string;
  role?: "STUDENT" | "TEACHER";
  grade?: string;
  /** Public teacher-space slug (e.g. ahmed-gamal) on a shared domain. */
  tenantSlug?: string;
}

/** "/teacher" for teachers, "/student" for everyone else. */
export function landingForRole(role: string | null | undefined): string {
  return role === "TEACHER" ? "/teacher" : "/student";
}

/** Join first/last names, collapsing extra whitespace. */
export function buildFullName(first: string, last: string): string {
  return `${first.trim()} ${last.trim()}`.trim().replace(/\s+/g, " ");
}

/** Egyptian mobile format enforced server-side (register DTO). */
export function isValidEgyptianPhone(phone: string): boolean {
  return /^01[0125][0-9]{8}$/.test(phone.trim());
}

export interface EnrollmentItem {
  id: string;
  status: string;
  startsAt: string;
  expiresAt: string | null;
  course: { id: string; title: string; slug: string; status: string };
}

export interface AssignmentListItem {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  lessonId: string;
  timerMinutes: number;
  lesson?: { id: string; title: string } | null;
}

export interface AssignmentListResult {
  assignments: AssignmentListItem[];
  nextCursor: string | null;
}

export interface UserProfile {
  id: string;
  name: string;
  role: string;
  grade: string | null;
  phone?: string | null;
}

export interface AuthSessionSummary {
  id: string;
  familyId: string;
  createdAt: string;
  expiresAt: string;
  lastRotatedAt: string;
  deviceId: string | null;
}

export interface OrderListItem {
  id: string;
  number: string;
  currency: string;
  subtotalMinor: number | string;
  discountMinor: number | string;
  totalMinor: number | string;
  status: string;
  createdAt: string;
  items: Array<{
    resourceType: string;
    resourceId: string;
    name: string;
    totalMinor: number | string;
  }>;
  payments: Array<{
    id: string;
    status: string;
    amountMinor: number | string;
    provider: string;
  }>;
}

export interface OrderListResult {
  orders: OrderListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Real totals derived from the tenant's clearing ledger entries. */
export interface FinanceTotals {
  collectedMinor: string;
  refundedMinor: string;
  netAfterRefundsMinor: string;
  captureCount: number;
  refundCount: number;
}

export interface FinanceOverview {
  period: { key: string; start: string; end: string };
  currency: string;
  asOf: string;
  totals: FinanceTotals;
  /** Distinct students with at least one capture in the period. */
  payingStudents: number;
  /** Commission is a product decision but is not recorded in the ledger yet. */
  commission: { recorded: false };
  /** Pending / available / paid-out states need availability + payout records. */
  balances: { tracked: false };
  nextPayout: null;
  pendingGatewayConfirmation: number;
  availablePeriods: string[];
  hasActivity: boolean;
}

export interface FinanceTransactionRow {
  id: string;
  occurredAt: string;
  kind: "CAPTURE" | "REFUND";
  direction: "IN" | "OUT";
  amountMinor: string;
  currency: string;
  description: string;
  courseNames: string[];
  orderNumber: string | null;
  paymentId: string | null;
  provider: string | null;
  providerTransactionId: string | null;
  paymentStatus: string | null;
  refundReason: string | null;
}

export interface FinanceTransactionsPage {
  period: { key: string; start: string; end: string };
  currency: string;
  asOf: string;
  rows: FinanceTransactionRow[];
  nextCursor: string | null;
  totals: FinanceTotals;
}

export interface FinanceTransactionsQuery {
  period?: string;
  state?: "all" | "received" | "refunded";
  courseId?: string;
  q?: string;
  /** Amount range in minor units (piastres), inclusive. */
  minMinor?: string;
  maxMinor?: string;
  cursor?: string;
  limit?: number;
}

export interface FinanceTrendMonth {
  key: string;
  collectedMinor: string;
  refundedMinor: string;
  netMinor: string;
}

export interface FinanceTrend {
  currency: string;
  asOf: string;
  months: FinanceTrendMonth[];
}

export interface FinanceCourseBreakdownRow {
  courseId: string | null;
  courseName: string;
  collectedMinor: string;
  refundedMinor: string;
  netMinor: string;
  movements: number;
}

export interface FinanceCourseBreakdown {
  period: { key: string; start: string; end: string };
  currency: string;
  asOf: string;
  rows: FinanceCourseBreakdownRow[];
  /** Entries whose order has no course item to attribute them to. */
  unattributed: { collectedMinor: string; refundedMinor: string };
  /** Entries examined; `truncated` means the scan cap was hit. */
  lineCount: number;
  truncated: boolean;
  method: "proportional-order-items";
}

export interface FinanceEntryLine {
  id: string;
  accountCode: string;
  entryType: "DEBIT" | "CREDIT";
  amountMinor: string;
  currency: string;
  reference: string | null;
}

export interface FinanceTransactionDetail {
  row: FinanceTransactionRow;
  /** Every ledger line in the same capture/refund group (the derivation). */
  entries: FinanceEntryLine[];
  order: {
    number: string;
    items: Array<{ name: string; totalMinor: string }>;
  } | null;
  payment: {
    provider: string;
    providerTransactionId: string | null;
    status: string;
    createdAt: string;
  } | null;
  refund: {
    status: string;
    reason: string | null;
    createdAt: string;
  } | null;
  commission: { recorded: false };
}

/** A tenant-scoped voucher row. The raw code and its hash are never listed. */
export interface VoucherRecord {
  id: string;
  courseId: string | null;
  discountType: string;
  discountValue: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  disabledAt: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt?: string;
}

/** Plaintext code returned once at creation; only its hash is stored. */
export interface IssuedVoucher {
  voucher: VoucherRecord;
  code: string;
}

export interface VoucherListResult {
  vouchers: VoucherRecord[];
}

export interface CreateVoucherInput {
  courseId: string;
  code?: string;
  maxUses?: number;
  expiresAt?: string;
}

export interface CreateVoucherResult {
  voucher: VoucherRecord;
  code: string;
}

export interface CreateVoucherBatchInput {
  courseId: string;
  count: number;
  maxUses?: number;
  expiresAt?: string;
}

export interface CreateVoucherBatchResult {
  batchId: string;
  vouchers: IssuedVoucher[];
}

export interface CreateOrderInput {
  items: Array<{
    resourceType: string;
    resourceId: string;
    name: string;
    quantity: number;
    /** Minor units (piastres). The API verifies this against its own price. */
    unitPriceMinor: number | string;
    metadata?: Record<string, unknown>;
  }>;
  currency?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateOrderResult {
  order: {
    orderId: string;
    /** BigInt leaves the API as a digit string. */
    totalMinor: string;
  };
}

export interface CreatePaymentIntentInput {
  orderId: string;
  paymentMethod: string;
  requestedProvider?: string;
  returnUrl?: string;
  webhookUrl?: string;
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
}

export interface PaymentIntentResult {
  success: boolean;
  paymentIntentId?: string;
  paymentId?: string;
  providerPaymentId?: string;
  providerTransactionId?: string;
  redirectUrl?: string;
  clientToken?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface CreatePaymentIntentResult {
  paymentIntent: PaymentIntentResult;
}

export interface CurrentTenant {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export interface CreateCourseInput {
  title: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  visibility: string;
  language: string;
  price?: number;
  currency?: string;
  /** Prep grade (prep-1 | prep-2 | prep-3). */
  grade?: string;
  /** Absolute cover image URL. */
  thumbnailUrl?: string;
  /** Minimum average of homework + exam for an excellence star (default 85). */
  excellenceThreshold?: number;
}

export interface CreatedCourse {
  id: string;
  title: string;
  slug: string;
  status: string;
}

/** Teacher-side course row (GET /api/v1/teacher/courses). */
export interface TeacherCourse {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string | null;
  description?: string | null;
  thumbnailUrl?: string | null;
  visibility?: string;
  level?: string | null;
  language?: string;
  price?: number | string;
  currency?: string;
  grade: string | null;
  excellenceThreshold?: number;
  status: string;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherSectionLesson {
  id: string;
  title: string;
  type: string;
  orderIndex: number;
  status: string;
}

export interface TeacherSection {
  id: string;
  title: string;
  orderIndex: number;
  lessons?: TeacherSectionLesson[];
}

/** Full lesson row from the teacher API (includes attached exam/assignment). */
export interface TeacherLessonDetail {
  id: string;
  title: string;
  type: string;
  status: string;
  slug?: string;
  description?: string | null;
  duration?: number | null;
  orderIndex?: number;
  isFree?: boolean;
  videoId?: string | null;
  lockStatus?: string;
  unlockType?: string;
  unlockTargetId?: string | null;
  assignmentPassingScore?: number | null;
  examPassingScore?: number | null;
  sectionId: string;
  section: { id: string; courseId: string };
  exam?: {
    id: string;
    title: string;
    status: string;
    timerMinutes: number;
  } | null;
  assignment?: {
    id: string;
    title: string;
    status: string;
    timerMinutes: number;
  } | null;
}

export interface CreateExamInput {
  title: string;
  description?: string;
  instructions?: string;
  timerMinutes?: number;
  passingScore?: number;
  maxAttempts?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  showResults?: boolean;
  showCorrectAnswers?: boolean;
}

export interface CreatedExam {
  id: string;
  lessonId: string;
  title: string;
  status: string;
}

export interface UpdateExamInput {
  title?: string;
  description?: string;
  instructions?: string;
  timerMinutes?: number;
  passingScore?: number;
  maxAttempts?: number;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  showResults?: boolean;
  showCorrectAnswers?: boolean;
  status?: string;
}

export interface CreateExamQuestionInput {
  type: ExamQuestionType;
  text: string;
  explanation?: string;
  points?: number;
  position?: number;
  options?: Array<{ id: string; text: string }>;
  correctAnswer?: unknown;
}

export interface CreatedExamQuestion {
  id: string;
  examId: string;
  type: string;
}

export interface CreateAssignmentInput {
  title: string;
  description?: string;
  instructions?: string;
  timerMinutes?: number;
  passingScore?: number;
  maxAttempts?: number;
  allowLateSubmission?: boolean;
}

export interface CreatedAssignment {
  id: string;
  lessonId: string;
  title: string;
  status: string;
}

export interface UpdateAssignmentInput {
  title?: string;
  description?: string;
  instructions?: string;
  timerMinutes?: number;
  passingScore?: number;
  maxAttempts?: number;
  allowLateSubmission?: boolean;
  status?: string;
}

export interface AttachYouTubeInput {
  lessonId: string;
  title: string;
  providerVideoId: string;
  description?: string;
}

export interface AttachedVideo {
  id: string;
  lessonId: string;
  provider: string;
  providerVideoId: string;
  status: string;
}

export interface StructureLesson {
  id: string;
  title: string;
  type: string;
  orderIndex: number;
  duration: number | null;
  lockStatus: string;
  unlockType: string;
  isFree?: boolean;
}

export interface StructureSection {
  id: string;
  title: string;
  orderIndex: number;
  lessons: StructureLesson[];
}

export interface CourseStructure {
  course: {
    id: string;
    title: string;
    slug: string;
    shortDescription: string | null;
    description: string | null;
    thumbnailUrl: string | null;
    visibility: string;
    level: string | null;
    language: string;
    grade?: string | null;
    subject?: string | null;
    term?: string | null;
    price: number | string;
    currency: string;
    status: string;
    /** Minimum average of homework + exam for an excellence star. */
    excellenceThreshold?: number;
    teacher: { id?: string; name: string };
  };
  sections: StructureSection[];
}

export interface StudentAssignmentView {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  timerMinutes: number;
  passingScore: number | null;
  maxAttempts: number;
  allowLateSubmission: boolean;
  status: string;
  lessonId: string;
  studentAttemptCount: number;
  bestScore?: number | null;
  canAttempt: boolean;
  timeRemainingSeconds?: number;
  isExpired?: boolean;
  activeSubmission: {
    id: string;
    status: string;
    attemptNumber: number;
    startedAt: string;
    /** Null until the student actually hands the attempt in. */
    submittedAt: string | null;
    content?: string | null;
    attachments?: unknown[] | null;
  } | null;
}

export interface StartAssignmentResult {
  attemptId: string;
  assignmentId: string;
  attemptNumber: number;
  startedAt: string;
  expiresAt: string;
  timeRemainingSeconds: number;
  timerMinutes: number;
}

export interface EnterAssignmentResult {
  attempt: StartAssignmentResult;
  unlocked: { unlocked: number; lessonIds: string[] };
}

export interface AssignmentTimer {
  expiresAt: string;
  timeRemainingSeconds: number;
  isExpired: boolean;
  status: string;
}

export interface SubmitAssignmentResult {
  attemptId: string;
  status: string;
  submittedAt: string;
  isLate: boolean;
  message: string;
}

export interface AssignmentSubmissionSummary {
  id: string;
  status: string;
  attemptNumber?: number;
  startedAt?: string;
  score: number | null;
  feedback?: string | null;
  /** Null while the attempt is in progress. */
  submittedAt: string | null;
  content?: string | null;
  attachments?: unknown[] | null;
  gradedAt?: string | null;
}

export interface AssignmentDetail {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  timerMinutes: number;
  status: string;
}

export interface GradingSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  content: string | null;
  status: string;
  attemptNumber: number;
  score: number | null;
  feedback: string | null;
  submittedAt: string;
  student: { id: string; name: string; phone: string; email: string | null };
}

export interface SubmissionQueueResult {
  submissions: GradingSubmission[];
  nextCursor: string | null;
}

export interface GradeSubmissionResult {
  id: string;
  status: string;
  score: number;
}

export interface ProgressionUnlockInfo {
  unlockType: string;
  unlockTargetId: string;
  /** Server grant time — present only on student-granted unlocks. */
  unlockedAt?: string | null;
  /** The server's own explanation of the constraint. */
  description: string;
}

export interface ProgressionItem {
  id: string;
  title: string;
  type: string;
  /** Present in the server envelope; optional here for older responses. */
  orderIndex?: number;
  lockStatus: string;
  isLocked: boolean;
  isUnlocked: boolean;
  isAvailable: boolean;
  unlockInfo?: ProgressionUnlockInfo | null;
}

export interface CourseProgression {
  courseId: string;
  userId: string;
  progression: ProgressionItem[];
}

/** Server-derived lesson completion for one enrolled course. */
export interface CourseProgressSummary {
  courseId: string;
  totalLessons: number;
  completedLessons: number;
  progressPercent: number;
  totalWatchedSeconds: number;
  completed: boolean;
  lastActivityAt: string | null;
}

export interface TeacherStudent {
  id: string;
  name: string;
  phone: string | null;
  grade: string | null;
  status: string;
  enrollments: Array<{
    status: string;
    course: { id: string; title: string };
  }>;
}

/** Persisted certificate row (teacher issuance + student display share the shape). */
export interface CertificateRecord {
  id: string;
  tenantId: string;
  code: string;
  courseId: string;
  studentUserId: string | null;
  studentName: string;
  subject: string;
  performanceLevel: string;
  courseLevel: string;
  status: string;
  issuedAt: string;
  revokedAt: string | null;
  createdById: string | null;
  course?: {
    id: string;
    title: string;
    teacher?: { name: string } | null;
  } | null;
  tenant?: { name: string } | null;
}

export interface NotificationRecord {
  id: string;
  type:
    | "EXAM_GRADED"
    | "ASSIGNMENT_GRADED"
    | "CERTIFICATE_ISSUED"
    | "LESSON_PUBLISHED";
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

export type NotificationTypeValue = NotificationRecord["type"];

export interface NotificationListResult {
  notifications: NotificationRecord[];
  unreadCount: number;
  nextCursor: string | null;
}

export interface TeacherAnalyticsOverview {
  generatedAt: string;
  windowDays: number;
  maxWindowDays: number;
  totals: {
    activeStudents: number;
    newStudents: number;
    activeEnrollments: number;
    publishedCourses: number;
    publishedAssignments: number;
    publishedExams: number;
    completedLessons: number;
    lessonCompletionRate: number;
    pendingGrading: number;
  };
  enrollmentTrend: Array<{ date: string; count: number }>;
  courses: Array<{
    id: string;
    title: string;
    slug: string;
    enrollments: number;
    lessons: number;
    completedLessons: number;
    completionRate: number;
  }>;
  assignments: {
    submitted: number;
    graded: number;
    pending: number;
    averageScore: number | null;
  };
  exams: {
    attempts: number;
    graded: number;
    passed: number;
    pending: number;
    averageScore: number | null;
    passRate: number | null;
  };
  recentActivity: Array<{
    id: string;
    kind: "assignment" | "exam";
    title: string;
    studentName: string;
    status: string;
    score: number | null;
    at: string;
  }>;
}

export interface StudentFile {
  user: {
    id: string;
    name: string;
    role: string;
    grade: string | null;
    status: string;
  };
  enrollments: Array<{
    id: string;
    status: string;
    course: { id: string; title: string };
  }>;
  examAttempts: Array<{
    id: string;
    status: string;
    score: number | null;
    passed: boolean | null;
    submittedAt: string | null;
    attemptNumber: number;
    exam: { id: string; title: string };
  }>;
  submissions: Array<{
    id: string;
    status: string;
    attemptNumber: number;
    score: number | null;
    submittedAt: string;
    assignment: { id: string; title: string };
  }>;
}

export interface ExamListItem {
  id: string;
  title: string;
  description?: string | null;
  timerMinutes: number;
  status: string;
  lessonId: string;
  lesson?: { id: string; title: string } | null;
}

export interface ExamListResult {
  exams: ExamListItem[];
  nextCursor: string | null;
}

export interface NextLessonRef {
  id: string;
  title: string;
  type: string;
}

export interface PublicCatalogTeacher {
  id: string;
  name: string;
}

export interface PublicCatalogCourse {
  id: string;
  title: string;
  slug: string;
  shortDescription: string | null;
  thumbnailUrl: string | null;
  level: string | null;
  language: string;
  grade: string | null;
  subject: string | null;
  term: string | null;
  price: number | string;
  currency: string;
  teacher: PublicCatalogTeacher | null;
  /** Published content lessons (VIDEO/PDF/RESOURCE/LIVE). */
  lessonsCount: number;
  /** Published EXAM/QUIZ lessons. */
  examsCount: number;
  /** Sum of published content duration, seconds → minutes, rounded. */
  durationMin: number;
  createdAt: string;
  /** Optional full public structure; present on the cross-tenant catalog. */
  description?: string | null;
  status?: string;
  visibility?: string;
  sections?: StructureSection[];
}

export interface CatalogFacetValue {
  value: string;
  count: number;
}

export interface CatalogTeacherFacet extends PublicCatalogTeacher {
  count: number;
}

export interface PublicCatalogFacets {
  subjects: CatalogFacetValue[];
  grades: CatalogFacetValue[];
  terms: CatalogFacetValue[];
  levels: CatalogFacetValue[];
  languages: CatalogFacetValue[];
  teachers: CatalogTeacherFacet[];
  prices: { free: number; paid: number };
}

export interface PublicCatalog {
  courses: PublicCatalogCourse[];
  facets: PublicCatalogFacets;
  total: number;
}

export interface PublicCourseCard {
  id: string;
  title: string;
  slug: string;
  shortDescription: string | null;
  thumbnailUrl: string | null;
  visibility: string;
  level: string | null;
  language: string;
  grade?: string | null;
  subject?: string | null;
  term?: string | null;
  price: number | string;
  currency: string;
  teacher: { id?: string; name: string };
}

export interface LessonVideo {
  id: string;
  title: string;
  provider: string;
  providerVideoId: string | null;
  status: string;
  duration: number | null;
}

export interface LessonProgress {
  lessonId: string;
  watchedSeconds: number;
  lastPosition: number | null;
  completed: boolean;
  completedAt: string | null;
}

export interface StudentLesson {
  courseId?: string;
  progress?: LessonProgress | null;
  lesson: {
    id: string;
    title: string;
    type: string;
    description: string | null;
    duration: number | null;
    orderIndex: number;
    status: string;
  };
  access: {
    isLocked: boolean;
    unlockType: string;
    lockStatus: string;
  };
  assignment: { id: string; title: string } | null;
  exam: {
    id: string;
    title: string;
    timerMinutes: number;
    status: string;
  } | null;
  videos: LessonVideo[];
}

export interface TeacherExamQuestion extends ExamQuestionView {
  correctAnswer?: unknown;
}

export interface TeacherExamDetail {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  timerMinutes: number;
  passingScore: number;
  maxAttempts: number;
  status: string;
  lessonId: string;
  questions: TeacherExamQuestion[];
}

export interface GradingAttempt {
  id: string;
  examId: string;
  studentId: string;
  attemptNumber: number;
  status: string;
  startedAt: string;
  submittedAt: string | null;
  score: number | null;
  passed: boolean | null;
  answers: ExamAnswer[] | null;
  gradingData?: unknown;
  gradedAt?: string | null;
  gradedBy?: string | null;
  student: { id: string; name: string; phone: string; email: string | null };
  timeRemainingSeconds?: number;
  isExpired?: boolean;
}

export interface GradingQueueResult {
  attempts: GradingAttempt[];
  nextCursor: string | null;
}

export interface GradeAttemptResult {
  id: string;
  status: string;
  score: number;
  passed: boolean;
  gradedAt: string;
}

export interface AiCriterionResult {
  criterion_id: string;
  earned: number;
  max: number;
  evidence: string | null;
  evidence_type: "SUPPORTED" | "PARTIAL" | "ABSENT";
  feedback_ar: string;
}

export interface AiEvaluation {
  score: number;
  maxScore: number;
  feedback: string;
  criteria: AiCriterionResult[];
  knowledgeGap: string[];
  needsTeacherReview: boolean;
  reviewSignal: number;
  sanadRequestId: string;
  sanadSubmissionId: string;
  evaluatedAt: string;
}

export interface AskSanadPassage {
  chunk_id: string;
  source_id: string;
  branch: string;
  text: string;
  score: number;
}

/** Live health of the SANAD RAG microservice, probed by the LMS API. */
export interface SanadServiceStatus {
  service: "SANAD";
  status: "ok" | "degraded" | "down";
  qdrantOk: boolean;
  dbOk: boolean;
  latencyMs: number;
  checkedAt: string;
}

/** Extractive evidence result from the shared SANAD console. */
export interface SanadEvidenceResult {
  passages: AskSanadPassage[];
  citedChunkIds: string[];
  retrievalMs: number;
  branch: string;
  engine?: {
    chunkerType: string;
    rerankerUsed: string;
    queryExpansion: boolean;
  };
}

/** Public description of the SANAD knowledge library. */
export interface SanadLibrary {
  branches: Array<{ id: string; label: string; sourceCount: number }>;
  totalSources: number;
  engine: { extractive: boolean; generation: boolean };
}

export type SanadMaterialKind =
  "LESSON" | "ASSIGNMENT" | "EXAM" | "VIDEO" | "STUDENT_WORK";

export type SanadMaterialStatus =
  "PENDING" | "INGESTED" | "FAILED" | "ARCHIVED";

/** One item of the LMS directory of content ingested into SANAD. */
export interface SanadMaterial {
  id: string;
  sourceId: string;
  kind: SanadMaterialKind;
  status: SanadMaterialStatus;
  title: string;
  branch: string | null;
  studentId: string | null;
  submissionId: string | null;
  chunks: number;
  error: string | null;
  createdAt: string;
}

export interface SanadMaterialsResult {
  materials: SanadMaterial[];
  total: number;
  totalChunks: number;
}

/** Result of importing a course's published material into SANAD. */
export interface SanadCourseSyncResult {
  courseId: string;
  courseTitle: string;
  ingested: number;
  failed: number;
  skipped: number;
  chunks: number;
  materials: Array<{
    title: string;
    kind: SanadMaterialKind;
    status: SanadMaterialStatus;
    chunks: number;
  }>;
}

// ---------------------------------------------------------------------------
// Endpoint functions
// ---------------------------------------------------------------------------

export const api = {
  login: (phone: string, password: string, options?: { tenantSlug?: string }) =>
    apiFetch<LoginResult>("/api/auth/login", {
      method: "POST",
      body: {
        phone,
        password,
        ...(options?.tenantSlug ? { tenantSlug: options.tenantSlug } : {}),
      },
      // A wrong password must never be mistaken for an expired session and
      // kick off a silent refresh attempt.
      skipAuthRetry: true,
    }),

  register: (input: RegisterInput) =>
    apiFetch<LoginResult>("/api/auth/register", {
      method: "POST",
      body: input,
      skipAuthRetry: true,
    }),

  /**
   * Revokes the refresh family server-side and clears both HttpOnly cookies.
   * Without this call a client-side "logout" is only an illusion: the cookie
   * survives and the next page load restores the session.
   */
  logout: () =>
    apiFetch<{ message: string }>("/api/auth/logout", {
      method: "POST",
      skipAuthRetry: true,
    }),

  getStudentExamView: (token: string, examId: string) =>
    apiFetch<StudentExamView>(`/api/v1/exams/${examId}/view`, { token }),

  enterExam: (
    token: string,
    examId: string,
    lessonId: string,
    idempotencyKey: string = newIdempotencyKey(),
  ) =>
    apiFetch<EnterExamResult>(`/api/v1/exams/${examId}/enter`, {
      token,
      method: "POST",
      body: { lessonId },
      idempotencyKey,
    }),

  getExamTimer: (token: string, examId: string) =>
    apiFetch<ExamTimer>(`/api/v1/exams/${examId}/timer`, { token }),

  submitExam: (
    token: string,
    examId: string,
    answers: ExamAnswer[],
    idempotencyKey: string = newIdempotencyKey(),
  ) =>
    apiFetch<SubmitExamResult>(`/api/v1/exams/${examId}/submit`, {
      token,
      method: "POST",
      body: { answers, idempotencyKey },
      idempotencyKey,
    }),

  getMyAttempts: (token: string, examId: string) =>
    apiFetch<StudentAttemptSummary[]>(`/api/v1/exams/${examId}/attempts/me`, {
      token,
    }),

  /** My own attempt review: answers, verdicts, and the key when allowed. */
  getAttemptReview: (token: string, examId: string, attemptId: string) =>
    apiFetch<AttemptReview>(
      `/api/v1/exams/${examId}/attempts/${attemptId}/review`,
      { token },
    ),

  listExams: (token: string) =>
    apiFetch<ExamListResult>("/api/v1/exams?status=PUBLISHED", { token }),

  /** Teacher index: every status so filters and totals are honest. */
  listTeacherExams: (token: string) =>
    apiFetch<ExamListResult>("/api/v1/exams", { token }),

  getNextLesson: (token: string, lessonId: string) =>
    apiFetch<NextLessonRef | null>(
      `/api/v1/progression/lessons/${lessonId}/next`,
      { token },
    ),

  getStudentLesson: (token: string, lessonId: string) =>
    apiFetch<StudentLesson>(`/api/v1/student/lessons/${lessonId}`, { token }),

  /**
   * Save where the student stopped watching. The server clamps the position
   * to the lesson length and keeps watchedSeconds monotonic.
   */
  updateLessonProgress: (
    token: string,
    lessonId: string,
    input: { positionSeconds: number; watchedSeconds?: number },
  ) =>
    apiFetch<LessonProgress>(`/api/v1/student/lessons/${lessonId}/progress`, {
      token,
      method: "PATCH",
      body: input,
    }),

  completeLesson: (token: string, lessonId: string) =>
    apiFetch<LessonProgress>(`/api/v1/student/lessons/${lessonId}/complete`, {
      token,
      method: "POST",
      body: {},
    }),

  getTeacherExam: (token: string, examId: string) =>
    apiFetch<TeacherExamDetail>(`/api/v1/exams/${examId}?questions=true`, {
      token,
    }),

  getGradingQueue: (
    token: string,
    examId: string,
    status?: string,
    limit?: number,
  ) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (limit) params.set("limit", String(limit));
    const query = params.toString();
    return apiFetch<GradingQueueResult>(
      `/api/v1/exams/${examId}/attempts/grading${query ? `?${query}` : ""}`,
      { token },
    );
  },

  gradeAttempt: (
    token: string,
    attemptId: string,
    input: { score: number; feedback?: string },
  ) =>
    apiFetch<GradeAttemptResult>(`/api/v1/exams/attempts/${attemptId}/grade`, {
      token,
      method: "POST",
      body: input,
    }),

  getMyEnrollments: (token: string) =>
    apiFetch<EnrollmentItem[]>("/api/v1/enrollments/me", { token }),

  listAssignments: (token: string) =>
    apiFetch<AssignmentListResult>("/api/v1/assignments", { token }),

  getProfile: (token: string) =>
    apiFetch<UserProfile>("/api/users/me", { token }),

  listSessions: (token: string) =>
    apiFetch<AuthSessionSummary[]>("/api/auth/sessions", { token }),

  logoutAll: (token: string) =>
    apiFetch<{ message: string }>("/api/auth/logout-all", {
      token,
      method: "POST",
    }),

  listOrders: (token: string) =>
    apiFetch<OrderListResult>("/api/payments/orders", { token }),

  listVouchers: (token: string) =>
    apiFetch<VoucherListResult>("/api/payments/vouchers", { token }),

  createVoucher: (token: string, input: CreateVoucherInput) =>
    apiFetch<CreateVoucherResult>("/api/payments/vouchers", {
      token,
      method: "POST",
      body: input,
    }),

  createVoucherBatch: (token: string, input: CreateVoucherBatchInput) =>
    apiFetch<CreateVoucherBatchResult>("/api/payments/vouchers/batches", {
      token,
      method: "POST",
      body: input,
    }),

  disableVoucher: (token: string, voucherId: string) =>
    apiFetch<{ voucher: VoucherRecord }>(
      `/api/payments/vouchers/${encodeURIComponent(voucherId)}/disable`,
      { token, method: "PUT" },
    ),

  getFinanceOverview: (token: string, period?: string) =>
    apiFetch<FinanceOverview>(
      `/api/v1/teacher/finance/overview${period ? `?period=${encodeURIComponent(period)}` : ""}`,
      { token },
    ),

  getFinanceTransactions: (
    token: string,
    query: FinanceTransactionsQuery = {},
  ) => {
    const params = new URLSearchParams();
    if (query.period) params.set("period", query.period);
    if (query.state && query.state !== "all") params.set("state", query.state);
    if (query.courseId) params.set("courseId", query.courseId);
    if (query.q) params.set("q", query.q);
    if (query.minMinor) params.set("minMinor", query.minMinor);
    if (query.maxMinor) params.set("maxMinor", query.maxMinor);
    if (query.cursor) params.set("cursor", query.cursor);
    if (query.limit) params.set("limit", String(query.limit));
    const suffix = params.toString();
    return apiFetch<FinanceTransactionsPage>(
      `/api/v1/teacher/finance/transactions${suffix ? `?${suffix}` : ""}`,
      { token },
    );
  },

  getFinanceTransactionDetail: (token: string, entryId: string) =>
    apiFetch<FinanceTransactionDetail>(
      `/api/v1/teacher/finance/transactions/${encodeURIComponent(entryId)}`,
      { token },
    ),

  getFinanceTrend: (token: string, months = 6) =>
    apiFetch<FinanceTrend>(`/api/v1/teacher/finance/trend?months=${months}`, {
      token,
    }),

  getFinanceBreakdown: (token: string, period?: string) =>
    apiFetch<FinanceCourseBreakdown>(
      `/api/v1/teacher/finance/breakdown${period ? `?period=${encodeURIComponent(period)}` : ""}`,
      { token },
    ),

  createOrder: (token: string, input: CreateOrderInput) =>
    apiFetch<CreateOrderResult>("/api/payments/orders", {
      token,
      method: "POST",
      body: input,
    }),

  createPaymentIntent: (token: string, input: CreatePaymentIntentInput) =>
    apiFetch<CreatePaymentIntentResult>("/api/payments/intents", {
      token,
      method: "POST",
      body: input,
    }),

  getCurrentTenant: (token: string) =>
    apiFetch<CurrentTenant>("/api/tenants/current", { token }),

  createCourse: (token: string, input: CreateCourseInput) =>
    apiFetch<CreatedCourse>("/api/v1/teacher/courses", {
      token,
      method: "POST",
      body: input,
    }),

  listTeacherCourses: (token: string) =>
    apiFetch<TeacherCourse[]>("/api/v1/teacher/courses", { token }),

  getTeacherCourse: (token: string, courseId: string) =>
    apiFetch<TeacherCourse>(`/api/v1/teacher/courses/${courseId}`, { token }),

  updateTeacherCourse: (
    token: string,
    courseId: string,
    input: Partial<CreateCourseInput>,
  ) =>
    apiFetch<TeacherCourse>(`/api/v1/teacher/courses/${courseId}`, {
      token,
      method: "PATCH",
      body: input,
    }),

  publishCourse: (token: string, courseId: string) =>
    apiFetch<TeacherCourse>(`/api/v1/teacher/courses/${courseId}/publish`, {
      token,
      method: "POST",
      body: {},
    }),

  unpublishCourse: (token: string, courseId: string) =>
    apiFetch<TeacherCourse>(`/api/v1/teacher/courses/${courseId}/unpublish`, {
      token,
      method: "POST",
      body: {},
    }),

  /** Real certificate issuance (phase 2): persisted, tenant-scoped, code-backed. */
  createTeacherCertificate: (
    token: string,
    courseId: string,
    input: {
      studentUserId?: string | null;
      studentName: string;
      subject: string;
      performanceLevel: string;
      courseLevel: string;
    },
  ) =>
    apiFetch<{ certificate: CertificateRecord }>(
      `/api/v1/teacher/certificates/${courseId}`,
      { token, method: "POST", body: input },
    ),

  listTeacherCertificates: (token: string, courseId?: string) =>
    apiFetch<{ certificates: CertificateRecord[] }>(
      `/api/v1/teacher/certificates${
        courseId ? `?courseId=${encodeURIComponent(courseId)}` : ""
      }`,
      { token },
    ),

  revokeTeacherCertificate: (token: string, certificateId: string) =>
    apiFetch<{ certificate: CertificateRecord }>(
      `/api/v1/teacher/certificates/${certificateId}/revoke`,
      { token, method: "POST", body: {} },
    ),

  /** Certificates explicitly linked to the signed-in student account. */
  listMyCertificates: (token: string) =>
    apiFetch<{ certificates: CertificateRecord[] }>(
      `/api/v1/certificates/mine`,
      { token },
    ),

  /** My own in-platform notifications (bell + the notifications page). */
  listNotifications: (
    token: string,
    options?: {
      unread?: boolean;
      limit?: number;
      type?: NotificationTypeValue | "";
      read?: "unread" | "read";
      cursor?: string;
    },
  ) => {
    const params = new URLSearchParams();
    if (options?.unread) params.set("unread", "true");
    if (options?.limit) params.set("limit", String(options.limit));
    if (options?.type) params.set("type", options.type);
    if (options?.read) params.set("read", options.read);
    if (options?.cursor) params.set("cursor", options.cursor);
    const query = params.toString();
    return apiFetch<NotificationListResult>(
      `/api/v1/notifications${query ? `?${query}` : ""}`,
      { token },
    );
  },

  markNotificationRead: (token: string, notificationId: string) =>
    apiFetch<{ notification: NotificationRecord }>(
      `/api/v1/notifications/${notificationId}/read`,
      { token, method: "POST", body: {} },
    ),

  markAllNotificationsRead: (token: string) =>
    apiFetch<{ updated: number }>(`/api/v1/notifications/read-all`, {
      token,
      method: "POST",
      body: {},
    }),

  listSections: (token: string, courseId: string) =>
    apiFetch<TeacherSection[]>(`/api/v1/teacher/courses/${courseId}/sections`, {
      token,
    }),

  createSection: (
    token: string,
    courseId: string,
    input: { title: string; orderIndex?: number },
  ) =>
    apiFetch<TeacherSection>(`/api/v1/teacher/courses/${courseId}/sections`, {
      token,
      method: "POST",
      body: input,
    }),

  createLesson: (
    token: string,
    sectionId: string,
    input: {
      title: string;
      type: string;
      description?: string;
      orderIndex?: number;
    },
  ) =>
    apiFetch<TeacherLessonDetail>(
      `/api/v1/teacher/sections/${sectionId}/lessons`,
      { token, method: "POST", body: input },
    ),

  getTeacherLesson: (token: string, lessonId: string) =>
    apiFetch<TeacherLessonDetail>(`/api/v1/teacher/lessons/${lessonId}`, {
      token,
    }),

  updateTeacherLesson: (
    token: string,
    lessonId: string,
    input: {
      title?: string;
      description?: string;
      lockStatus?: string;
      unlockType?: string;
      unlockTargetId?: string | null;
      assignmentPassingScore?: number | null;
      examPassingScore?: number | null;
    },
  ) =>
    apiFetch<TeacherLessonDetail>(`/api/v1/teacher/lessons/${lessonId}`, {
      token,
      method: "PATCH",
      body: input,
    }),

  reorderLessons: async (
    token: string,
    sectionId: string,
    items: Array<{ id: string; position: number }>,
  ) => {
    // Existing backend has a reorder endpoint, but TEACHER lacks `reorder`
    // permission. Use `lesson:update` on each row instead; serialized so two
    // writes cannot race on the same section order.
    for (const item of items) {
      await apiFetch<TeacherSectionLesson>(
        `/api/v1/teacher/lessons/${item.id}`,
        {
          token,
          method: "PATCH",
          body: { orderIndex: item.position },
        },
      );
    }
    return [];
  },

  publishLesson: (token: string, lessonId: string) =>
    apiFetch<TeacherLessonDetail>(
      `/api/v1/teacher/lessons/${lessonId}/publish`,
      { token, method: "POST", body: {} },
    ),

  unpublishLesson: (token: string, lessonId: string) =>
    apiFetch<TeacherLessonDetail>(
      `/api/v1/teacher/lessons/${lessonId}/unpublish`,
      { token, method: "POST", body: {} },
    ),

  deleteLesson: (token: string, lessonId: string) =>
    apiFetch<null>(`/api/v1/teacher/lessons/${lessonId}`, {
      token,
      method: "DELETE",
    }),

  getCourseStructureBySlug: (slug: string) =>
    apiFetch<CourseStructure>(`/api/v1/public/courses/${slug}/structure`),

  /** Cross-tenant public catalog for /courses. */
  getPublicCatalog: () => apiFetch<PublicCatalog>(`/api/v1/public/catalog`),

  listPublicCourses: (search?: string) =>
    apiFetch<PublicCourseCard[]>(
      `/api/v1/public/courses${search ? `?search=${encodeURIComponent(search)}` : ""}`,
    ),

  getStudentCourseStructure: (token: string, courseId: string) =>
    apiFetch<CourseStructure>(`/api/v1/student/courses/${courseId}/structure`, {
      token,
    }),

  enrollCourse: (token: string, courseId: string) =>
    apiFetch<{ id: string; status: string }>(
      `/api/v1/enrollments/courses/${courseId}/enroll`,
      { token, method: "POST", body: {} },
    ),

  getStudentAssignmentView: (token: string, assignmentId: string) =>
    apiFetch<StudentAssignmentView>(
      `/api/v1/assignments/${assignmentId}/view`,
      { token },
    ),

  startAssignment: (
    token: string,
    assignmentId: string,
    lessonId: string,
    idempotencyKey: string = newIdempotencyKey(),
  ) =>
    apiFetch<EnterAssignmentResult>(
      `/api/v1/assignments/${assignmentId}/enter`,
      { token, method: "POST", body: { lessonId }, idempotencyKey },
    ),

  getAssignmentTimer: (token: string, assignmentId: string) =>
    apiFetch<AssignmentTimer>(`/api/v1/assignments/${assignmentId}/timer`, {
      token,
    }),

  submitAssignment: (
    token: string,
    assignmentId: string,
    content: string,
    idempotencyKey: string = newIdempotencyKey(),
  ) =>
    apiFetch<SubmitAssignmentResult>(
      `/api/v1/assignments/${assignmentId}/submit`,
      {
        token,
        method: "POST",
        body: { content, idempotencyKey },
        idempotencyKey,
      },
    ),

  getMySubmissions: (token: string, assignmentId: string) =>
    apiFetch<AssignmentSubmissionSummary[]>(
      `/api/v1/assignments/${assignmentId}/submissions/me`,
      { token },
    ),

  getAssignment: (token: string, assignmentId: string) =>
    apiFetch<AssignmentDetail>(`/api/v1/assignments/${assignmentId}`, {
      token,
    }),

  getSubmissionQueue: (
    token: string,
    assignmentId: string,
    status?: string,
    limit?: number,
  ) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (limit) params.set("limit", String(limit));
    const query = params.toString();
    return apiFetch<SubmissionQueueResult>(
      `/api/v1/assignments/${assignmentId}/submissions${query ? `?${query}` : ""}`,
      { token },
    );
  },

  gradeSubmission: (
    token: string,
    submissionId: string,
    input: { score: number; feedback?: string },
  ) =>
    apiFetch<GradeSubmissionResult>(
      `/api/v1/assignments/submissions/${submissionId}/grade`,
      { token, method: "POST", body: input },
    ),

  evaluateWithAI: (
    token: string,
    assignmentId: string,
    input: {
      answer: string;
      question?: string;
      grading: {
        reference_answer: string;
        max_score: number;
        rubric_version: string;
        criteria: { id: string; description: string; max_score: number }[];
      };
      sourceIds?: string[];
      branches?: string[];
    },
  ) =>
    apiFetch<{ success: boolean; data: AiEvaluation; message: string }>(
      `/api/v1/assignments/${assignmentId}/evaluate-ai`,
      { token, method: "POST", body: input },
    ),

  getSanadStatus: (token: string) =>
    apiFetch<SanadServiceStatus>("/api/v1/sanad/status", { token }),

  getSanadLibrary: (token: string) =>
    apiFetch<SanadLibrary>("/api/v1/sanad/library", { token }),

  ingestSanadMaterial: (
    token: string,
    input: {
      kind: Exclude<SanadMaterialKind, "STUDENT_WORK">;
      title: string;
      text: string;
      branch?: string;
      courseId?: string;
      lessonId?: string;
    },
  ) =>
    apiFetch<SanadMaterial>("/api/v1/sanad/ingest", {
      token,
      method: "POST",
      body: input,
    }),

  listSanadMaterials: (token: string) =>
    apiFetch<SanadMaterialsResult>("/api/v1/sanad/materials", { token }),

  archiveSanadMaterial: (token: string, id: string) =>
    apiFetch<SanadMaterial>(`/api/v1/sanad/materials/${id}/archive`, {
      token,
      method: "POST",
    }),

  syncSanadCourse: (token: string, courseId: string) =>
    apiFetch<SanadCourseSyncResult>(`/api/v1/sanad/courses/${courseId}/sync`, {
      token,
      method: "POST",
    }),

  askSanadEvidence: (
    token: string,
    input: {
      question: string;
      branch?: string;
      topK?: number;
      signal?: AbortSignal;
    },
  ) =>
    apiFetch<SanadEvidenceResult>("/api/v1/sanad/ask", {
      token,
      method: "POST",
      body: {
        question: input.question,
        branch: input.branch,
        topK: input.topK,
      },
      signal: input.signal,
    }),

  getStudentFile: (token: string, studentId: string) =>
    apiFetch<StudentFile>(`/api/users/${studentId}`, { token }),

  listStudents: (token: string) =>
    apiFetch<TeacherStudent[]>("/api/users/students", { token }),

  getTeacherAnalytics: (token: string, days = 30) =>
    apiFetch<TeacherAnalyticsOverview>(
      `/api/v1/teacher/analytics/overview?days=${days}`,
      { token },
    ),

  getStudentProgression: (token: string, courseId: string) =>
    apiFetch<CourseProgression>(`/api/v1/progression/courses/${courseId}`, {
      token,
    }),

  getCourseProgress: (token: string, courseId: string) =>
    apiFetch<CourseProgressSummary>(
      `/api/v1/student/courses/${courseId}/progress`,
      { token },
    ),

  createExam: (token: string, lessonId: string, input: CreateExamInput) =>
    apiFetch<CreatedExam>(`/api/v1/exams/lessons/${lessonId}/exams`, {
      token,
      method: "POST",
      body: input,
    }),

  updateExam: (token: string, examId: string, input: UpdateExamInput) =>
    apiFetch<CreatedExam>(`/api/v1/exams/${examId}`, {
      token,
      method: "PATCH",
      body: input,
    }),

  publishExam: (token: string, examId: string) =>
    apiFetch<CreatedExam>(`/api/v1/exams/${examId}/publish`, {
      token,
      method: "POST",
      body: {},
    }),

  addExamQuestion: (
    token: string,
    examId: string,
    input: CreateExamQuestionInput,
  ) =>
    apiFetch<CreatedExamQuestion>(`/api/v1/exams/${examId}/questions`, {
      token,
      method: "POST",
      body: input,
    }),

  createAssignment: (
    token: string,
    lessonId: string,
    input: CreateAssignmentInput,
  ) =>
    apiFetch<CreatedAssignment>(
      `/api/v1/assignments/lessons/${lessonId}/assignments`,
      { token, method: "POST", body: input },
    ),

  updateAssignment: (
    token: string,
    assignmentId: string,
    input: UpdateAssignmentInput,
  ) =>
    apiFetch<CreatedAssignment>(`/api/v1/assignments/${assignmentId}`, {
      token,
      method: "PATCH",
      body: input,
    }),

  publishAssignment: (token: string, assignmentId: string) =>
    apiFetch<CreatedAssignment>(`/api/v1/assignments/${assignmentId}/publish`, {
      token,
      method: "POST",
      body: {},
    }),

  attachYouTube: (token: string, input: AttachYouTubeInput) =>
    apiFetch<AttachedVideo>("/api/video/youtube", {
      token,
      method: "POST",
      body: input,
    }),
};
