import { notFound } from "next/navigation";
import TeacherSpaceContent from "./TeacherSpaceContent";
import SiteFooter from "@/app/components/landing/SiteFooter";

const SPACES: Record<
  string,
  { name: string; tagline: string; bio: string }
> = {
  "ahmed-gamal": {
    name: "مستر أحمد جمال",
    tagline: "اللغة العربية مش حفظ… فهم، تدريب، ودرجة.",
    bio: "اللغة العربية للمرحلة الثانوية — مسارات ترم وشهر لتانية بكالوريا وأولى ثانوي، بشرح يبني القاعدة وتدريب على نمط الامتحان.",
  },
  "saleh-hussein": {
    name: "الأستاذ صالح حسين",
    tagline: "جوكر اللغة العربية",
    bio: "نحو وبلاغة ونصوص للمرحلة الإعدادية — شرح يوصّل القاعدة من غير حفظ أعمى، وتدريب مستمر يراجع معاك نقاط التحسين قبل الامتحان.",
  },
};

export function generateStaticParams() {
  return Object.keys(SPACES).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const space = SPACES[slug];
  if (!space) return {};
  return {
    title: `${space.name} — ${space.tagline}`,
    description: space.bio,
  };
}

export default async function TeacherSpacePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!SPACES[slug]) notFound();

  return (
    <>
      <TeacherSpaceContent teacherSlug={slug} />
      <SiteFooter />
    </>
  );
}
