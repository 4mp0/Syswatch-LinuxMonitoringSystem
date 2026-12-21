interface LogoProps {
  className?: string;
}

/** SysWatch brand mark: a pulse trace across a radar ring. Decorative — the product name is adjacent text. */
export function Logo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="syswatch-pulse" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#2dd4bf" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="14" fill="#0c0c0f" stroke="#27272a" strokeWidth="2" />
      <circle cx="32" cy="32" r="20" fill="none" stroke="#1f2937" strokeWidth="1.5" />
      <path
        d="M8 33h11l5-9 6 18 5-14 3 6 3-1h15"
        fill="none"
        stroke="url(#syswatch-pulse)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
