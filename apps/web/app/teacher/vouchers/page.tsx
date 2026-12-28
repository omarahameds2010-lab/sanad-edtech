"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useAuth } from "@/app/lib/auth";
import {
  api,
  type IssuedVoucher,
  type TeacherCourse,
  type VoucherRecord,
} from "@/app/lib/api";
import {
  VOUCHER_BATCH_LIMIT,
  VOUCHER_MAX_USES_LIMIT,
  buildVoucherCsv,
  expiryDateToIso,
  matchesVoucherStatusFilter,
  voucherCounts,
  voucherErrorMessage,
  voucherStatus,
  voucherStatusLabel,
  voucherValueLabel,
  type VoucherStatus,
  type VoucherStatusFilter,
} from "./lib/vouchers";
import styles from "./page.module.css";

const STATUS_FILTERS: Array<{ value: VoucherStatusFilter; label: string }> = [
  { value: "all", label: "الكل" },
  { value: "active", label: "نشطة" },
  { value: "finished", label: "منتهية" },
  { value: "disabled", label: "موقوفة" },
];

const DATE_FORMAT = new Intl.DateTimeFormat("ar-EG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function todayInputValue(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatCoursePrice(course: TeacherCourse | null): string {
  if (!course) return "";
  const value = Number(course.price ?? 0);
  if (!Number.isFinite(value) || value <= 0) return "مجاني حاليًا";
  return `${value.toFixed(2)} ${course.currency ?? "EGP"}`;
}

function formatDate(value: string | null): string {
  if (!value) return "بدون انتهاء";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return DATE_FORMAT.format(date);
}

export default function TeacherVouchersPage() {
  const { token } = useAuth();

  const [courses, setCourses] = useState<TeacherCourse[] | null>(null);
  const [vouchers, setVouchers] = useState<VoucherRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [courseId, setCourseId] = useState("");
  const [count, setCount] = useState("1");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresDate, setExpiresDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [issued, setIssued] = useState<IssuedVoucher[] | null>(null);
  const [issuedCourseTitle, setIssuedCourseTitle] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailedKey, setCopyFailedKey] = useState<string | null>(null);

  const [filterCourseId, setFilterCourseId] = useState("all");
  const [filterStatus, setFilterStatus] = useState<VoucherStatusFilter>("all");
  const [confirmDisableId, setConfirmDisableId] = useState<string | null>(null);
  const [disablingId, setDisablingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    setLoadError(null);
    setCourses(null);
    setVouchers(null);
    Promise.all([api.listTeacherCourses(token), api.listVouchers(token)])
      .then(([courseRows, voucherResult]) => {
        setCourses(courseRows);
        setVouchers(voucherResult.vouchers);
      })
      .catch((error) => setLoadError(voucherErrorMessage(error)));
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!courses || courses.length === 0) return;
    setCourseId((current) => {
      if (current && courses.some((course) => course.id === current)) {
        return current;
      }
      const published = courses.find((course) => course.status === "PUBLISHED");
      return (published ?? courses[0]).id;
    });
  }, [courses]);

  const selectedCourse = useMemo(
    () => courses?.find((course) => course.id === courseId) ?? null,
    [courses, courseId],
  );

  const courseTitleById = useMemo(() => {
    const titles: Record<string, string> = {};
    for (const course of courses ?? []) {
      titles[course.id] = course.title;
    }
    return titles;
  }, [courses]);

  const counts = useMemo(() => voucherCounts(vouchers ?? []), [vouchers]);

  const filteredVouchers = useMemo(() => {
    return (vouchers ?? []).filter((voucher) => {
      if (filterCourseId !== "all" && voucher.courseId !== filterCourseId) {
        return false;
      }
      return matchesVoucherStatusFilter(voucher, filterStatus);
    });
  }, [vouchers, filterCourseId, filterStatus]);

  const courseTitleOf = useCallback(
    (voucher: VoucherRecord) =>
      voucher.courseId
        ? (courseTitleById[voucher.courseId] ?? "كورس غير معروف")
        : "غير مرتبط بكورس",
    [courseTitleById],
  );

  async function copyText(text: string, key: string) {
    setCopyFailedKey(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(
        () => setCopiedKey((current) => (current === key ? null : current)),
        2000,
      );
    } catch {
      setCopiedKey(null);
      setCopyFailedKey(key);
    }
  }

  function downloadCsv() {
    if (!issued || issued.length === 0) return;
    const csv = buildVoucherCsv(issued, courseTitleById);
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sanad-vouchers-${todayInputValue()}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !courseId) return;

    const parsedCount = Number(count);
    const parsedMaxUses = Number(maxUses);
    if (
      !Number.isInteger(parsedCount) ||
      parsedCount < 1 ||
      parsedCount > VOUCHER_BATCH_LIMIT
    ) {
      setFormError(
        `عدد الأكواد لازم يكون رقم صحيح من 1 لـ ${VOUCHER_BATCH_LIMIT}.`,
      );
      return;
    }
    if (
      !Number.isInteger(parsedMaxUses) ||
      parsedMaxUses < 1 ||
      parsedMaxUses > VOUCHER_MAX_USES_LIMIT
    ) {
      setFormError(
        `عدد مرات الاستخدام لازم يكون رقم صحيح من 1 لـ ${VOUCHER_MAX_USES_LIMIT}.`,
      );
      return;
    }

    let expiresAt: string | undefined;
    if (expiresDate) {
      expiresAt = expiryDateToIso(expiresDate);
      if (!expiresAt) {
        setFormError("تاريخ الانتهاء غير صحيح.");
        return;
      }
      if (new Date(expiresAt).getTime() <= Date.now()) {
        setFormError("تاريخ الانتهاء لازم يكون النهارده أو بعده.");
        return;
      }
    }

    setSubmitting(true);
    setFormError(null);
    setActionError(null);
    try {
      const result = await api.createVoucherBatch(token, {
        courseId,
        count: parsedCount,
        maxUses: parsedMaxUses,
        expiresAt,
      });
      setIssued(result.vouchers);
      setIssuedCourseTitle(selectedCourse?.title ?? "الكورس المختار");
      setVouchers((current) => [
        ...result.vouchers.map((item) => item.voucher),
        ...(current ?? []),
      ]);
      setConfirmDisableId(null);
      setCopiedKey(null);
      setCopyFailedKey(null);
    } catch (error) {
      setFormError(voucherErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDisable(voucherId: string) {
    if (!token) return;
    setDisablingId(voucherId);
    setActionError(null);
    try {
      const result = await api.disableVoucher(token, voucherId);
      setVouchers((current) =>
        current
          ? current.map((voucher) =>
              voucher.id === voucherId ? result.voucher : voucher,
            )
          : current,
      );
      setConfirmDisableId(null);
    } catch (error) {
      setActionError(voucherErrorMessage(error));
    } finally {
      setDisablingId(null);
    }
  }

  if (!token) {
    return (
      <section className="tx-shell">
        <div className="tx-state">
          <h2 className="tx-state-title">سجّل الدخول أولًا</h2>
          <p className="tx-state-body">
            عشان تنشئ أكواد تفعيل لطلابك، محتاج تكون مسجل دخول بحساب مدرس.
          </p>
          <Link className="tx-cta tx-cta-outline" href="/login">
            تسجيل الدخول
          </Link>
        </div>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="tx-shell">
        <div className="tx-state">
          <h2 className="tx-state-title">تعذر تحميل البيانات</h2>
          <p className="tx-state-body">{loadError}</p>
          <button type="button" className="tx-cta" onClick={load}>
            حاول تاني
          </button>
        </div>
      </section>
    );
  }

  if (courses === null || vouchers === null) {
    return (
      <section className="tx-shell" aria-busy="true" aria-live="polite">
        <header className="tx-head">
          <div>
            <span className="tx-eyebrow">
              <span className="tx-eyebrow-dot" aria-hidden />
              أكواد التفعيل
            </span>
            <h1 className="tx-title">أكواد التفعيل</h1>
            <p className="tx-sub">بنجهّز كورساتك وأكوادك…</p>
          </div>
        </header>
        <div className={styles.skeleton} aria-hidden>
          <span className="tx-skeleton-line" />
          <span className="tx-skeleton-line" />
          <span className="tx-skeleton-line" />
        </div>
      </section>
    );
  }

  if (courses.length === 0) {
    return (
      <section className="tx-shell">
        <div className="tx-state">
          <h2 className="tx-state-title">محتاج كورس الأول</h2>
          <p className="tx-state-body">
            أكواد التفعيل بترتبط بكورس معيّن عشان تفتحه للطالب بالكامل. أضف
            كورسك الأول وبعدها ارجع هنا.
          </p>
          <Link className="tx-cta" href="/teacher/courses/new">
            إنشاء كورس
          </Link>
        </div>
      </section>
    );
  }

  const badgeClassFor = (status: VoucherStatus): string => {
    if (status === "active") return styles.badgeActive;
    if (status === "disabled") return styles.badgeDisabled;
    return styles.badgeFinished;
  };

  const today = todayInputValue();
  const formButtonLabel = submitting
    ? "جارٍ إنشاء الأكواد…"
    : count.trim() === "1"
      ? "إنشاء كود"
      : count.trim()
        ? `إنشاء ${count.trim()} أكواد`
        : "إنشاء أكواد";

  return (
    <section className="tx-shell">
      <header className="tx-head">
        <div>
          <span className="tx-eyebrow">
            <span className="tx-eyebrow-dot" aria-hidden />
            أكواد التفعيل
          </span>
          <h1 className="tx-title">أكواد التفعيل</h1>
          <p className="tx-sub">
            أنشئ كودًا أو مجموعة أكواد تفتح الكورس بالكامل. الطالب يكتب الكود في
            صفحة الكورس ويدخل فورًا من غير دفع إلكتروني.
          </p>
        </div>
      </header>

      <div className={styles.layout}>
        <form className={styles.card} onSubmit={handleSubmit} noValidate>
          <div>
            <h2 className={styles.cardTitle}>إنشاء أكواد جديدة</h2>
            <p className={styles.cardIntro}>
              الكود بيبقى بقيمة الكورس كاملة (خصم 100%) ويفتح كل محتواه للطالب
              اللي يستخدمه.
            </p>
          </div>

          <div className={styles.field}>
            <label htmlFor="voucher-course" className={styles.label}>
              الكورس
            </label>
            <select
              id="voucher-course"
              className={styles.select}
              value={courseId}
              onChange={(event) => setCourseId(event.target.value)}
              required
            >
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title} —{" "}
                  {course.status === "PUBLISHED" ? "منشور" : "غير منشور"}
                </option>
              ))}
            </select>
            {selectedCourse && (
              <p className={styles.hint}>
                قيمة الكورس:{" "}
                <strong>{formatCoursePrice(selectedCourse)}</strong> — الكود
                يفتح الكورس بالكامل.
              </p>
            )}
          </div>

          <div className={styles.formRow}>
            <div className={styles.field}>
              <label htmlFor="voucher-count" className={styles.label}>
                عدد الأكواد
              </label>
              <input
                id="voucher-count"
                className={`${styles.input} ${styles.numberInput}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={VOUCHER_BATCH_LIMIT}
                step={1}
                value={count}
                onChange={(event) => setCount(event.target.value)}
                dir="ltr"
                required
              />
              <p className={styles.hint}>
                كل كود بيتولد لوحده. اختار عدد الطلاب لو عايز كود لكل طالب.
              </p>
            </div>

            <div className={styles.field}>
              <label htmlFor="voucher-max-uses" className={styles.label}>
                استخدامات كل كود
              </label>
              <input
                id="voucher-max-uses"
                className={`${styles.input} ${styles.numberInput}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={VOUCHER_MAX_USES_LIMIT}
                step={1}
                value={maxUses}
                onChange={(event) => setMaxUses(event.target.value)}
                dir="ltr"
                required
              />
              <p className={styles.hint}>
                1 = كود لطالب واحد فقط. أكبر = كود مشترك لعدد من الطلاب.
              </p>
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="voucher-expiry" className={styles.label}>
              تاريخ الانتهاء (اختياري)
            </label>
            <input
              id="voucher-expiry"
              className={styles.input}
              type="date"
              min={today}
              value={expiresDate}
              onChange={(event) => setExpiresDate(event.target.value)}
              dir="ltr"
            />
            <p className={styles.hint}>
              الكود يفضل شغال لآخر اليوم المختار. سيبه فاضي للكود الدائم.
            </p>
          </div>

          {formError && (
            <p className={styles.error} role="alert">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={submitting || !courseId}
          >
            {formButtonLabel}
          </button>
        </form>

        <aside className={styles.side}>
          {issued && issued.length > 0 ? (
            <section className={styles.result} aria-live="polite">
              <span className={styles.resultBadge}>تم الإنشاء</span>
              <h2 className={styles.resultTitle}>
                أكواد كورس «<bdi>{issuedCourseTitle}</bdi>»
              </h2>
              <p className={styles.warning}>
                انسخ الأكواد دي واحفظها الآن — الكود مش بيتخزن كنص في السيرفر
                ومش هيظهر تاني بعد كده.
              </p>

              <ul className={styles.issuedList}>
                {issued.map((item) => (
                  <li key={item.voucher.id} className={styles.issuedRow}>
                    <code className={styles.issuedCode} dir="ltr">
                      {item.code}
                    </code>
                    <button
                      type="button"
                      className={styles.copyBtn}
                      onClick={() => copyText(item.code, item.code)}
                      aria-label={`نسخ الكود ${item.code}`}
                    >
                      {copiedKey === item.code ? "تم النسخ ✓" : "نسخ"}
                    </button>
                  </li>
                ))}
              </ul>

              {copyFailedKey && (
                <p className={styles.error} role="alert">
                  تعذر النسخ — انسخ الكود يدويًا.
                </p>
              )}

              <div className={styles.resultActions}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() =>
                    copyText(issued.map((item) => item.code).join("\n"), "all")
                  }
                >
                  {copiedKey === "all" ? "تم نسخ الكل ✓" : "نسخ كل الأكواد"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={downloadCsv}
                >
                  تحميل CSV
                </button>
              </div>
            </section>
          ) : (
            <section className={styles.sideNote}>
              <h2 className={styles.sideNoteTitle}>
                إزاي الطالب يستخدم الكود؟
              </h2>
              <ol className={styles.sideNoteList}>
                <li>افتح صفحة الكورس المدفوع واضغط «عندك كود تفعيل؟».</li>
                <li>الطالب يكتب الكود ويضغط «تفعيل الكورس».</li>
                <li>الكورس يفتح بالكامل فورًا ويظهر في كورسات الطالب.</li>
                <li>
                  الكود يظهر لك مرة واحدة وقت الإنشاء؛ انسخه أو حمّل ملف CSV قبل
                  ما تقفل الصفحة.
                </li>
              </ol>
            </section>
          )}
        </aside>
      </div>

      <section
        className={styles.history}
        aria-labelledby="voucher-history-title"
      >
        <div className={styles.historyHead}>
          <div>
            <h2 id="voucher-history-title" className={styles.historyTitle}>
              الأكواد المُنشأة
            </h2>
            <p className={styles.historySub}>
              {counts.total} كود — {counts.active} نشط، {counts.finished} منتهي
              أو مستخدم بالكامل، {counts.disabled} موقوف
            </p>
          </div>
          <span className={styles.historyCount}>{counts.total} كود</span>
        </div>

        <div className={styles.filters}>
          <div className={styles.filterField}>
            <label htmlFor="voucher-filter-course" className={styles.label}>
              تصفية بالكورس
            </label>
            <select
              id="voucher-filter-course"
              className={styles.select}
              value={filterCourseId}
              onChange={(event) => setFilterCourseId(event.target.value)}
            >
              <option value="all">كل الكورسات</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>

          <div
            className={styles.filterPills}
            role="group"
            aria-label="تصفية بالحالة"
          >
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                className={styles.filterPill}
                data-active={filterStatus === filter.value ? "true" : "false"}
                aria-pressed={filterStatus === filter.value}
                onClick={() => setFilterStatus(filter.value)}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {actionError && (
          <p className={styles.error} role="alert">
            {actionError}
          </p>
        )}

        {filteredVouchers.length === 0 ? (
          <div className={styles.empty}>
            {vouchers.length === 0
              ? "لسه مفيش أكواد. أنشئ أول كود من الفورم فوق."
              : "مفيش أكواد مطابقة للفلتر."}
          </div>
        ) : (
          <div className={styles.list}>
            {filteredVouchers.map((voucher) => {
              const status = voucherStatus(voucher);
              const isConfirming = confirmDisableId === voucher.id;
              const isDisabling = disablingId === voucher.id;
              return (
                <article key={voucher.id} className={styles.voucherRow}>
                  <div className={styles.voucherMain}>
                    <div className={styles.rowTop}>
                      <h3 className={styles.rowTitle}>
                        <bdi>{courseTitleOf(voucher)}</bdi>
                      </h3>
                      <span
                        className={`${styles.badge} ${badgeClassFor(status)}`}
                      >
                        {voucherStatusLabel(status)}
                      </span>
                    </div>
                    <div className={styles.rowMeta}>
                      <span>{voucherValueLabel(voucher)}</span>
                      <span>
                        الاستخدام:{" "}
                        <bdi dir="ltr">
                          {voucher.usedCount} / {voucher.maxUses}
                        </bdi>
                      </span>
                      <span>الانتهاء: {formatDate(voucher.expiresAt)}</span>
                      <span>أُنشئ: {formatDate(voucher.createdAt)}</span>
                    </div>
                  </div>

                  <div className={styles.rowActions}>
                    {voucher.disabledAt ? (
                      <span className={styles.rowNote}>الكود موقوف</span>
                    ) : isConfirming ? (
                      <>
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={isDisabling}
                          onClick={() => handleDisable(voucher.id)}
                        >
                          {isDisabling ? "جارٍ الإيقاف…" : "تأكيد الإيقاف"}
                        </button>
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          disabled={isDisabling}
                          onClick={() => setConfirmDisableId(null)}
                        >
                          رجوع
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        onClick={() => setConfirmDisableId(voucher.id)}
                      >
                        إيقاف الكود
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
