"use client";

import { useState } from "react";
import "./wizard.css";

export type WizardStepStatus = "done" | "current" | "not-added" | "incomplete";

export interface WizardStepDef {
  id: string;
  title: string;
  optional?: boolean;
  status?: WizardStepStatus;
}

interface WizardStepperProps {
  steps: WizardStepDef[];
  currentIndex: number;
  onSelect?: (index: number) => void;
  onBack?: () => void;
  onNext?: () => void;
  onSkip?: () => void;
  canBack?: boolean;
  canNext?: boolean;
  nextText?: string;
}

const STATUS_LABELS: Record<WizardStepStatus, string> = {
  done: "✓ تم",
  current: "الحالية",
  "not-added": "لم يُضَف",
  incomplete: "! غير مكتمل",
};

function stepStatus(
  step: WizardStepDef,
  index: number,
  currentIndex: number,
): WizardStepStatus {
  if (index === currentIndex) return "current";
  return step.status ?? (step.optional ? "not-added" : "incomplete");
}

function statusText(
  step: WizardStepDef,
  index: number,
  currentIndex: number,
): string {
  const status = stepStatus(step, index, currentIndex);
  if (status === "current")
    return index === currentIndex ? "الحالية" : STATUS_LABELS.current;
  return STATUS_LABELS[status];
}

export default function WizardStepper({
  steps,
  currentIndex,
  onSelect,
  onBack,
  onNext,
  onSkip,
  canBack = true,
  canNext = true,
  nextText,
}: WizardStepperProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const current = steps[currentIndex];
  const next = steps[currentIndex + 1];

  const renderStep = (step: WizardStepDef, index: number) => {
    const isDone =
      step.status === "done" ||
      stepStatus(step, index, currentIndex) === "done";
    return (
      <li
        key={step.id}
        className={[
          "lp-wizard-step",
          index === currentIndex ? "is-current" : "",
          isDone ? "is-done" : "",
          `is-${stepStatus(step, index, currentIndex)}`,
        ]
          .join(" ")
          .trim()}
        aria-current={index === currentIndex ? "step" : undefined}
      >
        {onSelect ? (
          <button
            type="button"
            className="lp-wizard-step-button"
            onClick={() => {
              onSelect(index);
              setSheetOpen(false);
            }}
            aria-current={index === currentIndex ? "step" : undefined}
          >
            <span className="lp-wizard-step-number" aria-hidden="true">
              {isDone ? "✓" : index + 1}
            </span>
            <span className="lp-wizard-step-title">{step.title}</span>
            <span className="lp-wizard-step-status">
              {statusText(step, index, currentIndex)}
            </span>
            {step.optional ? (
              <span className="lp-wizard-step-optional">اختياري</span>
            ) : null}
          </button>
        ) : (
          <span className="lp-wizard-step-button">
            <span className="lp-wizard-step-number" aria-hidden="true">
              {isDone ? "✓" : index + 1}
            </span>
            <span className="lp-wizard-step-title">{step.title}</span>
            <span className="lp-wizard-step-status">
              {statusText(step, index, currentIndex)}
            </span>
            {step.optional ? (
              <span className="lp-wizard-step-optional">اختياري</span>
            ) : null}
          </span>
        )}
      </li>
    );
  };

  return (
    <nav className="lp-wizard" aria-label="خطوات الدرس">
      <div className="lp-wizard-mobile">
        <button
          type="button"
          className="lp-wizard-mobile-toggle"
          onClick={() => setSheetOpen((v) => !v)}
          aria-expanded={sheetOpen}
          aria-controls="lp-wizard-sheet"
        >
          الخطوة {currentIndex + 1} من {steps.length} · {current?.title ?? ""}
        </button>
        <div className="lp-wizard-progress" aria-hidden="true">
          {steps.map((step, index) => (
            <span
              key={step.id}
              className={[
                "lp-wizard-segment",
                index <= currentIndex ? "is-active" : "",
                index < currentIndex ? "is-done" : "",
              ]
                .join(" ")
                .trim()}
            />
          ))}
        </div>
        <p className="lp-wizard-next-mobile">
          {next
            ? `التالي: ${next.title}${next.optional ? " (اختياري)" : ""}`
            : "آخر خطوة"}
        </p>
      </div>

      {sheetOpen ? (
        <div
          className="lp-wizard-sheet"
          id="lp-wizard-sheet"
          role="dialog"
          aria-label="خطوات الدرس"
        >
          <div className="lp-wizard-sheet-head">
            <strong>خطوات الدرس</strong>
            <button
              type="button"
              className="pub-btn"
              onClick={() => setSheetOpen(false)}
            >
              إغلاق
            </button>
          </div>
          <ol className="lp-wizard-steps lp-wizard-sheet-steps">
            {steps.map((s, i) => renderStep(s, i))}
          </ol>
        </div>
      ) : null}

      <ol className="lp-wizard-steps">
        {steps.map((s, i) => renderStep(s, i))}
      </ol>

      <p className="lp-wizard-current">
        الخطوة {currentIndex + 1} من {steps.length}: {current?.title}
      </p>

      <p className="lp-wizard-next" aria-live="polite">
        {next
          ? `التالي: ${next.title}${next.optional ? " (اختياري)" : ""}. ${nextText ?? ""}`
          : "آخر خطوة: راجع الملخص واضغط نشر الدرس."}
      </p>

      <div className="lp-wizard-actions">
        <button
          type="button"
          className="pub-btn"
          disabled={!canBack}
          onClick={onBack}
        >
          رجوع
        </button>
        {current?.optional ? (
          <button type="button" className="pub-btn" onClick={onSkip ?? onNext}>
            تخطّي
          </button>
        ) : null}
        <button
          type="button"
          className="pub-btn pub-btn-primary"
          disabled={!canNext}
          onClick={onNext}
        >
          {next ? "التالي" : "آخر خطوة"}
        </button>
      </div>
    </nav>
  );
}
