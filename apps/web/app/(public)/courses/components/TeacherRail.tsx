import type { CatalogTeacherFacet } from "@/app/lib/api";
import { useLang } from "@/app/components/landing/i18n";
import { catalogCopy } from "../lib/copy";
import { teacherPhotoSrc } from "@/app/lib/teacher-photos";

export function TeacherRail({
  teachers,
  active,
  onSelect,
  subjectsByTeacher,
}: {
  teachers: CatalogTeacherFacet[];
  active: string;
  onSelect: (teacherId: string) => void;
  subjectsByTeacher: Map<string, string[]>;
}) {
  const { lang } = useLang();
  const copy = catalogCopy(lang);
  if (teachers.length === 0) return null;
  return (
    <section className="cat-teachers" aria-labelledby="cat-teachers-title">
      <h2 id="cat-teachers-title">{copy.teachers}</h2>
      <ul className="cat-teacher-list">
        {teachers.map((t) => {
          const subjects = subjectsByTeacher.get(t.id) ?? [];
          return (
            <li key={t.id}>
              <button type="button" className={`cat-teacher${active === t.id ? " is-active" : ""}`} aria-pressed={active === t.id} onClick={() => onSelect(t.id)}>
                {teacherPhotoSrc(t) ? (
                  <img className="cat-teacher-avatar object-cover object-top rounded-2xl" src={teacherPhotoSrc(t)!} alt={t.name} width={38} height={38} />
                ) : (
                  <span className="cat-teacher-avatar" aria-hidden="true">{t.name.trim().charAt(0).toUpperCase()}</span>
                )}
                <span className="cat-teacher-info">
                  <span className="cat-teacher-name">{t.name}</span>
                  <span className="cat-teacher-meta">
                    {subjects.length > 0 ? `${subjects.join(" · ")} · ` : ""}
                    {t.count.toLocaleString(lang === "ar" ? "ar-EG" : "en")} {t.count === 1 ? copy.courseOne : copy.courses}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
