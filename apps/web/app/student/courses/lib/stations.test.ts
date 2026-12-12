import { describe, expect, it } from "vitest";
import type {
  StructureLesson,
  StudentAssignmentView,
  StudentExamView,
  StudentLesson,
} from "@/app/lib/api";
import {
  buildStations,
  formatStationScore,
  normalizeExcellenceThreshold,
  previousStationHint,
  resumeMinute,
  starCountLabel,
  stationCountLabel,
  stationCtaLabel,
  stationGroups,
  stationStarCount,
  stationStatusLabel,
} from "./stations";
import type { CurriculumTask } from "./curriculum";

function lesson(
  over: Partial<StructureLesson> & { id: string },
): StructureLesson {
  return {
    title: over.id,
    type: "VIDEO",
    orderIndex: 0,
    duration: null,
    lockStatus: "UNLOCKED",
    unlockType: "NONE",
    ...over,
  };
}

function task(
  over: Partial<StructureLesson> & { id: string },
  details?: CurriculumTask["details"],
  sectionId = "s1",
  sectionTitle = "Station one",
  sectionOrderIndex = 0,
): CurriculumTask {
  return {
    lesson: lesson(over),
    sectionId,
    sectionTitle,
    sectionOrderIndex,
    details,
  };
}

function examView(over: Partial<StudentExamView> = {}): StudentExamView {
  return {
    id: "e1",
    title: "Exam",
    timerMinutes: 70,
    passingScore: 60,
    maxAttempts: 2,
    showResults: true,
    showCorrectAnswers: false,
    status: "PUBLISHED",
    lessonId: "l1",
    questions: [],
    questionCount: 0,
    studentAttemptCount: 0,
    canAttempt: true,
    activeAttempt: null,
    ...over,
  };
}

function assignmentView(
  over: Partial<StudentAssignmentView> = {},
): StudentAssignmentView {
  return {
    id: "a1",
    title: "Homework",
    timerMinutes: 300,
    passingScore: null,
    maxAttempts: 1,
    allowLateSubmission: true,
    status: "PUBLISHED",
    lessonId: "l1",
    studentAttemptCount: 0,
    canAttempt: true,
    activeSubmission: null,
    ...over,
  };
}

function studentLesson(
  lessonId: string,
  over: Partial<StudentLesson> = {},
): StudentLesson {
  return {
    lesson: {
      id: lessonId,
      title: lessonId,
      type: "VIDEO",
      description: null,
      duration: 720,
      orderIndex: 0,
      status: "PUBLISHED",
    },
    access: { isLocked: false, unlockType: "NONE", lockStatus: "UNLOCKED" },
    assignment: null,
    exam: null,
    videos: [],
    ...over,
  };
}

function completedVideo(id: string): CurriculumTask["details"] {
  return {
    studentLesson: studentLesson(id, {
      progress: {
        lessonId: id,
        watchedSeconds: 720,
        lastPosition: 720,
        completed: true,
        completedAt: "2026-12-01T00:00:00.000Z",
      },
    }),
  };
}

function partialVideo(id: string, lastPosition: number): CurriculumTask["details"] {
  return {
    studentLesson: studentLesson(id, {
      progress: {
        lessonId: id,
        watchedSeconds: lastPosition,
        lastPosition,
        completed: false,
        completedAt: null,
      },
    }),
  };
}

function finishedAssignment(
  bestScore: number | null = null,
): CurriculumTask["details"] {
  return {
    assignmentView: assignmentView({
      studentAttemptCount: 1,
      activeSubmission: null,
      canAttempt: false,
      bestScore,
    }),
  };
}

function finishedExam(
  bestScore: number | null = null,
): CurriculumTask["details"] {
  return {
    examView: examView({
      studentAttemptCount: 1,
      activeAttempt: null,
      canAttempt: false,
      bestScore,
    }),
  };
}

function fullStation(
  sectionId: string,
  title: string,
  order: number,
  videoDetails: CurriculumTask["details"],
  assignmentDetails: CurriculumTask["details"] = undefined,
  examDetails: CurriculumTask["details"] = undefined,
): CurriculumTask[] {
  return [
    task({ id: `${sectionId}-video` }, videoDetails, sectionId, title, order),
    task(
      { id: `${sectionId}-homework`, type: "ASSIGNMENT" },
      assignmentDetails,
      sectionId,
      title,
      order,
    ),
    task(
      { id: `${sectionId}-exam`, type: "EXAM" },
      examDetails,
      sectionId,
      title,
      order,
    ),
  ];
}

describe("station map model", () => {
  it("reads the three steps from the server tasks", () => {
    const stations = buildStations(
      fullStation(
        "s1",
        "Station one",
        0,
        completedVideo("v1"),
        finishedAssignment(),
        finishedExam(),
      ),
      "course",
    );

    expect(stations).toHaveLength(1);
    expect(stations[0].steps.map((step) => step.kind)).toEqual([
      "lesson",
      "homework",
      "exam",
    ]);
    expect(stations[0].steps.every((step) => step.done)).toBe(true);
    expect(stations[0].finishedCount).toBe(3);
    expect(stations[0].state).toBe("done");
  });

  it("does not stamp a station while any task is still unfinished", () => {
    const stations = buildStations(
      [
        ...fullStation(
          "s1",
          "Station one",
          0,
          completedVideo("v1"),
          finishedAssignment(),
          finishedExam(),
        ),
        ...fullStation(
          "s2",
          "Station two",
          1,
          partialVideo("v2", 750),
          finishedAssignment(),
          finishedExam(),
        ),
      ],
      "course",
    );

    expect(stations[0].state).toBe("done");
    expect(stations[1].state).toBe("active");
    expect(stations[1].finishedCount).toBe(2);
    expect(stations[1].currentStep?.kind).toBe("lesson");
  });

  it("labels the current video by the server's saved minute", () => {
    const stations = buildStations(
      fullStation(
        "s1",
        "Station one",
        0,
        partialVideo("v1", 750),
        finishedAssignment(),
        finishedExam(),
      ),
      "course",
    );

    expect(resumeMinute(stations[0].tasks[0])).toBe(12);
    expect(stations[0].cta?.label).toBe("كمّل من الدقيقة 12");
    expect(stations[0].cta?.href).toBe(
      "/student/lessons/s1-video?course=course",
    );
  });

  it("does not claim a resume minute for untouched or completed video", () => {
    const untouched = task({ id: "v1" }, undefined);
    expect(resumeMinute(untouched)).toBeNull();

    const completed = task({ id: "v2" }, completedVideo("v2"));
    expect(resumeMinute(completed)).toBeNull();
  });

  it("shows missing authored steps instead of inventing them", () => {
    const stations = buildStations(
      [
        task(
          { id: "s1-video" },
          completedVideo("s1-video"),
          "s1",
          "Intro",
          0,
        ),
      ],
      "course",
    );

    expect(stations[0].isFull).toBe(false);
    expect(stations[0].steps.map((step) => step.state)).toEqual([
      "done",
      "missing",
      "missing",
    ]);
    expect(stations[0].state).toBe("done");
  });

  it("keeps several videos in one lesson step and requires all of them", () => {
    const stations = buildStations(
      [
        task(
          { id: "v1" },
          completedVideo("v1"),
          "s1",
          "Station one",
          0,
        ),
        task(
          { id: "v2" },
          partialVideo("v2", 120),
          "s1",
          "Station one",
          0,
        ),
      ],
      "course",
    );

    const lessonStep = stations[0].steps[0];
    expect(lessonStep.tasks).toHaveLength(2);
    expect(lessonStep.done).toBe(false);
    expect(stations[0].state).toBe("active");
  });

  it("points an upcoming station at the previous station's pending step", () => {
    const stations = buildStations(
      [
        ...fullStation(
          "s1",
          "Station one",
          0,
          completedVideo("v1"),
          undefined,
          finishedExam(),
        ),
        ...fullStation(
          "s2",
          "Station two",
          1,
          partialVideo("v2", 60),
        ),
      ],
      "course",
    );

    expect(stations[0].state).toBe("active");
    expect(previousStationHint(stations, 1)).toBe(
      "حل واجب المحطة اللي قبلها.",
    );
  });

  it("awards a star only from real scores that meet the course threshold", () => {
    const tasks = fullStation(
      "s1",
      "Station one",
      0,
      completedVideo("v1"),
      finishedAssignment(90),
      finishedExam(80),
    );

    const at85 = buildStations(tasks, "course", undefined, {
      excellenceThreshold: 85,
    });
    expect(at85[0].score).toEqual({
      homework: 90,
      exam: 80,
      best: 85,
      basis: "average",
    });
    expect(at85[0].starred).toBe(true);

    const at86 = buildStations(tasks, "course", undefined, {
      excellenceThreshold: 86,
    });
    expect(at86[0].starred).toBe(false);
  });

  it("never stars an unfinished station even when its scores are high", () => {
    const stations = buildStations(
      fullStation(
        "s1",
        "Station one",
        0,
        partialVideo("v1", 60),
        finishedAssignment(100),
        finishedExam(100),
      ),
      "course",
      undefined,
      { excellenceThreshold: 85 },
    );

    expect(stations[0].state).toBe("active");
    expect(stations[0].score.best).toBe(100);
    expect(stations[0].starred).toBe(false);
  });

  it("keeps an ungraded half honest and does not invent a star", () => {
    const stations = buildStations(
      fullStation(
        "s1",
        "Station one",
        0,
        completedVideo("v1"),
        finishedAssignment(90),
        finishedExam(),
      ),
      "course",
    );

    expect(stations[0].score).toEqual({
      homework: 90,
      exam: null,
      best: 90,
      basis: "single",
    });
    expect(stations[0].starred).toBe(false);
    expect(stations[0].score.basis).toBe("single");
  });

  it("formats only real scores and labels the quiet star counter", () => {
    expect(formatStationScore(null)).toBeNull();
    expect(formatStationScore(85)).toBe("85%");
    expect(formatStationScore(84.5)).toBe("84.5%");
    expect(starCountLabel(1)).toBe("نجمة واحدة");
    expect(starCountLabel(2)).toBe("نجمتان");
    expect(starCountLabel(4)).toBe("4 نجوم");
    expect(starCountLabel(11)).toBe("11 نجمة");
  });

  it("counts only stations that actually earned a star", () => {
    const stations = buildStations(
      [
        ...fullStation(
          "s1",
          "Starred",
          0,
          completedVideo("v1"),
          finishedAssignment(95),
          finishedExam(90),
        ),
        ...fullStation(
          "s2",
          "Not starred",
          1,
          completedVideo("v2"),
          finishedAssignment(70),
          finishedExam(75),
        ),
      ],
      "course",
      undefined,
      { excellenceThreshold: 85 },
    );

    expect(stationStarCount(stations)).toBe(1);
    expect(stations[0].starred).toBe(true);
    expect(stations[1].starred).toBe(false);
  });

  it("defaults the threshold to the product value and clamps bad input", () => {
    expect(normalizeExcellenceThreshold(undefined)).toBe(85);
    expect(normalizeExcellenceThreshold(-10)).toBe(0);
    expect(normalizeExcellenceThreshold(140)).toBe(100);
  });

  it("groups long courses into doors and leaves short courses in one group", () => {
    const short = buildStations(
      fullStation("s1", "One", 0, completedVideo("v1")),
      "course",
    );
    expect(stationGroups(short)).toEqual([
      { key: "all", label: "", stations: short },
    ]);

    const long = buildStations(
      [0, 1, 2, 3, 4].flatMap((order) =>
        fullStation(
          `s${order + 1}`,
          `Station ${order + 1}`,
          order,
          completedVideo(`v${order + 1}`),
        ),
      ),
      "course",
    );
    const groups = stationGroups(long);
    expect(groups).toHaveLength(2);
    expect(groups[0].label).toBe("الباب الأول");
    expect(groups[1].label).toBe("الباب الثاني");
    expect(groups[0].stations).toHaveLength(4);
    expect(groups[1].stations).toHaveLength(1);
  });

  it("has stable status and count labels", () => {
    expect(stationStatusLabel("done")).toBe("خلصت");
    expect(stationStatusLabel("active")).toBe("انت هنا");
    expect(stationStatusLabel("upcoming")).toBe("المحطة الجاية");
    expect(stationCountLabel(1)).toBe("محطة واحدة");
    expect(stationCountLabel(2)).toBe("محطتان");
    expect(stationCountLabel(3)).toBe("3 محطات");
    expect(stationCountLabel(11)).toBe("11 محطة");
  });

  it("is explicit about the CTA verb for homework and exams", () => {
    const homework = task(
      { id: "a1", type: "ASSIGNMENT" },
      { assignmentView: assignmentView({ activeSubmission: { id: "sub1" } as never }) },
    );
    const exam = task(
      { id: "e1", type: "EXAM" },
      { examView: examView({ activeAttempt: { id: "att1" } as never }) },
    );

    expect(stationCtaLabel(homework, "homework")).toBe("كمّل الواجب");
    expect(stationCtaLabel(exam, "exam")).toBe("كمّل الامتحان");
  });
});
