interface IconProps {
  className?: string;
  size?: number;
}

const base = (size = 20, className = "") => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className,
  "aria-hidden": true as const,
});

export function IconHome({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5" />
      <path d="M9.5 20.5v-6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6" />
    </svg>
  );
}

export function IconCube3D({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" />
      <path d="M12 12 4 7.5" />
      <path d="M12 12l8-4.5" />
      <path d="M12 12v9" />
    </svg>
  );
}

export function IconTrend({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M4 19h16" />
      <path d="M5 15.5 9.5 11l3.5 3 6-7" />
      <path d="M15.5 7H19v3.5" />
    </svg>
  );
}

export function IconPlan({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4.5h6" />
      <path d="M9 10h6" />
      <path d="M9 14h6" />
      <path d="M9 18h3.5" />
    </svg>
  );
}

export function IconSpeaker({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M5 9.5v5h3.5L13 18V6l-4.5 3.5H5Z" />
      <path d="M16.5 9.2a4.2 4.2 0 0 1 0 5.6" />
      <path d="M19 6.8a7.5 7.5 0 0 1 0 10.4" />
    </svg>
  );
}

export function IconPlay({ size, className }: IconProps) {
  return (
    <svg
      width={size ?? 20}
      height={size ?? 20}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M7.5 5.4c0-1.1 1.2-1.8 2.2-1.2l10 6.6c.9.6.9 1.8 0 2.4l-10 6.6c-1 .6-2.2-.1-2.2-1.2V5.4Z" />
    </svg>
  );
}

export function IconCamera({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.3-1.8h4.4L15.5 6h2A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  );
}

export function IconHand({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M9 11V6.5a1.25 1.25 0 0 1 2.5 0V11" />
      <path d="M11.5 10V5.5a1.25 1.25 0 0 1 2.5 0V11" />
      <path d="M14 10.5V7a1.25 1.25 0 0 1 2.5 0v6.5a5.5 5.5 0 0 1-5.5 5.5H10a5 5 0 0 1-4.3-2.5L4 13.5a1.3 1.3 0 0 1 2.2-1.4L8 14" />
    </svg>
  );
}

export function IconMic({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="9" y="3.5" width="6" height="10.5" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 18v3" />
      <path d="M9 21h6" />
    </svg>
  );
}

export function IconShield({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 3 5 6v6c0 4.6 3 7.8 7 9 4-1.2 7-4.4 7-9V6l-7-3Z" />
      <path d="M12 8.5v4" />
      <path d="M12 15.5h.01" />
    </svg>
  );
}

export function IconPhone({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M6.5 4.5h3l1.3 4-1.8 1.5a11 11 0 0 0 5 5l1.5-1.8 4 1.3v3a1.8 1.8 0 0 1-2 1.8A15 15 0 0 1 4.7 6.5a1.8 1.8 0 0 1 1.8-2Z" />
    </svg>
  );
}

export function IconShare({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 15V4" />
      <path d="m8 8 4-4 4 4" />
      <path d="M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" />
    </svg>
  );
}

export function IconChevronRight({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export function IconArrowLeft({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M19 12H5" />
      <path d="m11 6-6 6 6 6" />
    </svg>
  );
}

export function IconCheck({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="m5.5 12.5 4.2 4.2L18.5 7.5" />
    </svg>
  );
}

export function IconPlus({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconMinus({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M5 12h14" />
    </svg>
  );
}

export function IconBone({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M7.5 7.5a2 2 0 1 1 2.8-2.8l.9.9 3.2-3.2a2 2 0 1 1 2.8 2.8l-.9.9.9.9a2 2 0 1 1-2.8 2.8l-3.2-3.2-.9.9" />
      <path d="M16.5 16.5a2 2 0 1 1-2.8 2.8l-.9-.9-3.2 3.2a2 2 0 1 1-2.8-2.8l.9-.9-.9-.9a2 2 0 1 1 2.8-2.8l3.2 3.2.9-.9" />
      <path d="m9.5 14.5 5-5" />
    </svg>
  );
}

export function IconUser({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <circle cx="12" cy="8" r="3.8" />
      <path d="M5 19.5a7 7 0 0 1 14 0" />
    </svg>
  );
}

export function IconLogOut({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M9 20H5.5A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4H9" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

export function IconLock({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="5" y="11" width="14" height="9.5" rx="2" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </svg>
  );
}

export function IconUnlock({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="5" y="11" width="14" height="9.5" rx="2" />
      <path d="M8 11V7.5a4 4 0 0 1 7.6-1.7" />
    </svg>
  );
}

export function IconMail({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="m4.5 7 7.5 5.5L19.5 7" />
    </svg>
  );
}

export function IconCalendar({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" />
    </svg>
  );
}

export function IconAward({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <circle cx="12" cy="9" r="5" />
      <path d="m9 13.5-1.2 6.5 4.2-2.2 4.2 2.2-1.2-6.5" />
    </svg>
  );
}

export function IconEye({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

export function IconEyeOff({ size, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M3 3l18 18" />
      <path d="M10.6 6.2A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a16.8 16.8 0 0 1-3.3 4" />
      <path d="M6.4 8.2C3.9 10 2.5 12 2.5 12s3.5 6 9.5 6c1.5 0 2.8-.3 4-.9" />
    </svg>
  );
}
