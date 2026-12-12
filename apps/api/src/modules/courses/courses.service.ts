import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../tenants/prisma.service";
import { applyTenantContext, runWithTenantId } from "../../common/prisma/tenant-context";
import { sanitizeSearchInput } from "../../common/validation/search";
import { CreateCourseRequest } from "./dto/create-course.dto";
import { UpdateCourseRequest } from "./dto/create-course.dto";
import { CourseStatus } from "@prisma/client";
import { Prisma } from "@prisma/client";

const CATALOG_CONTENT_TYPES = new Set(["VIDEO", "PDF", "RESOURCE", "LIVE"]);

const CATALOG_SQL = `
SELECT
  c."id", c."title", c."slug", c."description", c."shortDescription", c."thumbnailUrl",
  c."level", c."language", c."grade", c."subject", c."term",
  c."excellenceThreshold",
  c."price", c."currency", c."createdAt", c."status"::text AS status, c."visibility",
  CASE WHEN u."id" IS NULL THEN NULL ELSE jsonb_build_object('id', u."id", 'name', u."name") END AS teacher,
  COALESCE((
    SELECT jsonb_agg(sec ORDER BY sec."orderIndex")
    FROM (
      SELECT
        s."id", s."title", s."orderIndex",
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', l."id",
              'title', l."title",
              'type', l."type"::text,
              'duration', l."duration",
              'orderIndex', l."orderIndex",
              'lockStatus', l."lockStatus"::text,
              'unlockType', l."unlockType"::text,
              'isFree', l."isFree"
            )
            ORDER BY l."orderIndex"
          )
          FROM public."lessons" l
          WHERE l."sectionId" = s."id"
            AND l."tenantId" = c."tenantId"
            AND l."status" = 'PUBLISHED'
        ), '[]'::jsonb) AS lessons
      FROM public."sections" s
      WHERE s."courseId" = c."id" AND s."tenantId" = c."tenantId"
    ) sec
  ), '[]'::jsonb) AS sections
FROM public."courses" c
LEFT JOIN public."users" u ON u."id" = c."teacherId" AND u."tenantId" = c."tenantId"
WHERE c."tenantId" = $1 AND c."status" = 'PUBLISHED' AND c."visibility" = 'PUBLIC'
ORDER BY c."createdAt" DESC
`;

export interface CatalogLessonRow {
  id: string;
  title: string;
  type: string;
  duration: number | null;
  orderIndex: number;
  lockStatus: string;
  unlockType: string;
  isFree: boolean;
}

export interface CatalogSectionRow {
  id: string;
  title: string;
  orderIndex: number;
  lessons: CatalogLessonRow[];
}

export interface CatalogCourseRow {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  shortDescription: string | null;
  thumbnailUrl: string | null;
  level: string | null;
  language: string;
  grade: string | null;
  subject: string | null;
  term: string | null;
  excellenceThreshold: number;
  price: number | string;
  currency: string;
  createdAt: Date | string;
  status: string;
  visibility: string;
  teacher: { id: string; name: string } | null;
  sections: CatalogSectionRow[];
}

function facetCounts(values: Array<string | null | undefined>) {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

const courseSelect = {
  id: true,
  title: true,
  slug: true,
  shortDescription: true,
  description: true,
  thumbnailUrl: true,
  visibility: true,
  level: true,
  language: true,
  price: true,
  currency: true,
  grade: true,
  subject: true,
  term: true,
  excellenceThreshold: true,
  status: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const courseWithSectionsSelect = {
  ...courseSelect,
  sections: {
    include: {
      lessons: {
        where: { status: "PUBLISHED" },
        select: { id: true },
      },
    },
  },
} as const;

const coursePreviewSelect = {
  ...courseSelect,
  sections: {
    where: {
      lessons: {
        some: { status: "PUBLISHED" },
      },
    },
    include: {
      lessons: {
        where: { status: "PUBLISHED" },
        orderBy: { orderIndex: "asc" },
        select: {
          id: true,
          title: true,
          type: true,
          orderIndex: true,
          duration: true,
        },
      },
    },
  },
} as const;

const courseListSelect = {
  id: true,
  title: true,
  slug: true,
  shortDescription: true,
  description: true,
  thumbnailUrl: true,
  visibility: true,
  level: true,
  language: true,
  price: true,
  currency: true,
  status: true,
  grade: true,
  subject: true,
  term: true,
  createdAt: true,
  updatedAt: true,
} as const;

const coursePublicSelect = {
  id: true,
  title: true,
  slug: true,
  shortDescription: true,
  description: true,
  thumbnailUrl: true,
  visibility: true,
  level: true,
  language: true,
  price: true,
  currency: true,
  grade: true,
  subject: true,
  term: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class CoursesService {
  constructor(private prisma: PrismaService) {}

  async createCourse(
    tenantId: string,
    userId: string,
    input: CreateCourseRequest,
  ) {
    // Check if slug is already taken in this tenant
    const existingCourse = await this.prisma.course.findUnique({
      where: {
        tenantId_slug: {
          tenantId,
          slug: input.slug,
        },
      },
    });

    if (existingCourse) {
      throw new ConflictException("Course with this slug already exists");
    }

    const course = await this.prisma.course.create({
      data: {
        tenantId,
        title: input.title,
        slug: input.slug,
        shortDescription: input.shortDescription,
        description: input.description,
        thumbnailUrl: input.thumbnailUrl,
        visibility: input.visibility,
        level: input.level,
        language: input.language,
        price: input.price ?? 0,
        currency: input.currency || "EGP",
        grade: input.grade ?? null,
        subject: input.subject ?? null,
        term: input.term ?? null,
        excellenceThreshold: input.excellenceThreshold ?? 85,
        status: CourseStatus.DRAFT,
      },
    });

    return course;
  }

  async getCourse(tenantId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
      select: courseSelect,
    });

    if (!course) {
      throw new NotFoundException("Course not found");
    }

    return course;
  }

  async getCourses(
    tenantId: string,
    cursor?: string,
    limit = 20,
    status?: string,
  ) {
    // The global ValidationPipe coerces a missing numeric query param to NaN
    // (unary +undefined), so the default never fires. Normalise defensively.
    const requested = Number(limit);
    const effectiveLimit =
      Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : 20;

    const where: Prisma.CourseWhereInput = { tenantId };
    if (status) {
      where.status = status as any;
    }

    const courses = await this.prisma.course.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: effectiveLimit + 1,
      cursor: cursor ? { id: cursor } : undefined,
      select: courseListSelect,
    });

    let nextCursor: string | null = null;
    if (courses.length > effectiveLimit) {
      const nextCourse = courses.pop();
      nextCursor = nextCourse!.id;
    }

    return { courses, nextCursor };
  }

  async updateCourse(
    tenantId: string,
    courseId: string,
    input: UpdateCourseRequest,
  ) {
    // Check if course exists and belongs to tenant
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
    });

    if (!course) {
      throw new NotFoundException("Course not found");
    }

    // Check slug uniqueness if being updated
    if (input.slug && input.slug !== course.slug) {
      const existingCourse = await this.prisma.course.findUnique({
        where: {
          tenantId_slug: {
            tenantId,
            slug: input.slug,
          },
        },
      });

      if (existingCourse) {
        throw new ConflictException("Course with this slug already exists");
      }
    }

    const updatedCourse = await this.prisma.course.update({
      where: { id: courseId },
      data: {
        title: input.title,
        slug: input.slug,
        shortDescription: input.shortDescription,
        description: input.description,
        thumbnailUrl: input.thumbnailUrl,
        visibility: input.visibility,
        level: input.level,
        language: input.language,
        price: input.price,
        currency: input.currency,
        grade: input.grade,
        subject: input.subject,
        term: input.term,
        excellenceThreshold: input.excellenceThreshold,
      },
    });

    return updatedCourse;
  }

  async deleteCourse(tenantId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
    });

    if (!course) {
      throw new NotFoundException("Course not found");
    }

    // Archive instead of hard delete
    await this.prisma.course.update({
      where: { id: courseId },
      data: { status: "ARCHIVED" },
    });

    return { success: true };
  }

  async publishCourse(tenantId: string, courseId: string, userId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
      include: {
        sections: {
          include: {
            lessons: {
              where: { status: "PUBLISHED" },
              select: { id: true },
            },
          },
        },
      },
    });

    if (!course) {
      throw new NotFoundException("Course not found");
    }

    if (course.status === "PUBLISHED") {
      return course; // Already published
    }

    // Validation for publishing
    const errors: string[] = [];

    if (!course.title?.trim()) {
      errors.push("Course must have a title");
    }

    if (!course.shortDescription?.trim()) {
      errors.push("Course must have a short description");
    }

    if (!course.thumbnailUrl) {
      errors.push("Course must have a thumbnail");
    }

    if (!course.sections || course.sections.length === 0) {
      errors.push("Course must have at least one section");
    }

    const hasPublishedLesson = course.sections.some(
      (section) => section.lessons && section.lessons.length > 0,
    );

    if (!hasPublishedLesson) {
      errors.push("Course must have at least one published lesson");
    }

    if (course.price && Number(course.price) > 0 && !course.currency) {
      errors.push("Paid course must have a valid currency");
    }

    if (errors.length > 0) {
      throw new BadRequestException({
        message: "Course cannot be published",
        errors,
      });
    }

    const publishedCourse = await this.prisma.course.update({
      where: { id: courseId },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
      },
    });

    return publishedCourse;
  }

  async unpublishCourse(tenantId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
    });

    if (!course) {
      throw new NotFoundException("Course not found");
    }

    const updatedCourse = await this.prisma.course.update({
      where: { id: courseId },
      data: { status: "UNPUBLISHED" },
    });

    return updatedCourse;
  }

  async archiveCourse(tenantId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
    });

    if (!course) {
      throw new NotFoundException("Course not found");
    }

    const archivedCourse = await this.prisma.course.update({
      where: { id: courseId },
      data: { status: "ARCHIVED" },
    });

    return archivedCourse;
  }

  async getPublicCourses(
    tenantId: string,
    cursor?: string,
    limit = 20,
    search?: string,
  ) {
    // The limit of the search box itself: no control characters, at most
    // SEARCH_MAX_LENGTH. The value below is still only ever a bound Prisma
    // parameter, never SQL.
    const safeSearch = sanitizeSearchInput(search);

    // The global ValidationPipe coerces a missing numeric query param to NaN
    // (unary +undefined), so the default never fires. Normalise defensively.
    const requested = Number(limit);
    const effectiveLimit =
      Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : 20;

    const where: any = {
      tenantId,
      status: "PUBLISHED",
      visibility: "PUBLIC",
    };

    if (safeSearch) {
      where.OR = [
        { title: { contains: safeSearch, mode: "insensitive" } },
        { shortDescription: { contains: safeSearch, mode: "insensitive" } },
      ];
    }

    const courses = await this.prisma.course.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: effectiveLimit + 1,
      cursor: cursor ? { id: cursor } : undefined,
      select: {
        id: true,
        title: true,
        slug: true,
        shortDescription: true,
        description: true,
        thumbnailUrl: true,
        visibility: true,
        level: true,
        language: true,
        grade: true,
        subject: true,
        term: true,
        price: true,
        currency: true,
        teacher: {
          select: { id: true, name: true },
        },
      },
    });

    let nextCursor: string | null = null;
    if (courses.length > effectiveLimit) {
      const nextCourse = courses.pop();
      nextCursor = nextCourse!.id;
    }

    return { courses, nextCursor };
  }

  /**
   * Cross-tenant public catalog for /courses.
   *
   * The shared web app is a single origin that hosts many teacher spaces, so
   * the host tenant's list is not the platform catalog. This method reads the
   * active-tenant directory through the existing SECURITY DEFINER helper and
   * re-enters each tenant's RLS scope before reading its PUBLIC + PUBLISHED
   * courses. Only catalog fields are returned; sections are used to compute
   * real counts and duration and are then dropped.
   */
  async getPublicCatalog() {
    const tenantRows = await this.prisma.$queryRaw<
      Array<{ tenant_id: string }>
    >`SELECT tenant_id FROM app_list_active_tenant_ids()`;
    const tenantIds = [
      ...new Set(
        tenantRows
          .map((row) => row.tenant_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    if (tenantIds.length === 0) {
      return {
        courses: [],
        total: 0,
        facets: {
          subjects: [],
          grades: [],
          terms: [],
          levels: [],
          languages: [],
          teachers: [],
          prices: { free: 0, paid: 0 },
        },
      };
    }

    // Raw SQL inside the explicit transaction avoids re-entering the
    // tenant-injection proxy. `set_config(..., true)` is transaction-local and
    // applies to every raw RLS-checked subquery. Only public catalog columns
    // are returned; nested lesson content is used only to compute counts.
    const batches = await Promise.all(
      tenantIds.map((tenantId) =>
        this.prisma.$transaction(async (tx) => {
          await applyTenantContext(tx, tenantId);
          return (await tx.$queryRawUnsafe(CATALOG_SQL, tenantId)) as CatalogCourseRow[];
        }),
      ),
    );

    const courses = batches.flat().map((course) => {
      const lessons = course.sections.flatMap((section) => section.lessons);
      const contentLessons = lessons.filter((lesson) => CATALOG_CONTENT_TYPES.has(lesson.type));
      const seconds = contentLessons.reduce((sum, lesson) => sum + (lesson.duration ?? 0), 0);
      const createdAt = course.createdAt instanceof Date ? course.createdAt : new Date(course.createdAt);
      return {
        id: course.id,
        title: course.title,
        slug: course.slug,
        shortDescription: course.shortDescription,
        description: course.description,
        status: course.status,
        visibility: course.visibility,
        thumbnailUrl: course.thumbnailUrl,
        level: course.level,
        language: course.language,
        grade: course.grade,
        subject: course.subject,
        term: course.term,
        excellenceThreshold: course.excellenceThreshold,
        price: course.price,
        currency: course.currency,
        teacher: course.teacher,
        lessonsCount: contentLessons.length,
        examsCount: lessons.filter((lesson) => lesson.type === "EXAM" || lesson.type === "QUIZ").length,
        durationMin: seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0,
        sections: course.sections,
        createdAt,
      };
    });

    courses.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id));

    const teacherCounts = new Map<string, { id: string; name: string; count: number }>();
    for (const course of courses) {
      if (!course.teacher) continue;
      const current = teacherCounts.get(course.teacher.id);
      if (current) current.count += 1;
      else teacherCounts.set(course.teacher.id, { id: course.teacher.id, name: course.teacher.name, count: 1 });
    }

    const free = courses.filter((course) => Number(course.price) <= 0).length;
    return {
      courses,
      total: courses.length,
      facets: {
        subjects: facetCounts(courses.map((course) => course.subject)),
        grades: facetCounts(courses.map((course) => course.grade)),
        terms: facetCounts(courses.map((course) => course.term)),
        levels: facetCounts(courses.map((course) => course.level)),
        languages: facetCounts(courses.map((course) => course.language)),
        teachers: [...teacherCounts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
        prices: { free, paid: courses.length - free },
      },
    };
  }

  async getCoursePreview(tenantId: string, slug: string) {
    const course = await this.prisma.course.findFirst({
      where: { tenantId, slug, status: "PUBLISHED", visibility: "PUBLIC" },
      include: {
        sections: {
          where: {
            lessons: {
              some: { status: "PUBLISHED" },
            },
          },
          include: {
            lessons: {
              where: { status: "PUBLISHED" },
              orderBy: { orderIndex: "asc" },
              select: {
                id: true,
                title: true,
                type: true,
                orderIndex: true,
                duration: true,
              },
            },
          },
          orderBy: { orderIndex: "asc" },
        },
      },
    });

    if (!course) {
      throw new NotFoundException("Course not found");
    }

    return {
      course: {
        id: course.id,
        title: course.title,
        slug: course.slug,
        shortDescription: course.shortDescription,
        description: course.description,
        thumbnailUrl: course.thumbnailUrl,
        visibility: course.visibility,
        level: course.level,
        language: course.language,
        price: course.price,
        currency: course.currency,
        teacher: { name: "" }, // Would need to fetch teacher name
      },
      previewLessons: course.sections.flatMap((section) =>
        section.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          type: "VIDEO", // Would need actual type
          position: lesson.orderIndex,
          durationSeconds: lesson.duration,
        })),
      ),
    };
  }

  /**
   * Full curriculum structure for course detail pages.
   * Public variant shows published content only; the student variant
   * additionally requires an ACTIVE enrollment and exposes lock states.
   */
  async getCourseStructureBySlug(tenantId: string, slug: string) {
    // Reuse the explicit-RLS raw catalog read. This avoids nested tenant
    // proxy transactions when a public course belongs to another active
    // tenant on a shared domain.
    const catalog = await this.getPublicCatalog();
    const course = catalog.courses.find((item) => item.slug === slug);
    if (!course) throw new NotFoundException("Course not found");
    return {
      course: {
        id: course.id,
        title: course.title,
        slug: course.slug,
        shortDescription: course.shortDescription,
        description: course.description,
        thumbnailUrl: course.thumbnailUrl,
        visibility: course.visibility,
        level: course.level,
        language: course.language,
        grade: course.grade,
        subject: course.subject,
        term: course.term,
        excellenceThreshold: course.excellenceThreshold,
        price: course.price,
        currency: course.currency,
        status: course.status,
        teacher: course.teacher ?? { name: "" },
      },
      sections: course.sections ?? [],
    };
  }

  async getCourseStructureBySlugLegacy(tenantId: string, slug: string) {
    // Prefer the request tenant. For shared public landing domains, fall back
    // only to another ACTIVE tenant's PUBLIC + PUBLISHED course. The structure
    // is then read inside that course's own RLS tenant scope; no tenant-private
    // rows are exposed to the caller.
    const ownCourse = await this.prisma.course.findFirst({
      where: { tenantId, slug, status: "PUBLISHED" },
      select: { id: true },
    });
    if (ownCourse) {
      return runWithTenantId(tenantId, () =>
        this.buildCourseStructure(tenantId, ownCourse.id),
      );
    }

    const activeTenants = await this.prisma.$queryRaw<
      Array<{ tenant_id: string }>
    >`SELECT tenant_id FROM app_list_active_tenant_ids()`;
    for (const row of activeTenants) {
      const candidateTenantId = row.tenant_id;
      if (!candidateTenantId || candidateTenantId === tenantId) continue;
      const publicCourse = await runWithTenantId(candidateTenantId, () =>
        this.prisma.course.findFirst({
          where: {
            tenantId: candidateTenantId,
            slug,
            status: "PUBLISHED",
            visibility: "PUBLIC",
          },
          select: { id: true },
        }),
      );
      if (!publicCourse) continue;
      return runWithTenantId(candidateTenantId, () =>
        this.buildCourseStructure(candidateTenantId, publicCourse.id),
      );
    }

    throw new NotFoundException("Course not found");
  }

  async getCourseStructureForStudent(
    tenantId: string,
    courseId: string,
    userId: string,
  ) {
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { tenantId, userId, courseId, status: "ACTIVE" },
    });
    if (!enrollment) {
      throw new ForbiddenException("Not enrolled in this course");
    }
    return this.buildCourseStructure(tenantId, courseId);
  }

  private async buildCourseStructure(tenantId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
      select: {
        id: true,
        title: true,
        slug: true,
        shortDescription: true,
        description: true,
        thumbnailUrl: true,
        visibility: true,
        level: true,
        language: true,
        grade: true,
        subject: true,
        term: true,
        excellenceThreshold: true,
        price: true,
        currency: true,
        status: true,
        teacher: { select: { id: true, name: true } },
      },
    });
    if (!course) {
      throw new NotFoundException("Course not found");
    }
    const sections = await this.prisma.section.findMany({
      where: { tenantId, courseId },
      include: {
        lessons: {
          where: { status: "PUBLISHED" },
          select: {
            id: true,
            title: true,
            type: true,
            orderIndex: true,
            duration: true,
            lockStatus: true,
            unlockType: true,
            isFree: true,
          },
          orderBy: { orderIndex: "asc" },
        },
      },
      orderBy: { orderIndex: "asc" },
    });
    return { course, sections };
  }
}
