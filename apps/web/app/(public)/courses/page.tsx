"use client";

import { Suspense } from "react";
import SiteHeader from "@/app/components/landing/SiteHeader";
import SiteFooter from "@/app/components/landing/SiteFooter";
import { CatalogPageContent } from "./components/CatalogPageContent";
import { CourseSkeleton } from "./components/CourseSkeleton";

export default function CoursesPage() {
  return (
    <>
      <SiteHeader />
      <Suspense
        fallback={
          <main className="cat-page" aria-busy="true">
            <div className="cat-grid">
              <CourseSkeleton count={3} />
            </div>
          </main>
        }
      >
        <CatalogPageContent />
      </Suspense>
      <SiteFooter />
    </>
  );
}
