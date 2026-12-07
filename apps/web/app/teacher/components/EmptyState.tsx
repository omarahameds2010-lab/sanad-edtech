"use client";

import "./empty-state.css";

interface EmptyStateProps {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="lp-empty-state">
      <svg
        viewBox="0 0 120 80"
        width="120"
        height="80"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M18 58c14-22 32-22 42 0 10-22 28-22 42 0"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M30 20h60v34H30z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M30 20l30 17 30-17" stroke="currentColor" strokeWidth="2" />
        <circle cx="60" cy="64" r="3" fill="currentColor" />
      </svg>
      <div>
        <h3>
          <bdi>{title}</bdi>
        </h3>
        <p>
          <bdi>{body}</bdi>
        </p>
        {actionLabel && onAction ? (
          <button
            type="button"
            className="pub-btn pub-btn-primary"
            onClick={onAction}
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
