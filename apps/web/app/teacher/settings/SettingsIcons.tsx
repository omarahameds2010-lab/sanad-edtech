export type SettingsIconProps = {
  size?: number;
  className?: string;
  strokeWidth?: number;
};

function base({ size = 18, className, strokeWidth = 1.7 }: SettingsIconProps) {
  return {
    "aria-hidden": true,
    className,
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
}

export function SearchIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function BuildingIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 7h8" />
      <path d="M8 12h8" />
      <path d="M8 17h5" />
    </svg>
  );
}

export function LinkIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

export function ShieldIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function EyeIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function LockIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export function CopyIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function WhatsAppIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <path d="M7 11.5c-.6 0-1.2.5-1.2 1.2 0 .7.5 1.2 1.2 1.2h1.6l.8 2.4c.2.6.9.9 1.5.6l1.6-.9c.5-.3 1.1-.3 1.6 0 .5.3 1.1.3 1.6 0l1.6-.9c.6-.3 1.2-.6 1.5-.6l.8 2.4h1.6c.7 0 1.2.5 1.2 1.2 0 .7-.5 1.2-1.2 1.2h-2.9a1.2 1.2 0 0 0-1.2-1.2c0-.7.5-1.2 1.2-1.2h1.6l.8-2.4c.2-.6.9-.9 1.5-.6l1.6.9c.5.3 1.1.3 1.6 0 .5-.3 1.1-.3 1.6 0l1.6.9c.6.3 1.2.6 1.5.6l.8-2.4h2.9c.7 0 1.2.5 1.2 1.2 0 .7-.5 1.2-1.2 1.2h-3.1c-.7 0-1.2-.5-1.2-1.2z" />
    </svg>
  );
}

export function ExternalIcon(props: SettingsIconProps) {
  return (
    <svg {...base(props)}>
      <path d="M14 4h6v6" />
      <path d="M20 4 10 14" />
      <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
    </svg>
  );
}
