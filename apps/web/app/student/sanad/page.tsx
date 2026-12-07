import SanadConsole from "@/app/components/sanad/SanadConsole";
import "@/app/components/sanad/sanad-console.css";

export const metadata = {
  title: "سند — مساحة الطالب",
};

export default function StudentSanadPage() {
  return (
    <div className="sc-canvas">
      <div
        className="lp-container"
        style={{ maxWidth: 1120, margin: "0 auto" }}
      >
        <SanadConsole role="student" />
      </div>
    </div>
  );
}
