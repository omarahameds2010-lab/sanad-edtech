import SanadConsole from "@/app/components/sanad/SanadConsole";
import "@/app/components/sanad/sanad-console.css";

export const metadata = {
  title: "سند — مساحة المعلم",
};

export default function TeacherSanadPage() {
  return (
    <section className="tx-shell">
      <SanadConsole role="teacher" />
    </section>
  );
}
