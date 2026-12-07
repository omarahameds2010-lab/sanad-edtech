import { describe, expect, it } from "vitest";
import {
  allCitations,
  branchLabel,
  buildEvidenceMarkdown,
  citationText,
  consoleSearch,
  evidenceFileName,
  formatLatency,
  highlightSegments,
  historyKey,
  materialKindLabel,
  materialStatusLabel,
  materialStatusTone,
  normalizeArabic,
  parseConsoleParams,
  pushRecent,
  queryTokens,
  readHistory,
  relativeScore,
  statusLabel,
  statusTone,
  validBranch,
} from "./sanad-console-utils";

describe("SANAD console helpers", () => {
  it("resolves Arabic branch labels", () => {
    expect(branchLabel("nahw")).toBe("النحو والإعراب");
    expect(branchLabel("misc")).toBe("متفرقات");
    expect(branchLabel("missing")).toBe("missing");
  });

  it("formats latency in both millisecond and second ranges", () => {
    expect(formatLatency(267)).toBe("267 م.ث");
    expect(formatLatency(1500)).toBe("1.5 ث");
    expect(formatLatency(Number.NaN)).toBe("—");
  });

  it("scales a passage score against the best passage", () => {
    expect(relativeScore(0.5, 1)).toBe(50);
    expect(relativeScore(2, 1)).toBe(100);
    expect(relativeScore(1, 0)).toBe(0);
  });

  it("maps service states to a tone and honest Arabic label", () => {
    expect(statusTone(null)).toBe("checking");
    expect(statusLabel(null)).toBe("جارٍ فحص الخدمة…");
    expect(
      statusTone({ status: "ok", qdrantOk: true, dbOk: true, latencyMs: 3 }),
    ).toBe("online");
    expect(
      statusLabel({ status: "ok", qdrantOk: true, dbOk: true, latencyMs: 3 }),
    ).toBe("الخدمة متصلة");
    expect(
      statusTone({
        status: "degraded",
        qdrantOk: false,
        dbOk: true,
        latencyMs: 3,
      }),
    ).toBe("degraded");
    expect(
      statusLabel({
        status: "down",
        qdrantOk: false,
        dbOk: false,
        latencyMs: 3,
      }),
    ).toBe("الخدمة غير متاحة");
  });

  it("builds a stable citation string from the real identifiers", () => {
    expect(citationText("nahw_thanaweya_v1", "nahw_thanaweya_v1::12")).toBe(
      "nahw_thanaweya_v1 · nahw_thanaweya_v1::12",
    );
  });

  it("joins a whole evidence set into one citation per line", () => {
    expect(
      allCitations([
        { source_id: "s1", chunk_id: "s1::0" },
        { source_id: "s2", chunk_id: "s2::3" },
      ]),
    ).toBe("s1 · s1::0\ns2 · s2::3");
  });

  it("normalizes Arabic variants without pretending to stem", () => {
    expect(normalizeArabic("الفَاعِلُ")).toBe("الفاعل");
    expect(normalizeArabic("إعراب")).toBe("اعراب");
    expect(normalizeArabic("مدرسة")).toBe("مدرسه");
  });

  it("keeps only meaningful query words", () => {
    expect(queryTokens("ما هو إعراب الفاعل في الجملة؟")).toEqual([
      "اعراب",
      "الفاعل",
      "الجمله",
    ]);
    expect(queryTokens("من في على")).toEqual([]);
  });

  it("flags matching words when splitting a passage", () => {
    const segments = highlightSegments(
      "إعراب الفاعل مرفوع",
      queryTokens("ما إعراب الفاعل"),
    );
    const matches = segments
      .filter((segment) => segment.match)
      .map((segment) => segment.text);
    expect(matches).toEqual(["إعراب", "الفاعل"]);
    expect(segments.map((segment) => segment.text).join("")).toBe(
      "إعراب الفاعل مرفوع",
    );
  });

  it("keeps recent questions unique, newest first, capped", () => {
    let list: string[] = [];
    for (const question of ["س1", "س2", "س3", "س1"]) {
      list = pushRecent(list, question, 3);
    }
    expect(list).toEqual(["س1", "س3", "س2"]);
    expect(pushRecent(list, "   ")).toEqual(list);
  });

  it("reads history defensively from storage", () => {
    const good = { getItem: () => JSON.stringify(["س1", 5, "س2"]) };
    expect(readHistory(good, historyKey("student"))).toEqual(["س1", "س2"]);
    expect(readHistory({ getItem: () => "{broken" }, "k")).toEqual([]);
    expect(readHistory(null, "k")).toEqual([]);
    expect(historyKey("teacher")).toBe("sanad:history:teacher");
  });

  it("exports only what SANAD returned, with citations", () => {
    const md = buildEvidenceMarkdown({
      question: "ما إعراب الفاعل؟",
      branch: "nahw",
      retrievalMs: 433.7,
      engine: {
        chunkerType: "hierarchical",
        rerankerUsed: "none",
        queryExpansion: false,
      },
      passages: [
        {
          source_id: "nahw_thanaweya_v1",
          chunk_id: "nahw_thanaweya_v1::parent::3",
          branch: "nahw",
          score: 0.0161,
          text: "الفاعل مرفوع\nبعلامة الرفع",
        },
      ],
      exportedAt: new Date("2026-12-07T10:00:00Z"),
    });

    expect(md).toContain("# سند — أدلة مسترجعة");
    expect(md).toContain("**السؤال:** ما إعراب الفاعل؟");
    expect(md).toContain("النحو والإعراب");
    expect(md).toContain("إعادة ترتيب: بدون");
    expect(md).toContain("> الفاعل مرفوع\n> بعلامة الرفع");
    expect(md).toContain(
      "الاستشهاد: `nahw_thanaweya_v1 · nahw_thanaweya_v1::parent::3`",
    );
    expect(md).toContain("2026-12-07T10:00:00.000Z");
    expect(md.endsWith("\n")).toBe(true);
  });

  it("exports an honest empty state and a sortable file name", () => {
    const md = buildEvidenceMarkdown({
      question: "سؤال",
      branch: "all",
      retrievalMs: 0,
      passages: [],
      exportedAt: new Date("2026-12-07T10:00:00Z"),
    });
    expect(md).toContain("_لا توجد أدلة مسترجعة لهذا السؤال._");
    expect(evidenceFileName(new Date("2026-12-07T09:05:00"))).toBe(
      "sanad-evidence-20261207-0905.md",
    );
  });

  it("labels material kinds and statuses in Arabic", () => {
    expect(materialKindLabel("LESSON")).toBe("درس");
    expect(materialKindLabel("VIDEO")).toBe("فيديو شرح");
    expect(materialKindLabel("STUDENT_WORK")).toBe("إجابة طالب");
    expect(materialStatusLabel("INGESTED")).toBe("مُفهرسة");
    expect(materialStatusTone("INGESTED")).toBe("ok");
    expect(materialStatusTone("FAILED")).toBe("error");
    expect(materialStatusTone("ARCHIVED")).toBe("muted");
  });

  it("round-trips shareable console state through the URL", () => {
    const search = consoleSearch("nahw", "ما الفرق بين الحال والتمييز؟");
    expect(search).toContain("branch=nahw");
    expect(parseConsoleParams(search)).toEqual({
      branch: "nahw",
      question: "ما الفرق بين الحال والتمييز؟",
    });

    expect(consoleSearch("all")).toBe("?branch=all");
    expect(parseConsoleParams("?branch=all")).toEqual({
      branch: "all",
      question: null,
    });
    expect(parseConsoleParams("")).toEqual({ branch: null, question: null });
  });

  it("accepts only real branches from a shared link", () => {
    expect(validBranch("nahw")).toBe("nahw");
    expect(validBranch("lms")).toBe("lms");
    expect(validBranch("not-a-branch")).toBeNull();
    expect(validBranch(null)).toBeNull();
  });
});
