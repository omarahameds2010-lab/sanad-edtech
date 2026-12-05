"use client";

import "./wizard.css";

export interface WizardStepDef {
  id: string;
  title: string;
  optional?: boolean;
}

interface WizardStepperProps {
  steps: WizardStepDef[];
  currentIndex: number;
  onSelect?: (index: number) => void;
  onBack?: () => void;
  onNext?: () => void;
  canBack?: boolean;
  canNext?: boolean;
  nextText?: string;
}

export default function WizardStepper({
  steps,
  currentIndex,
  onSelect,
  onBack,
  onNext,
  canBack = true,
  canNext = true,
  nextText,
}: WizardStepperProps) {
  const current = steps[currentIndex];
  const next = steps[currentIndex + 1];

  return (
    <nav className="lp-wizard" aria-label="خطوات الدرس">
      <ol className="lp-wizard-steps">
        {steps.map((step, index) => (
          <li
            key={step.id}
            className={
              index === currentIndex
                ? "lp-wizard-step is-current"
                : "lp-wizard-step"
            }
            aria-current={index === currentIndex ? "step" : undefined}
          >
            {onSelect ? (
              <button
                type="button"
                className="lp-wizard-step-button"
                onClick={() => onSelect(index)}
                aria-current={index === currentIndex ? "step" : undefined}
              >
                <span className="lp-wizard-step-number">{index + 1}</span>
                <span className="lp-wizard-step-title">{step.title}</span>
                {step.optional ? (
                  <span className="lp-wizard-step-optional">اختياري</span>
                ) : null}
              </button>
            ) : (
              <span className="lp-wizard-step-button">
                <span className="lp-wizard-step-number">{index + 1}</span>
                <span className="lp-wizard-step-title">{step.title}</span>
                {step.optional ? (
                  <span className="lp-wizard-step-optional">اختياري</span>
                ) : null}
              </span>
            )}
          </li>
        ))}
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
