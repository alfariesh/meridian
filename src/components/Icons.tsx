import type { SVGProps } from "react";

/** Line icons, drawn on a 20px grid and sized by the surrounding font size. */
function Icon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="1.15em"
      height="1.15em"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    />
  );
}

export const ArrowRight = () => (
  <Icon>
    <path d="M4 10h12M11 5l5 5-5 5" />
  </Icon>
);

export const Sparkle = () => (
  <Icon>
    <path d="M10 2.5c.6 3.9 1.6 4.9 5.5 5.5-3.9.6-4.9 1.6-5.5 5.5-.6-3.9-1.6-4.9-5.5-5.5 3.9-.6 4.9-1.6 5.5-5.5Z" />
    <path d="M15.5 13.5v3M14 15h3" />
  </Icon>
);

export const Close = () => (
  <Icon>
    <path d="M5 5l10 10M15 5L5 15" />
  </Icon>
);

export const Plus = () => (
  <Icon>
    <path d="M10 4v12M4 10h12" />
  </Icon>
);

export const Check = () => (
  <Icon>
    <path d="M4 10.5l4 4 8-9" />
  </Icon>
);

export const List = () => (
  <Icon>
    <path d="M7 5.5h9M7 10h9M7 14.5h9M3.5 5.5h.01M3.5 10h.01M3.5 14.5h.01" />
  </Icon>
);

export const Expand = () => (
  <Icon>
    <path d="M7.5 3.5h-4v4M12.5 3.5h4v4M7.5 16.5h-4v-4M12.5 16.5h4v-4" />
  </Icon>
);

export const Replay = () => (
  <Icon>
    <path d="M4 10a6 6 0 1 0 2-4.5" />
    <path d="M4 4v3.5h3.5" />
  </Icon>
);

export const Copy = () => (
  <Icon>
    <rect x="7" y="7" width="9.5" height="9.5" rx="2" />
    <path d="M13 7V5.5a2 2 0 0 0-2-2H5.5a2 2 0 0 0-2 2V11a2 2 0 0 0 2 2H7" />
  </Icon>
);

export const Trash = () => (
  <Icon>
    <path d="M4 6h12M8 6V4.5h4V6M6 6l.7 9.5a1 1 0 0 0 1 1h4.6a1 1 0 0 0 1-1L14 6" />
  </Icon>
);

export const ChevronLeft = () => (
  <Icon>
    <path d="M12 5l-5 5 5 5" />
  </Icon>
);

export const ChevronRight = () => (
  <Icon>
    <path d="M8 5l5 5-5 5" />
  </Icon>
);

export const Pause = () => (
  <Icon>
    <path d="M7 5v10M13 5v10" />
  </Icon>
);

export const Play = () => (
  <Icon>
    <path d="M7 4.5v11l8.5-5.5L7 4.5Z" />
  </Icon>
);

export const Send = () => (
  <Icon>
    <path d="M17 3 9 11M17 3l-5 14-3-6-6-3 14-5Z" />
  </Icon>
);

export const Phone = () => (
  <Icon>
    <rect x="5.5" y="2.5" width="9" height="15" rx="2" />
    <path d="M9 15h2" />
  </Icon>
);

/** The mark: a planet with one meridian drawn across it. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.5" opacity="0.9" />
      <path d="M12 2.75c-4 3.5-4 15 0 18.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="9" cy="8" r="1.6" fill="#FFD166" />
    </svg>
  );
}
