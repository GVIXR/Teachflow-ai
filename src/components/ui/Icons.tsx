import type { ReactNode } from "react";

interface IconProps {
  size?: number;
  className?: string;
}

function Svg({
  size = 16,
  className,
  children,
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 9.5L10 3.5L17 9.5V16.5H12.5V12H7.5V16.5H3V9.5Z" />
    </Svg>
  );
}

export function GridIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="3" width="6" height="6" rx="1.2" />
      <rect x="11" y="3" width="6" height="6" rx="1.2" />
      <rect x="3" y="11" width="6" height="6" rx="1.2" />
      <rect x="11" y="11" width="6" height="6" rx="1.2" />
    </Svg>
  );
}

export function SparkQuizIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="2.5" width="12" height="15" rx="1.5" />
      <path d="M7.5 7.5H12.5M7.5 11H12.5M7.5 14.5H10.5" />
    </Svg>
  );
}

export function FolderIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.5 5.5C2.5 4.67 3.17 4 4 4H8L9.5 6H16C16.83 6 17.5 6.67 17.5 7.5V15C17.5 15.83 16.83 16.5 16 16.5H4C3.17 16.5 2.5 15.83 2.5 15V5.5Z" />
    </Svg>
  );
}

export function CloudIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6.5 15.5H14.5C16.16 15.5 17.5 14.16 17.5 12.5C17.5 10.97 16.36 9.7 14.88 9.52C14.43 6.95 12.19 5 9.5 5C6.46 5 4 7.46 4 10.5C2.9 10.74 2 11.77 2 13C2 14.38 3.12 15.5 4.5 15.5H6.5Z" />
    </Svg>
  );
}

export function CpuIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="5" width="10" height="10" rx="1.5" />
      <path d="M8 2.5V5M12 2.5V5M8 15V17.5M12 15V17.5M2.5 8H5M2.5 12H5M15 8H17.5M15 12H17.5" />
    </Svg>
  );
}

export function TerminalIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="3.5" width="15" height="13" rx="1.5" />
      <path d="M6 8L8.5 10.25L6 12.5M10.5 12.5H14" />
    </Svg>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 6H17M3 10H17M3 14H17" />
      <circle cx="7" cy="6" r="1.5" fill="var(--color-sidebar)" />
      <circle cx="13" cy="10" r="1.5" fill="var(--color-sidebar)" />
      <circle cx="8.5" cy="14" r="1.5" fill="var(--color-sidebar)" />
    </Svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 10.5L8.2 14L15.5 6" />
    </Svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5" />
    </Svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 2.5V4M10 16V17.5M2.5 10H4M16 10H17.5M4.7 4.7L5.8 5.8M14.2 14.2L15.3 15.3M15.3 4.7L14.2 5.8M5.8 14.2L4.7 15.3" />
    </Svg>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M15.5 11.8A6 6 0 0 1 8.2 4.5A6 6 0 1 0 15.5 11.8Z" />
    </Svg>
  );
}

export function MonitorIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="3.5" width="15" height="10.5" rx="1.5" />
      <path d="M7 16.5H13M10 14V16.5" />
    </Svg>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 5.5H17M3 10H17M3 14.5H17" />
    </Svg>
  );
}
