import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { SanadSourceKind, SanadSourceStatus } from "@prisma/client";
import { PrismaService } from "../tenants/prisma.service";
import { SanadClient, SanadError } from "./sanad.client";
import { SanadIngestService } from "./sanad.ingest.service";

function makePrisma(existing: { id: string; sourceId: string } | null = null) {
  const create = jest.fn().mockImplementation(({ data }) =>
    Promise.resolve({
      ...data,
      chunks: 0,
      error: null,
      createdAt: new Date(),
    }),
  );
  const update = jest.fn().mockImplementation(({ data }) =>
    Promise.resolve({
      id: "row-1",
      sourceId: "lms_t1_lesson_row-1",
      chunks: 0,
      ...data,
    }),
  );
  const prisma = {
    sanadSource: {
      findFirst: jest.fn().mockResolvedValue(existing),
      create,
      update,
    },
  };
  return { prisma: prisma as unknown as PrismaService, create, update };
}

function makeClient(
  ingestMaterial = jest.fn().mockResolvedValue({ source_id: "s", n_chunks: 3 }),
) {
  return {
    client: { ingestMaterial } as unknown as SanadClient,
    ingestMaterial,
  };
}

const BASE = {
  tenantId: "t1",
  userId: "u1",
  kind: SanadSourceKind.LESSON,
  title: "درس النحو",
  text: "الفاعل مرفوع.",
};

describe("SanadIngestService", () => {
  it("validates the content before touching SANAD", async () => {
    const { prisma } = makePrisma();
    const { client, ingestMaterial } = makeClient();
    const service = new SanadIngestService(prisma, client);

    await expect(
      service.ingest({ ...BASE, title: " " }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.ingest({ ...BASE, text: "" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.ingest({ ...BASE, text: "x".repeat(200_001) }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(ingestMaterial).not.toHaveBeenCalled();
  });

  it("requires a student for student work", async () => {
    const service = new SanadIngestService(
      makePrisma().prisma,
      makeClient().client,
    );

    await expect(
      service.ingest({ ...BASE, kind: SanadSourceKind.STUDENT_WORK }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("creates a PENDING row, ingests into SANAD, then marks it INGESTED", async () => {
    const { prisma, create, update } = makePrisma();
    const { client, ingestMaterial } = makeClient();
    const service = new SanadIngestService(prisma, client);

    const result = await service.ingest({
      ...BASE,
      branch: "nahw",
      courseId: "c1",
    });

    expect(create).toHaveBeenCalledTimes(1);
    const data = create.mock.calls[0][0].data;
    expect(data.tenantId).toBe("t1");
    expect(data.sourceId).toMatch(/^lms_t1_lesson_[0-9a-f-]{36}$/);
    expect(data.status).toBe(SanadSourceStatus.PENDING);

    expect(ingestMaterial).toHaveBeenCalledWith(
      data.sourceId,
      "الفاعل مرفوع.",
      expect.objectContaining({
        tenantId: "t1",
        kind: "lesson",
        title: "درس النحو",
        branch: "nahw",
      }),
      "hierarchical",
    );

    expect(update).toHaveBeenCalledWith({
      where: { id: data.id },
      data: { status: SanadSourceStatus.INGESTED, chunks: 3 },
    });
    expect(result.chunks).toBe(3);
  });

  it("reuses the registry row for a re-graded submission", async () => {
    const { prisma, create, update } = makePrisma({
      id: "row-1",
      sourceId: "lms_t1_student_work_row-1",
    });
    const { client, ingestMaterial } = makeClient();
    const service = new SanadIngestService(prisma, client);

    await service.ingest({
      ...BASE,
      kind: SanadSourceKind.STUDENT_WORK,
      studentId: "s1",
      submissionId: "sub-1",
    });

    expect(create).not.toHaveBeenCalled();
    expect(ingestMaterial.mock.calls[0][0]).toBe("lms_t1_student_work_row-1");
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "row-1" } }),
    );
  });

  it("reuses a deterministic course-sync source id on re-sync", async () => {
    const { prisma, create, update } = makePrisma({
      id: "row-9",
      sourceId: "lms_t1_lesson_lesson-9",
    });
    const { client, ingestMaterial } = makeClient();
    const service = new SanadIngestService(prisma, client);

    await service.ingest({
      ...BASE,
      sourceId: "lms_t1_lesson_lesson-9",
    });

    expect(create).not.toHaveBeenCalled();
    expect(ingestMaterial.mock.calls[0][0]).toBe("lms_t1_lesson_lesson-9");
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "row-9" } }),
    );
  });

  it("marks the row FAILED and maps errors honestly", async () => {
    const { prisma, update } = makePrisma();
    const ingestMaterial = jest
      .fn()
      .mockRejectedValue(
        new SanadError("SANAD unavailable (500)", 500, "boom"),
      );
    const service = new SanadIngestService(prisma, {
      ingestMaterial,
    } as unknown as SanadClient);

    await expect(service.ingest(BASE)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: SanadSourceStatus.FAILED,
          error: expect.stringContaining("SANAD 500"),
        }),
      }),
    );
  });

  it("maps a SANAD payload rejection (422) to 400", async () => {
    const ingestMaterial = jest
      .fn()
      .mockRejectedValue(
        new SanadError("SANAD rejected the payload", 422, "bad"),
      );
    const service = new SanadIngestService(makePrisma().prisma, {
      ingestMaterial,
    } as unknown as SanadClient);

    await expect(service.ingest(BASE)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
