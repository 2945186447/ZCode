import { cn } from "@/components/lib/utils.js";

export function ZCodeAboutLogo({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="48"
      height="48"
      fill="none"
      viewBox="0 0 48 48"
      className={cn("shrink-0 text-current", className)}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M27.2 5L23.8 9.5H8V5H27.2Z" fill="currentColor" />
      <path d="M42 5L18.7 38H3L26.3 5H42Z" fill="currentColor" />
      <path d="M21 38L24.4 33.5H40V38H21Z" fill="currentColor" />
    </svg>
  );
}

export function ZCodeWordmarkLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 256 54"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0 text-current", className)}
      aria-hidden="true"
      focusable="false"
    >
      <g transform="translate(0 3)">
        <path d="M27.2 2L23.8 6.5H8V2H27.2Z" fill="currentColor" />
        <path d="M42 2L18.7 35H3L26.3 2H42Z" fill="currentColor" />
        <path d="M21 35L24.4 30.5H40V35H21Z" fill="currentColor" />
      </g>
      <text
        x="54"
        y="40"
        fill="currentColor"
        fontFamily="Arial, sans-serif"
        fontSize="36"
        fontWeight="600"
        letterSpacing="-1.5"
      >
        YZCode
      </text>
    </svg>
  );
}
