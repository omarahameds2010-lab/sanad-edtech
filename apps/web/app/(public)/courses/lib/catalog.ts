import type { PublicCatalogCourse } from "../../../lib/api";

export type CatalogSort = "newest" | "oldest" | "price-asc" | "price-desc" | "title";
export type CatalogView = "grid" | "list";

export const CATALOG_SORTS: readonly CatalogSort[] = ["newest", "oldest", "price-asc", "price-desc", "title"];
export const CATALOG_VIEWS: readonly CatalogView[] = ["grid", "list"];

/** Filters are URL state. `sort`/`view` are not filters. */
export interface CatalogFilters {
  q: string;
  subject: string;
  grade: string;
  teacher: string;
  price: "" | "free" | "paid";
  term: string;
  level: string;
  language: string;
  sort: CatalogSort;
  view: CatalogView;
}

export const EMPTY_CATALOG_FILTERS: CatalogFilters = {
  q: "",
  subject: "",
  grade: "",
  teacher: "",
  price: "",
  term: "",
  level: "",
  language: "",
  sort: "newest",
  view: "grid",
};

export const CATALOG_FILTER_KEYS = ["q", "subject", "grade", "teacher", "price", "term", "level", "language"] as const;
export type CatalogFilterKey = (typeof CATALOG_FILTER_KEYS)[number];

const MAX_FILTER_LENGTH = 200;

function readParam(params: URLSearchParams, key: string): string {
  const raw = params.get(key);
  return raw ? raw.trim().slice(0, MAX_FILTER_LENGTH) : "";
}

function isSort(v: string): v is CatalogSort {
  return (CATALOG_SORTS as readonly string[]).includes(v);
}

function isView(v: string): v is CatalogView {
  return (CATALOG_VIEWS as readonly string[]).includes(v);
}

export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  const sortRaw = readParam(params, "sort");
  const viewRaw = readParam(params, "view");
  const priceRaw = readParam(params, "price");
  return {
    q: readParam(params, "q"),
    subject: readParam(params, "subject"),
    grade: readParam(params, "grade"),
    teacher: readParam(params, "teacher"),
    price: priceRaw === "free" || priceRaw === "paid" ? priceRaw : "",
    term: readParam(params, "term"),
    level: readParam(params, "level"),
    language: readParam(params, "language"),
    sort: isSort(sortRaw) ? sortRaw : "newest",
    view: isView(viewRaw) ? viewRaw : "grid",
  };
}

export function serializeCatalogFilters(filters: CatalogFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.subject) params.set("subject", filters.subject);
  if (filters.grade) params.set("grade", filters.grade);
  if (filters.teacher) params.set("teacher", filters.teacher);
  if (filters.price) params.set("price", filters.price);
  if (filters.term) params.set("term", filters.term);
  if (filters.level) params.set("level", filters.level);
  if (filters.language) params.set("language", filters.language);
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.view !== "grid") params.set("view", filters.view);
  return params.toString();
}

export function hasActiveFilters(filters: CatalogFilters): boolean {
  return Boolean(
    filters.q ||
    filters.subject ||
    filters.grade ||
    filters.teacher ||
    filters.price ||
    filters.term ||
    filters.level ||
    filters.language,
  );
}

export function activeFilterCount(filters: CatalogFilters): number {
  return CATALOG_FILTER_KEYS.filter((key) => Boolean(filters[key])).length;
}

export function clearCatalogFilters(): CatalogFilters {
  return { ...EMPTY_CATALOG_FILTERS };
}

export function withCatalogFilters(
  filters: CatalogFilters,
  patch: Partial<CatalogFilters>,
): CatalogFilters {
  return { ...filters, ...patch };
}

function isFree(course: PublicCatalogCourse): boolean {
  const n = Number(course.price);
  return !Number.isFinite(n) || n <= 0;
}

function searchHaystack(course: PublicCatalogCourse): string {
  return [
    course.title,
    course.shortDescription ?? "",
    course.teacher?.name ?? "",
    course.subject ?? "",
    course.grade ?? "",
    course.term ?? "",
    course.level ?? "",
  ]
    .join(" ")
    .toLocaleLowerCase();
}

export function filterCourses(
  courses: readonly PublicCatalogCourse[],
  filters: CatalogFilters,
): PublicCatalogCourse[] {
  const q = filters.q.toLocaleLowerCase().trim();
  return courses.filter((course) => {
    if (q && !searchHaystack(course).includes(q)) return false;
    if (filters.subject && course.subject !== filters.subject) return false;
    if (filters.grade && course.grade !== filters.grade) return false;
    if (filters.teacher && (course.teacher?.id ?? "") !== filters.teacher) return false;
    if (filters.price === "free" && !isFree(course)) return false;
    if (filters.price === "paid" && isFree(course)) return false;
    if (filters.term && (course.term ?? "") !== filters.term) return false;
    if (filters.level && (course.level ?? "") !== filters.level) return false;
    if (filters.language && (course.language ?? "") !== filters.language) return false;
    return true;
  });
}

function priceNumber(course: PublicCatalogCourse): number {
  const n = Number(course.price);
  return Number.isFinite(n) ? n : 0;
}

function createdAtMs(course: PublicCatalogCourse): number {
  const t = course.createdAt ? Date.parse(course.createdAt) : Number.NaN;
  return Number.isFinite(t) ? t : 0;
}

export function sortCourses(
  courses: readonly PublicCatalogCourse[],
  sort: CatalogSort,
): PublicCatalogCourse[] {
  const list = [...courses];
  switch (sort) {
    case "oldest":
      list.sort((a, b) => createdAtMs(a) - createdAtMs(b) || a.id.localeCompare(b.id));
      break;
    case "price-asc":
      list.sort((a, b) => priceNumber(a) - priceNumber(b) || a.title.localeCompare(b.title));
      break;
    case "price-desc":
      list.sort((a, b) => priceNumber(b) - priceNumber(a) || a.title.localeCompare(b.title));
      break;
    case "title":
      list.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
      break;
    case "newest":
    default:
      list.sort((a, b) => createdAtMs(b) - createdAtMs(a) || a.id.localeCompare(b.id));
      break;
  }
  return list;
}

/** Apply filters then sort. Input order is not mutated. */
export function applyCatalogView(
  courses: readonly PublicCatalogCourse[],
  filters: CatalogFilters,
): PublicCatalogCourse[] {
  return sortCourses(filterCourses(courses, filters), filters.sort);
}

/** Distinct real values for filter options, sorted for stable rendering. */
export function distinctValues(
  courses: readonly PublicCatalogCourse[],
  pick: (course: PublicCatalogCourse) => string | null | undefined,
): string[] {
  const set = new Set<string>();
  for (const course of courses) {
    const v = pick(course);
    if (v) set.add(v);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}
