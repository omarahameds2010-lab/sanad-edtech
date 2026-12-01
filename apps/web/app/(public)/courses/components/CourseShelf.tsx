import type { PublicCatalogCourse } from "@/app/lib/api";
import { useLang } from "@/app/components/landing/i18n";
import { catalogCopy } from "../lib/copy";
import { subjectMeta, type SubjectIconKey } from "../lib/registry";
import { SubjectGlyph } from "./SubjectGlyph";
import { CourseCard } from "./CourseCard";
import type { CardProgress } from "./CourseProgression";

export function CourseShelf({
  id,
  title,
  count,
  courses,
  onSeeAll,
  enrolledById,
  icon = "other",
  accent,
}: {
  id: string;
  title: string;
  count?: number;
  courses: PublicCatalogCourse[];
  onSeeAll?: () => void;
  enrolledById?: Map<string, CardProgress>;
  icon?: SubjectIconKey;
  accent?: string;
}) {
  const { lang } = useLang();
  const copy = catalogCopy(lang);
  if (courses.length === 0) return null;
  return (
    <section className="cat-shelf" aria-labelledby={`shelf-${id}`}>
      <header className="cat-shelf-head">
        <h2 id={`shelf-${id}`}>
          {icon ? <SubjectGlyph icon={icon} size={18} /> : null}
          {accent ? <span className="cat-shelf-dot" style={{ background: accent }} aria-hidden="true" /> : null}
          {title}
          {typeof count === "number" ? <span className="cat-shelf-count">{count.toLocaleString(lang === "ar" ? "ar-EG" : "en")}</span> : null}
        </h2>
        {onSeeAll ? <button type="button" className="cat-see-all" onClick={onSeeAll}>{copy.seeAll}</button> : null}
      </header>
      <div className="cat-shelf-track" role="list">
        {courses.map((course) => (
          <div role="listitem" key={course.id} className="cat-shelf-item">
            <CourseCard course={course} shelf enrolled={enrolledById?.get(course.id) ?? null} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function subjectShelfMeta(subjectId: string, lang: "ar" | "en") {
  const meta = subjectMeta(subjectId);
  return { icon: meta.icon, accent: meta.accent, title: lang === "ar" ? meta.labelAr : meta.labelEn };
}
