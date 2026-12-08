import StudentCommandRegistrar from "./StudentCommandRegistrar";
import StudentDock from "./components/StudentDock";
import StudentHelpDock from "@/app/components/sanad/StudentHelpDock";
import DemoBanner from "@/app/components/demo/DemoBanner";
import "@/app/components/sanad/student-help-dock.css";

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="student-shell">
      <StudentCommandRegistrar />
      <StudentDock />
      <main
        className="lp-container student-main"
        style={{ paddingTop: 24, paddingBottom: 64 }}
      >
        <DemoBanner />
        {children as any}
      </main>
      <StudentHelpDock />
    </div>
  );
}
