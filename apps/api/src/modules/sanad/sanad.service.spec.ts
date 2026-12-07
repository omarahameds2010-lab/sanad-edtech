import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ARABIC_BRANCH_SOURCES } from "./sanad.scope";
import { SanadClient, SanadError } from "./sanad.client";
import { SanadScopeService } from "./sanad.scope.service";
import { SanadService } from "./sanad.service";

const REQUESTER = { userId: "u1", role: "STUDENT" };

function makeClient(
  overrides: Partial<Record<keyof SanadClient, jest.Mock>> = {},
) {
  return {
    health: jest.fn(),
    queryExtract: jest.fn(),
    ...overrides,
  } as unknown as SanadClient;
}

function makeScope(sourceIds: string[] = ARABIC_BRANCH_SOURCES.nahw) {
  return {
    resolve: jest.fn().mockResolvedValue(sourceIds),
  } as unknown as SanadScopeService;
}

describe("SanadService", () => {
  it("reports ok when the microservice health probe succeeds", async () => {
    const client = makeClient({
      health: jest.fn().mockResolvedValue({
        status: "ok",
        qdrant_ok: true,
        db_ok: true,
      }),
    });
    const service = new SanadService(client, makeScope());

    const status = await service.status();

    expect(status.service).toBe("SANAD");
    expect(status.status).toBe("ok");
    expect(status.qdrantOk).toBe(true);
    expect(status.dbOk).toBe(true);
    expect(typeof status.latencyMs).toBe("number");
    expect(Number.isNaN(Date.parse(status.checkedAt))).toBe(false);
  });

  it("reports degraded when a dependency is down", async () => {
    const client = makeClient({
      health: jest.fn().mockResolvedValue({
        status: "degraded",
        qdrant_ok: false,
        db_ok: true,
      }),
    });
    const service = new SanadService(client, makeScope());

    const status = await service.status();

    expect(status.status).toBe("degraded");
    expect(status.qdrantOk).toBe(false);
    expect(status.dbOk).toBe(true);
  });

  it("reports down instead of throwing when SANAD is unreachable", async () => {
    const client = makeClient({
      health: jest.fn().mockRejectedValue(new Error("ECONNREFUSED")),
    });
    const service = new SanadService(client, makeScope());

    const status = await service.status();

    expect(status.status).toBe("down");
    expect(status.qdrantOk).toBe(false);
    expect(status.dbOk).toBe(false);
  });

  it("resolves scope server-side before asking SANAD", async () => {
    const queryExtract = jest.fn().mockResolvedValue({
      passages: [
        {
          chunk_id: "c1",
          source_id: "s1",
          branch: "nahw",
          text: "…",
          score: 1,
        },
      ],
      cited_chunk_ids: ["c1"],
      retrieval_ms: 12,
    });
    const scope = makeScope(ARABIC_BRANCH_SOURCES.nahw);
    const service = new SanadService(makeClient({ queryExtract }), scope);

    const result = await service.ask(
      "tenant-1",
      REQUESTER,
      "ما إعراب الفاعل؟",
      "nahw",
      5,
    );

    expect(scope.resolve).toHaveBeenCalledWith("tenant-1", "nahw", REQUESTER);
    expect(queryExtract).toHaveBeenCalledWith("ما إعراب الفاعل؟", {
      topK: 5,
      sourceIds: ARABIC_BRANCH_SOURCES.nahw,
    });
    expect(result.branch).toBe("nahw");
    expect(result.passages).toHaveLength(1);
    expect(result.citedChunkIds).toEqual(["c1"]);
    expect(result.retrievalMs).toBe(12);
  });

  it("returns no evidence when the resolved scope is empty", async () => {
    const queryExtract = jest.fn();
    const service = new SanadService(
      makeClient({ queryExtract }),
      makeScope([]),
    );

    const result = await service.ask(
      "tenant-1",
      REQUESTER,
      "سؤال",
      "unknown-branch",
    );

    expect(queryExtract).not.toHaveBeenCalled();
    expect(result.passages).toEqual([]);
    expect(result.branch).toBe("unknown-branch");
  });

  it("rejects an empty question before calling SANAD", async () => {
    const queryExtract = jest.fn();
    const service = new SanadService(makeClient({ queryExtract }), makeScope());

    await expect(
      service.ask("tenant-1", REQUESTER, "   "),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(queryExtract).not.toHaveBeenCalled();
  });

  it("clamps topK into the SANAD contract range", async () => {
    const queryExtract = jest.fn().mockResolvedValue({
      passages: [],
      cited_chunk_ids: [],
      retrieval_ms: 1,
    });
    const service = new SanadService(
      makeClient({ queryExtract }),
      makeScope(["s1"]),
    );

    await service.ask("tenant-1", REQUESTER, "سؤال", "all", 500);

    expect(queryExtract).toHaveBeenCalledWith("سؤال", {
      topK: 20,
      sourceIds: ["s1"],
    });
  });

  it("maps SANAD transport failures to 503", async () => {
    const queryExtract = jest
      .fn()
      .mockRejectedValue(
        new SanadError("SANAD unavailable (500)", 500, "boom"),
      );
    const service = new SanadService(makeClient({ queryExtract }), makeScope());

    await expect(
      service.ask("tenant-1", REQUESTER, "سؤال", "all"),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("maps a SANAD payload rejection (422) to 400", async () => {
    const queryExtract = jest
      .fn()
      .mockRejectedValue(
        new SanadError("SANAD rejected the payload", 422, "bad"),
      );
    const service = new SanadService(makeClient({ queryExtract }), makeScope());

    await expect(
      service.ask("tenant-1", REQUESTER, "سؤال", "all"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("describes the library from the real scope map", () => {
    const service = new SanadService(makeClient(), makeScope());

    const library = service.library();

    expect(library.totalSources).toBe(35);
    expect(library.branches).toHaveLength(8);
    expect(library.branches.find((b) => b.id === "nahw")).toEqual({
      id: "nahw",
      label: "النحو والإعراب",
      sourceCount: 9,
    });
    expect(library.engine).toEqual({ extractive: true, generation: false });
    expect(library.branches.reduce((s, b) => s + b.sourceCount, 0)).toBe(
      library.totalSources,
    );
  });

  it("passes engine transparency fields through from SANAD", async () => {
    const queryExtract = jest.fn().mockResolvedValue({
      passages: [],
      cited_chunk_ids: [],
      retrieval_ms: 9,
      reranker_used: "BAAI/bge-reranker-base",
      chunker_type: "hierarchical",
      query_expansion_enabled: true,
    });
    const service = new SanadService(makeClient({ queryExtract }), makeScope());

    const result = await service.ask("tenant-1", REQUESTER, "سؤال", "all");

    expect(result.engine).toEqual({
      chunkerType: "hierarchical",
      rerankerUsed: "BAAI/bge-reranker-base",
      queryExpansion: true,
    });
  });
});
