"use client";

import { useEffect, useRef, useState } from "react";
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
  done: "تم",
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
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const previousIndex = useRef<number | null>(null);
  const current = steps[currentIndex];
  const next = steps[currentIndex + 1];
  const doneBeforeCurrent = steps.filter(
    (step, index) =>
      index < currentIndex && stepStatus(step, index, currentIndex) === "done",
  ).length;
  const progressPercent = Math.round(
    ((doneBeforeCurrent + 0.5) / steps.length) * 100,
  );

  useEffect(() => {
    if (previousIndex.current === null) {
      previousIndex.current = currentIndex;
      return;
    }
    if (previousIndex.current === currentIndex) return;
    previousIndex.current = currentIndex;
    const panel = document.getElementById(`wizard-step-${currentIndex}`);
    const heading = panel?.querySelector<HTMLElement>("h2");
    if (!heading) return;
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    heading.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
  }, [currentIndex]);

  const renderStep = (step: WizardStepDef, index: number) => {
    const isDone =
      index !== currentIndex &&
      (step.status === "done" ||
        stepStatus(step, index, currentIndex) === "done");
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
            <span className="lp-wizard-step-number lp-tnum" aria-hidden="true">
              {isDone ? "✓" : index + 1}
            </span>
            <span className="lp-wizard-step-title">
              <bdi>{step.title}</bdi>
            </span>
            <span className="lp-wizard-step-status">
              {statusText(step, index, currentIndex)}
            </span>
            {step.optional ? (
              <span className="lp-wizard-step-optional">اختياري</span>
            ) : null}
          </button>
        ) : (
          <span className="lp-wizard-step-button">
            <span className="lp-wizard-step-number lp-tnum" aria-hidden="true">
              {isDone ? "✓" : index + 1}
            </span>
            <span className="lp-wizard-step-title">
              <bdi>{step.title}</bdi>
            </span>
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
          ref={toggleRef}
          type="button"
          className="lp-wizard-mobile-toggle"
          onClick={() => setSheetOpen((v) => !v)}
          aria-expanded={sheetOpen}
          aria-controls="lp-wizard-sheet"
        >
          الخطوة {currentIndex + 1} من {steps.length} ·{" "}
          <bdi>{current?.title ?? ""}</bdi>
        </button>
        <div className="lp-wizard-progress" aria-hidden="true">
          {steps.map((step, index) => {
            const status = stepStatus(step, index, currentIndex);
            return (
              <span
                key={step.id}
                className={[
                  "lp-wizard-segment",
                  `is-${status}`,
                  index < currentIndex && status === "done" ? "is-done" : "",
                  index === currentIndex ? "is-active" : "",
                ]
                  .join(" ")
                  .trim()}
              />
            );
          })}
        </div>
        <p className="lp-wizard-next-mobile">
          {next ? (
            <>
              التالي: <bdi>{next.title}</bdi>
              {next.optional ? " (اختياري)" : ""}
            </>
          ) : (
            "آخر خطوة"
          )}
        </p>
      </div>

      {sheetOpen ? (
        <div
          className="lp-wizard-sheet"
          id="lp-wizard-sheet"
          role="dialog"
          aria-label="خطوات الدرس"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setSheetOpen(false);
              toggleRef.current?.focus();
            }
          }}
        >
          <div className="lp-wizard-sheet-head">
            <strong>خطوات الدرس</strong>
            <button
              type="button"
              className="pub-btn"
              onClick={() => {
                setSheetOpen(false);
                toggleRef.current?.focus();
              }}
            >
              إغلاق
            </button>
          </div>
          <ol className="lp-wizard-steps lp-wizard-sheet-steps">
            {steps.map((s, i) => renderStep(s, i))}
          </ol>
        </div>
      ) : null}

      <ol
        className="lp-wizard-steps"
        style={
          { "--lp-progress": progressPercent / 100 } as React.CSSProperties
        }
      >
        {steps.map((s, i) => renderStep(s, i))}
      </ol>

      <p className="lp-wizard-current">
        الخطوة {currentIndex + 1} من {steps.length}: <bdi>{current?.title}</bdi>
      </p>

      <p className="lp-wizard-next" aria-live="polite">
        {next ? (
          <>
            التالي: <bdi>{next.title}</bdi>
            {next.optional ? " (اختياري)" : ""}. {nextText ?? ""}
          </>
        ) : (
          "آخر خطوة: راجع الملخص واضغط نشر الدرس."
        )}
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
          <button
            type="button"
            className="lp-wizard-skip"
            onClick={onSkip ?? onNext}
          >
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
