"use client";

import { useCallback, useEffect, useState } from "react";
import {
  api,
  ApiError,
  type SanadMaterialKind,
  type SanadMaterialsResult,
  type TeacherCourse,
} from "@/app/lib/api";
import {
  materialKindLabel,
  materialStatusLabel,
  materialStatusTone,
} from "./sanad-console-utils";

type IngestKind = Exclude<SanadMaterialKind, "STUDENT_WORK">;

const INGEST_KINDS: Array<{ id: IngestKind; label: string }> = [
  { id: "LESSON", label: "درس" },
  { id: "ASSIGNMENT", label: "واجب" },
  { id: "EXAM", label: "اختبار" },
  { id: "VIDEO", label: "فيديو شرح" },
];

const MAX_TEXT = 200_000;

/**
 * «مكتبة مساحتي» — the teacher's own content inside SANAD.
 *
 * A teacher pastes a lesson, assignment, exam, or video transcript; the LMS
 * ingests it into SANAD and indexes it for their whole space. Students only
 * see what the server lets them see (shared content + their own graded work).
 */
export default function SanadLibraryPanel({
  token,
  canIngest,
}: {
  token: string | null;
  canIngest: boolean;
}) {
  const [data, setData] = useState<SanadMaterialsResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const [kind, setKind] = useState<IngestKind>("LESSON");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [courses, setCourses] = useState<TeacherCourse[]>([]);
  const [syncCourseId, setSyncCourseId] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setData(await api.listSanadMaterials(token));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "تعذر تحميل مواد سند");
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  // Course sync: the teacher picks one of their PUBLISHED courses and the API
  // reads its published lessons/assignments/exams from the LMS database. The
  // list is fetched only when the panel is open, so the console stays light.
  useEffect(() => {
    if (!token || !canIngest || !open) return;
    let cancelled = false;
    setCoursesLoading(true);
    api
      .listTeacherCourses(token)
      .then((rows) => {
        if (cancelled) return;
        const published = rows.filter(
          (course) => course.status === "PUBLISHED",
        );
        setCourses(published);
        setCoursesError(null);
        setSyncCourseId((current) => current || published[0]?.id || "");
      })
      .catch((e) => {
        if (cancelled) return;
        setCoursesError(
          e instanceof ApiError ? e.message : "تعذر تحميل كورساتك",
        );
      })
      .finally(() => {
        if (!cancelled) setCoursesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, canIngest, open]);

  async function syncCourse() {
    if (!token || !syncCourseId || syncing) return;
    setSyncing(true);
    setFormError(null);
    setNotice(null);
    try {
      const res = await api.syncSanadCourse(token, syncCourseId);
      await load();
      if (res.ingested === 0 && res.failed === 0) {
        setNotice(
          `لا توجد مواد منشورة قابلة للاستيراد في «${res.courseTitle}».`,
        );
        return;
      }
      const parts = [`${res.ingested} مادة`];
      if (res.chunks) parts.push(`${res.chunks} مقطعًا`);
      if (res.skipped) parts.push(`${res.skipped} غير منشورة تم تجاوزها`);
      if (res.failed) parts.push(`${res.failed} فشلت`);
      setNotice(`تمت مزامنة «${res.courseTitle}»: ${parts.join(" · ")}.`);
    } catch (e) {
      setFormError(
        e instanceof ApiError
          ? e.status === 503
            ? "خدمة سند غير متاحة الآن؛ راجع القائمة، فقد تكون بعض المواد دخلت بالفعل."
            : e.message
          : "تعذرت مزامنة مواد الكورس.",
      );
    } finally {
      setSyncing(false);
    }
  }

  async function submit() {
    if (!token || busy) return;
    const cleanTitle = title.trim();
    const cleanText = text.trim();
    if (!cleanTitle || !cleanText) {
      setFormError("العنوان والنص مطلوبان.");
      return;
    }
    if (cleanText.length > MAX_TEXT) {
      setFormError("النص أطول من الحد المسموح (200 ألف حرف).");
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      const material = await api.ingestSanadMaterial(token, {
        kind,
        title: cleanTitle,
        text: cleanText,
      });
      setData((current) =>
        current
          ? {
              materials: [material, ...current.materials],
              total: current.total + 1,
              totalChunks: current.totalChunks + material.chunks,
            }
          : current,
      );
      setTitle("");
      setText("");
      setNotice(
        `تمت إضافة «${material.title}» وإدخال ${material.chunks} مقطعًا في سند.`,
      );
    } catch (e) {
      setFormError(
        e instanceof ApiError
          ? e.status === 503
            ? "خدمة سند غير متاحة الآن؛ لم يتم إدخال المادة."
            : e.message
          : "تعذر إدخال المادة في سند.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function archive(id: string) {
    if (!token) return;
    try {
      const updated = await api.archiveSanadMaterial(token, id);
      setData((current) =>
        current
          ? {
              ...current,
              materials: current.materials.map((m) =>
                m.id === id ? updated : m,
              ),
              total: Math.max(0, current.total - 1),
              totalChunks: Math.max(0, current.totalChunks - updated.chunks),
            }
          : current,
      );
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "تعذر أرشفة المادة");
    }
  }

  return (
    <section className="sn sn-library" aria-label="مكتبة سند">
      <header className="sn-library-head">
        <button
          type="button"
          className="sn-library-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="sn-mark sn-mark--sm" aria-hidden>
            مكتبة
          </span>
          <span className="sn-library-copy">
            <strong>
              {canIngest ? "مكتبة مساحتي" : "مواد مساحتي في سند"}
              {data ? ` · ${data.total}` : ""}
            </strong>
            <small>
              {canIngest
                ? "استورد مواد كورساتك المنشورة، أو أضف نصًا مباشرة"
                : "مواد معلمك وإجاباتك المصححة فقط — لا شيء من زملائك"}
            </small>
          </span>
          {data ? (
            <span className="sn-library-meta">
              {data.totalChunks} مقطعًا مُفهرسًا
            </span>
          ) : null}
          <span className="sn-drawer-chevron" aria-hidden>
            {open ? "▴" : "▾"}
          </span>
        </button>
      </header>

      {open ? (
        <div className="sn-library-body">
          {loadError ? (
            <p className="sn-error" role="alert">
              {loadError}
            </p>
          ) : null}

          {canIngest ? (
            <div className="sn-ingest sn-sync">
              <div className="sn-library-copy">
                <strong>استيراد من كورس منشور</strong>
                <small>
                  تُفهرس نصوص الدروس والواجبات وأسئلة الاختبار المنشورة،
                  وتظهر لطلاب مساحتك في البحث. لا تُرسل الإجابات أو الشروح.
                </small>
              </div>
              {coursesError ? (
                <p className="sn-error" role="alert">
                  {coursesError}
                </p>
              ) : coursesLoading ? (
                <p className="sn-idle">جارٍ تحميل كورساتك…</p>
              ) : courses.length > 0 ? (
                <div className="sn-ingest-row">
                  <select
                    className="sn-input sn-select"
                    value={syncCourseId}
                    onChange={(event) => setSyncCourseId(event.target.value)}
                    aria-label="الكورس المراد استيراده"
                  >
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="sn-submit"
                    onClick={() => void syncCourse()}
                    disabled={syncing || !syncCourseId}
                  >
                    {syncing ? (
                      <>
                        <span className="sn-spinner" aria-hidden /> جارٍ
                        الاستيراد…
                      </>
                    ) : (
                      "استورد المواد"
                    )}
                  </button>
                </div>
              ) : (
                <p className="sn-idle">
                  لا توجد كورسات منشورة بعد — انشر الكورس أولًا.
                </p>
              )}
            </div>
          ) : null}

          {canIngest ? (
            <form
              className="sn-ingest"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <div className="sn-ingest-row">
                <label className="sn-label" htmlFor="sn-kind">
                  النوع
                </label>
                <select
                  id="sn-kind"
                  className="sn-input sn-select"
                  value={kind}
                  onChange={(event) =>
                    setKind(event.target.value as IngestKind)
                  }
                >
                  {INGEST_KINDS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <label className="sn-label" htmlFor="sn-title">
                  العنوان
                </label>
                <input
                  id="sn-title"
                  className="sn-input"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="مثال: درس الحال والتمييز"
                  maxLength={200}
                />
              </div>
              <label className="sn-label" htmlFor="sn-text">
                النص (درس، نص واجب، ورقة اختبار، أو تفريغ فيديو)
              </label>
              <textarea
                id="sn-text"
                className="sn-input sn-textarea"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="الصق المحتوى هنا…"
                rows={6}
                dir="auto"
              />
              <div className="sn-ingest-foot">
                <span className="sn-ingest-count" aria-live="polite">
                  {text.length.toLocaleString("ar-EG")} / 200,000 حرف
                </span>
                <button
                  type="submit"
                  className="sn-submit"
                  disabled={busy || !title.trim() || !text.trim()}
                >
                  {busy ? (
                    <>
                      <span className="sn-spinner" aria-hidden /> جارٍ الإدخال…
                    </>
                  ) : (
                    "أضف إلى مكتبة سند"
                  )}
                </button>
              </div>
              {formError ? (
                <p className="sn-error" role="alert">
                  {formError}
                </p>
              ) : null}
              {notice ? (
                <p className="sn-notice" role="status">
                  {notice}
                </p>
              ) : null}
            </form>
          ) : null}

          {data && data.materials.length > 0 ? (
            <ul className="sn-materials">
              {data.materials.map((material) => {
                const tone = materialStatusTone(material.status);
                return (
                  <li key={material.id} className="sn-material">
                    <span
                      className={`sn-material-dot sn-material-dot--${tone}`}
                      aria-hidden
                    />
                    <span className="sn-material-main">
                      <strong title={material.title}>{material.title}</strong>
                      <small>
                        {materialKindLabel(material.kind)}
                        {material.studentId ? " · إجابة طالب" : ""} ·{" "}
                        {material.chunks} مقطعًا
                        {material.error ? ` · ${material.error}` : ""}
                      </small>
                    </span>
                    <span
                      className={`sn-material-status sn-material-status--${tone}`}
                    >
                      {materialStatusLabel(material.status)}
                    </span>
                    {canIngest && material.status !== "ARCHIVED" ? (
                      <button
                        type="button"
                        className="sn-copy"
                        onClick={() => void archive(material.id)}
                        title="أرشفة: تمنع البحث فيها من المنصة، ولا تمسح النص من فهرس سند"
                      >
                        أرشفة
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="sn-idle">
              {canIngest
                ? "لا توجد مواد بعد. أول درس تضيفه هنا يصبح جزءًا من معرفة سند لمساحتك."
                : "لا توجد مواد متاحة لك بعد."}
            </p>
          )}

          <p className="sn-library-note">
            الأرشفة تمنع الوصول من المنصة فقط: واجهة سند العامة لا تتيح حذف
            المتجهات، فالنص يظل في فهرسه المستقل.
          </p>
        </div>
      ) : null}
    </section>
  );
}
