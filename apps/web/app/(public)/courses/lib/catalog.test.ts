import { describe, expect, it } from "vitest";
import type { PublicCatalogCourse } from "@/app/lib/api";
import {
  applyCatalogView,
  clearCatalogFilters,
  filterCourses,
  hasActiveFilters,
  parseCatalogFilters,
  serializeCatalogFilters,
  sortCourses,
  type CatalogFilters,
} from "./catalog";
import { toCourseCardViewModel } from "./view-model";
import { gradeLabel, gradeNumeral, subjectMeta } from "./registry";

function course(overrides: Partial<PublicCatalogCourse> = {}): PublicCatalogCourse {
  return {
    id: "c1",
    title: "اللغة العربية — الأول الإعدادي",
    slug: "arabic-1-prep",
    shortDescription: "وصف",
    thumbnailUrl: null,
    level: null,
    language: "ar",
    grade: "prep-1",
    subject: "arabic",
    term: null,
    price: "0",
    currency: "EGP",
    teacher: { id: "t1", name: "صالح حسين" },
    lessonsCount: 2,
    examsCount: 1,
    durationMin: 10,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const base: CatalogFilters = { ...clearCatalogFilters() };

describe("parseCatalogFilters", () => {
  it("returns defaults for an empty query", () => {
    expect(parseCatalogFilters(new URLSearchParams(""))).toEqual(clearCatalogFilters());
  });

  it("reads known keys and ignores invalid sort/view/price", () => {
    const f = parseCatalogFilters(new URLSearchParams("q=arabic&subject=arabic&price=free&sort=bogus&view=bogus&grade=prep-1"));
    expect(f.q).toBe("arabic");
    expect(f.subject).toBe("arabic");
    expect(f.price).toBe("free");
    expect(f.grade).toBe("prep-1");
    expect(f.sort).toBe("newest");
    expect(f.view).toBe("grid");
  });

  it("trims and clamps values", () => {
    const f = parseCatalogFilters(new URLSearchParams("q=%20hello%20"));
    expect(f.q).toBe("hello");
  });
});

describe("serializeCatalogFilters", () => {
  it("omits defaults and round-trips", () => {
    const filters = { ...base, q: "نحو", subject: "arabic", price: "free" as const, sort: "price-asc" as const, view: "list" as const };
    const qs = serializeCatalogFilters(filters);
    expect(qs).toContain("q=");
    expect(qs).toContain("subject=arabic");
    expect(qs).toContain("price=free");
    expect(qs).toContain("sort=price-asc");
    expect(qs).toContain("view=list");
    expect(parseCatalogFilters(new URLSearchParams(qs))).toEqual(filters);
  });

  it("produces empty string for defaults", () => {
    expect(serializeCatalogFilters(base)).toBe("");
  });
});

describe("hasActiveFilters", () => {
  it("ignores sort and view", () => {
    expect(hasActiveFilters({ ...base, sort: "title", view: "list" })).toBe(false);
    expect(hasActiveFilters({ ...base, subject: "arabic" })).toBe(true);
    expect(hasActiveFilters({ ...base, q: "x" })).toBe(true);
  });
});

describe("filterCourses + sortCourses", () => {
  const list = [
    course({ id: "a", title: "الثالث", grade: "prep-3", subject: "arabic", price: "0", teacher: { id: "t1", name: "A" }, createdAt: "2026-12-03T00:00:00Z" }),
    course({ id: "b", title: "English", subject: "english", grade: null, price: "199", teacher: { id: "t2", name: "B" }, createdAt: "2026-12-02T00:00:00Z" }),
    course({ id: "c", title: "الأول", grade: "prep-1", subject: "arabic", price: "0", teacher: { id: "t1", name: "A" }, createdAt: "2026-12-01T00:00:00Z" }),
  ];

  it("filters by subject, grade, teacher, price", () => {
    expect(filterCourses(list, { ...base, subject: "arabic" }).map((c) => c.id)).toEqual(["a", "c"]);
    expect(filterCourses(list, { ...base, grade: "prep-1" }).map((c) => c.id)).toEqual(["c"]);
    expect(filterCourses(list, { ...base, teacher: "t2" }).map((c) => c.id)).toEqual(["b"]);
    expect(filterCourses(list, { ...base, price: "free" }).map((c) => c.id)).toEqual(["a", "c"]);
    expect(filterCourses(list, { ...base, price: "paid" }).map((c) => c.id)).toEqual(["b"]);
  });

  it("searches title, teacher and subject without parsing subject from title", () => {
    expect(filterCourses(list, { ...base, q: "english" }).map((c) => c.id)).toEqual(["b"]);
    expect(filterCourses(list, { ...base, q: "b" }).map((c) => c.id)).toContain("b"); // teacher name
    // A title mentioning "English" must not create subject=english for an arabic course
    const tricky = [course({ id: "x", title: "English words in Arabic class", subject: "arabic" })];
    expect(filterCourses(tricky, { ...base, subject: "english" })).toEqual([]);
  });

  it("sorts by price and title without mutating input", () => {
    const before = list.map((c) => c.id);
    const sorted = sortCourses(list, "price-asc");
    expect(sorted[2].id).toBe("b"); // paid last
    expect(sorted.slice(0, 2).map((c) => c.id).sort()).toEqual(["a", "c"]);
    expect(list.map((c) => c.id)).toEqual(before);
  });

  it("applyCatalogView combines filter + sort", () => {
    const view = applyCatalogView(list, { ...base, subject: "arabic", sort: "oldest" });
    expect(view.map((c) => c.id)).toEqual(["c", "a"]);
  });
});

describe("toCourseCardViewModel", () => {
  it("maps real fields and never invents a subject", () => {
    const vm = toCourseCardViewModel(course(), "ar", null);
    expect(vm.subject.id).toBe("arabic");
    expect(vm.gradeLabel).toBe("الأول الإعدادي");
    expect(vm.gradeNumeral).toBe("١");
    expect(vm.isFree).toBe(true);
    expect(vm.priceLabel).toBeNull();
    expect(vm.lessonsCount).toBe(2);
    expect(vm.examsCount).toBe(1);
    expect(vm.teacherName).toBe("صالح حسين");
    expect(vm.href).toBe("/courses/arabic-1-prep");
  });

  it("paid course has a price label; unknown subject is neutral, not invented", () => {
    const vm = toCourseCardViewModel(course({ price: "199", subject: "unknown-thing", grade: null, teacher: null }), "en", null);
    expect(vm.isFree).toBe(false);
    expect(vm.priceLabel).not.toBeNull();
    expect(vm.subject.labelEn).toBe("unknown-thing"); // raw real value, not a fake registry entry
    expect(vm.teacherName).toBeNull();
    expect(vm.gradeNumeral).toBeNull();
  });
});

describe("registry", () => {
  it("maps known grade keys and numerals; no title parsing", () => {
    expect(gradeLabel("prep-1", "ar")).toBe("الأول الإعدادي");
    expect(gradeNumeral("prep-1")).toBe("١");
    expect(gradeNumeral("anything else")).toBeNull();
  });

  it("subjectMeta returns raw unknown values, not fake subjects", () => {
    expect(subjectMeta("arabic").id).toBe("arabic");
    expect(subjectMeta(null).id).toBe("__unclassified");
    expect(subjectMeta("zzz").labelEn).toBe("zzz");
  });
});
