import { BadRequestException, NotFoundException } from "@nestjs/common";
import { NotificationType } from "@prisma/client";
import { NotificationsService } from "./notifications.service";

function build() {
  const prisma = {
    notification: {
      create: jest.fn().mockImplementation(({ data }) => ({
        id: "n1",
        readAt: null,
        createdAt: new Date(),
        ...data,
      })),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockImplementation(({ where, data }) => ({
        id: where.id,
        ...data,
      })),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    enrollment: { findMany: jest.fn().mockResolvedValue([]) },
  } as any;

  return { prisma, service: new NotificationsService(prisma) };
}

describe("NotificationsService", () => {
  it("lists only the caller's rows and returns the unread count", async () => {
    const { service, prisma } = build();
    prisma.notification.count.mockResolvedValue(3);

    const result = await service.list("tenant-1", "student-1");

    expect(prisma.notification.findMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1", userId: "student-1" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 21,
    });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1", userId: "student-1", readAt: null },
    });
    expect(result.unreadCount).toBe(3);
  });

  it("adds the unread filter and clamps the limit", async () => {
    const { service, prisma } = build();

    await service.list("tenant-1", "student-1", {
      unreadOnly: true,
      limit: 500,
    });

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: "tenant-1", userId: "student-1", readAt: null },
        take: 51,
      }),
    );
  });

  it("filters by type and read state on the server", async () => {
    const { service, prisma } = build();

    await service.list("tenant-1", "student-1", {
      type: "CERTIFICATE_ISSUED",
      read: "read",
    });

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId: "tenant-1",
          userId: "student-1",
          type: "CERTIFICATE_ISSUED",
          readAt: { not: null },
        },
      }),
    );
  });

  it("rejects unknown type or read values", async () => {
    const { service } = build();

    await expect(
      service.list("tenant-1", "student-1", { type: "NOPE" }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.list("tenant-1", "student-1", { read: "maybe" }),
    ).rejects.toThrow(BadRequestException);
  });

  it("paginates with an opaque cursor and reports the next page", async () => {
    const { service, prisma } = build();
    const createdAt = new Date("2026-12-07T10:00:00.000Z");
    prisma.notification.findMany.mockResolvedValue([
      { id: "n3", createdAt },
      { id: "n2", createdAt },
      { id: "n1", createdAt },
    ]);

    const page = await service.list("tenant-1", "student-1", {
      limit: 2,
    });

    expect(page.notifications.map((row) => row.id)).toEqual(["n3", "n2"]);
    expect(page.nextCursor).not.toBeNull();

    prisma.notification.findMany.mockResolvedValue([]);
    await service.list("tenant-1", "student-1", {
      limit: 2,
      cursor: page.nextCursor!,
    });
    const where = prisma.notification.findMany.mock.calls[1][0].where;
    expect(where.OR).toEqual([
      { createdAt: { lt: createdAt } },
      { createdAt, id: { lt: "n2" } },
    ]);
  });

  it("rejects a malformed cursor", async () => {
    const { service } = build();

    await expect(
      service.list("tenant-1", "student-1", { cursor: "not-a-cursor" }),
    ).rejects.toThrow(BadRequestException);
  });

  it("refuses to mark another user's notification as read", async () => {
    const { service } = build();

    await expect(
      service.markRead("tenant-1", "student-1", "someone-else"),
    ).rejects.toThrow(NotFoundException);
  });

  it("keeps an already-read notification unchanged", async () => {
    const { service, prisma } = build();
    const readAt = new Date("2026-12-07T10:00:00Z");
    prisma.notification.findFirst.mockResolvedValue({
      id: "n1",
      tenantId: "tenant-1",
      userId: "student-1",
      readAt,
    });

    const result = await service.markRead("tenant-1", "student-1", "n1");

    expect(result.readAt).toBe(readAt);
    expect(prisma.notification.update).not.toHaveBeenCalled();
  });

  it("marks every unread row for exactly one user", async () => {
    const { service, prisma } = build();
    prisma.notification.updateMany.mockResolvedValue({ count: 4 });

    const result = await service.markAllRead("tenant-1", "student-1");

    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { tenantId: "tenant-1", userId: "student-1", readAt: null },
      data: { readAt: expect.any(Date) },
    });
    expect(result.updated).toBe(4);
  });

  it("never throws from a best-effort notify", async () => {
    const { service, prisma } = build();
    prisma.notification.create.mockRejectedValue(new Error("db down"));

    await expect(
      service.notify({
        tenantId: "tenant-1",
        userId: "student-1",
        type: NotificationType.EXAM_GRADED,
        title: "امتحانك اتصحح",
      }),
    ).resolves.toBeNull();
  });

  it("writes one LESSON_PUBLISHED row per distinct active enrollment", async () => {
    const { service, prisma } = build();
    prisma.enrollment.findMany.mockResolvedValue([
      { userId: "student-1" },
      { userId: "student-2" },
      { userId: "student-1" },
    ]);

    const result = await service.lessonPublished({
      tenantId: "tenant-1",
      lessonId: "lesson-1",
      lessonTitle: "الميزان الصرفي",
      courseId: "course-1",
      courseTitle: "العربية — تالتة بكالوريا",
    });

    expect(prisma.enrollment.findMany).toHaveBeenCalledWith({
      where: {
        tenantId: "tenant-1",
        courseId: "course-1",
        status: "ACTIVE",
      },
      select: { userId: true },
    });
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          userId: "student-1",
          type: NotificationType.LESSON_PUBLISHED,
          href: "/student/lessons/lesson-1",
        }),
        expect.objectContaining({ userId: "student-2" }),
      ],
    });
    expect(result.created).toBe(2);
  });

  it("points an exam notification at the exam page", async () => {
    const { service, prisma } = build();

    await service.examGraded({
      tenantId: "tenant-1",
      studentId: "student-1",
      examId: "exam-1",
      examTitle: "امتحان الأفعال",
      score: 86,
    });

    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: "tenant-1",
        userId: "student-1",
        type: NotificationType.EXAM_GRADED,
        href: "/student/exams/exam-1",
        body: expect.stringContaining("86"),
      }),
    });
  });
});
