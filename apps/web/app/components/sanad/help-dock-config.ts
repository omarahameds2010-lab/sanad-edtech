import { SALEH_COURSES } from "../../teachers/[slug]/teacher-space-data";

/**
 * The Help Dock belongs to Mr. Saleh Hussein's students only.
 *
 * `EnrollmentItem` (GET /api/v1/enrollments/me) carries no teacher field, so
 * the teacher is identified through the course list his teacher space already
 * owns in `teachers/[slug]/teacher-space-data.ts` — stable course slugs, never
 * the display name. The brief allows one config value for this identity.
 */
export const HELP_DOCK_COURSE_SLUGS: readonly string[] = SALEH_COURSES.map(
  (course) => course.slug,
);

/** localStorage flag for the one-time margin note. */
export const HELP_DOCK_INTRO_KEY = "sanad.helpDock.introSeen.v1";

/** No server-side cap exists on the question, so the panel applies this UI limit. */
export const ASK_MAX_LENGTH = 500;

/** Panel element ids shared by the dock (aria-controls) and the panel. */
export const ASK_PANEL_ID = "sanad-ask-panel";
export const ASK_PANEL_TITLE_ID = "sanad-ask-panel-title";

/**
 * The WhatsApp question slip's teacher identity.
 *
 * The number is never committed: Omar sets NEXT_PUBLIC_SALEH_WHATSAPP_NUMBER
 * locally (international digits, e.g. 2010xxxxxxxxx). Without it the
 * WhatsApp tab and the lesson line render nothing at all.
 */
export const SALEH_TEACHER_FIRST_NAME = "صالح";
export const SALEH_WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_SALEH_WHATSAPP_NUMBER?.trim() ?? "";

/** The slip's own element ids (aria-controls / aria-labelledby). */
export const SLIP_PANEL_ID = "saleh-question-slip";
export const SLIP_TITLE_ID = "saleh-question-slip-title";

/** UI cap on the question; the WhatsApp URL itself has no server cap. */
export const SLIP_MAX_LENGTH = 800;
export const SLIP_MIN_LENGTH = 3;
