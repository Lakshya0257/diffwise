import type { SVGProps } from "react";

export type IconName =
  | "overview"
  | "monitors"
  | "changes"
  | "plus"
  | "search"
  | "close"
  | "pause"
  | "play"
  | "trash"
  | "external"
  | "chevron"
  | "sun"
  | "moon"
  | "logout"
  | "copy"
  | "check";

const PATHS: Record<IconName, string> = {
  overview: "M3 13h4v4H3zM8.5 8h4v9h-4zM14 3h4v14h-4z",
  monitors: "M3 4.5h14M3 10h14M3 15.5h14M6 2.5v4M11 8v4M8 13.5v4",
  changes: "M4 6h7M4 10h12M4 14h9M15 4.5l2 1.5-2 1.5",
  plus: "M10 4v12M4 10h12",
  search: "M8.75 14.5a5.75 5.75 0 1 0 0-11.5 5.75 5.75 0 0 0 0 11.5zM13 13l4 4",
  close: "M5 5l10 10M15 5L5 15",
  pause: "M7 4.5v11M13 4.5v11",
  play: "M6.5 4.5l9 5.5-9 5.5z",
  trash: "M4 6h12M8 6V4h4v2M6 6l.75 10h6.5L14 6",
  external: "M11 4h5v5M16 4l-7 7M14 11.5V16H4V6h4.5",
  chevron: "M8 5l5 5-5 5",
  sun: "M10 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1",
  moon: "M16 12.5A6.5 6.5 0 0 1 7.5 4a6.5 6.5 0 1 0 8.5 8.5z",
  logout: "M8 4H4v12h4M12 6.5L15.5 10 12 13.5M15.5 10H8",
  copy: "M7 7h9v9H7zM4 13V4h9",
  check: "M4.5 10.5l3.5 3.5 7.5-8",
};

interface Props extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export const Icon = ({ name, size = 16, ...rest }: Props) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...rest}
  >
    <path d={PATHS[name]} />
  </svg>
);

export const BrandMark = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
    <rect width="20" height="20" rx="5" fill="var(--ink)" />
    <path d="M4 12h3l2-5 2.5 7 1.5-3.5H16" stroke="var(--surface)" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
