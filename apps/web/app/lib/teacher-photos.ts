export const AHMED_GAMAL_PHOTO_SRC = "/client_profile_Ahmed_Gamal_professional_brand_attire.png";
export const SALEH_HUSSEIN_PHOTO_SRC = "/saleh_profile_portrait_corrected.png";
export const SALEH_TEACHER_BANNER_SRC = "/saleh_teacher_banner_hamza_yaa.png";

const AHMED_GAMAL_NAMES = new Set([
  "مستر أحمد جمال",
  "أحمد جمال",
  "ahmed gamal",
  "mr. ahmed gamal",
  "mr ahmed gamal",
]);

export interface TeacherPhotoIdentity {
  slug?: string | null;
  tenantSlug?: string | null;
  name?: string | null;
  teacherName?: string | null;
  id?: string | null;
}

export function isAhmedGamal(teacher: TeacherPhotoIdentity): boolean {
  const slug = (teacher.slug ?? teacher.tenantSlug ?? teacher.id ?? "").toLowerCase().trim();
  if (slug === "ahmed-gamal") return true;

  const name = (teacher.name ?? teacher.teacherName ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  return AHMED_GAMAL_NAMES.has(name);
}

/** Return a real teacher photo when known; caller keeps initial fallback otherwise. */
export function teacherPhotoSrc(teacher: TeacherPhotoIdentity): string | null {
  return isAhmedGamal(teacher) ? AHMED_GAMAL_PHOTO_SRC : null;
}
