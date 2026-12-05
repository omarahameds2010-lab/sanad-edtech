import { ApiError } from "./api";

export type AuthErrorLang = "ar" | "en";

const ARABIC_FALLBACK = "تعذر الاتصال بالخادم";

const CODE_MESSAGES: Record<string, { ar: string; en: string }> = {
  ORIGIN_REJECTED: {
    ar: "تم رفض مصدر الطلب. تأكد من استخدام الدومين الرسمي ثم أعد المحاولة.",
    en: "Request origin is not allowed. Use the official domain and try again.",
  },
  CSRF_REJECTED: {
    ar: "تم رفض الطلب لدواعٍ أمنية. أعد المحاولة من الصفحة الرسمية.",
    en: "Request rejected for security reasons. Try again from the official page.",
  },
  TENANT_NOT_FOUND: {
    ar: "لم يتم العثور على المساحة المطلوبة.",
    en: "Requested tenant space was not found.",
  },
  INVALID_CREDENTIALS: {
    ar: "بيانات الدخول غير صحيحة",
    en: "Invalid credentials",
  },
  ACCOUNT_DISABLED: {
    ar: "هذا الحساب معطّل. تواصل مع الدعم.",
    en: "This account is disabled. Contact support.",
  },
  USER_NOT_FOUND: {
    ar: "لم يتم العثور على هذا الحساب.",
    en: "Account not found.",
  },
  PASSWORD_INCORRECT: {
    ar: "كلمة المرور غير صحيحة.",
    en: "Password is incorrect.",
  },
  INVALID_PASSWORD: {
    ar: "كلمة المرور غير صحيحة.",
    en: "Password is incorrect.",
  },
  PASSWORD_RESET_INVALID: {
    ar: "رابط إعادة تعيين كلمة المرور غير صالح.",
    en: "Password reset link is invalid.",
  },
  PASSWORD_RESET_EXPIRED: {
    ar: "انتهت صلاحية رابط إعادة تعيين كلمة المرور.",
    en: "Password reset link has expired.",
  },
  TOKEN_EXPIRED: {
    ar: "انتهت صلاحية الجلسة. أعد الدخول.",
    en: "Session has expired. Please log in again.",
  },
  SESSION_EXPIRED: {
    ar: "انتهت صلاحية الجلسة. أعد الدخول.",
    en: "Session has expired. Please log in again.",
  },
  INVALID_TOKEN: {
    ar: "الجلسة غير صالحة. أعد الدخول.",
    en: "Invalid session. Please log in again.",
  },
  RATE_LIMIT_EXCEEDED: {
    ar: "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.",
    en: "Too many attempts. Wait a moment and try again.",
  },
  TOO_MANY_REQUESTS: {
    ar: "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.",
    en: "Too many attempts. Wait a moment and try again.",
  },
  DUPLICATE_PHONE: {
    ar: "هذا الرقم مسجل بالفعل — سجّل الدخول",
    en: "This number is already registered — log in",
  },
  PHONE_ALREADY_EXISTS: {
    ar: "هذا الرقم مسجل بالفعل — سجّل الدخول",
    en: "This number is already registered — log in",
  },
  DUPLICATE_USER: {
    ar: "هذا الحساب مسجل بالفعل — سجّل الدخول",
    en: "This account is already registered — log in",
  },
  VALIDATION_FAILED: {
    ar: "راجع البيانات المطلوبة",
    en: "Please review the required fields",
  },
};

const MESSAGE_PATTERNS: Array<{
  pattern: RegExp;
  ar: string;
  en: string;
}> = [
  {
    pattern:
      /request origin is not in the allowed list|not in the allowed list|origin.*not.*allowed|cors/i,
    ar: CODE_MESSAGES.ORIGIN_REJECTED.ar,
    en: CODE_MESSAGES.ORIGIN_REJECTED.en,
  },
  {
    pattern: /too many requests|rate limit/i,
    ar: CODE_MESSAGES.TOO_MANY_REQUESTS.ar,
    en: CODE_MESSAGES.TOO_MANY_REQUESTS.en,
  },
  {
    pattern: /account disabled|user disabled/i,
    ar: CODE_MESSAGES.ACCOUNT_DISABLED.ar,
    en: CODE_MESSAGES.ACCOUNT_DISABLED.en,
  },
  {
    pattern: /tenant not found/i,
    ar: CODE_MESSAGES.TENANT_NOT_FOUND.ar,
    en: CODE_MESSAGES.TENANT_NOT_FOUND.en,
  },
];

function hasAsciiLetters(value: string): boolean {
  return /[A-Za-z]/.test(value);
}

function rawMessage(err: ApiError): string {
  const message = err.message;
  return typeof message === "string" ? message : "";
}

/**
 * Convert backend auth errors into user-facing messages.
 *
 * In Arabic UI, raw English backend text is never shown; a known code is mapped
 * to Arabic and unknown technical messages fall back to an Arabic safe message.
 */
export function authErrorMessage(
  err: unknown,
  fallback: string,
  lang: AuthErrorLang = "ar",
): string {
  const safeFallback =
    fallback ||
    (lang === "ar" ? ARABIC_FALLBACK : "Could not reach the server");

  if (!(err instanceof ApiError)) return safeFallback;

  const code = (err.code ?? "").toUpperCase();
  const mappedByCode = CODE_MESSAGES[code];
  if (mappedByCode) return lang === "ar" ? mappedByCode.ar : mappedByCode.en;

  const message = rawMessage(err);
  for (const { pattern, ar, en } of MESSAGE_PATTERNS) {
    if (pattern.test(message)) return lang === "ar" ? ar : en;
  }

  if (err.status === 429) {
    return lang === "ar"
      ? CODE_MESSAGES.TOO_MANY_REQUESTS.ar
      : CODE_MESSAGES.TOO_MANY_REQUESTS.en;
  }
  if (err.status === 403 && code === "ORIGIN_REJECTED") {
    return lang === "ar"
      ? CODE_MESSAGES.ORIGIN_REJECTED.ar
      : CODE_MESSAGES.ORIGIN_REJECTED.en;
  }

  if (lang === "ar") {
    // Keep already-Arabic server text; never leak raw English technical messages.
    if (message && !hasAsciiLetters(message)) return message;
    return safeFallback;
  }

  return message || safeFallback;
}
