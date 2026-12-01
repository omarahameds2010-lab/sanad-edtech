"use client";

import { useParams } from "next/navigation";
import { QuickViewDrawer } from "../../components/QuickViewDrawer";

export default function CourseQuickViewPage() {
  const params = useParams<{ slug: string }>();
  return <QuickViewDrawer slug={params.slug} />;
}
