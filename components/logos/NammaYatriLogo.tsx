import * as React from 'react';

export const NammaYatriLogo = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 180 84"
    width="1em"
    height="1em"
    role="img"
    aria-label="Namma Yatri"
    {...props}
  >
    {/* Stylized Auto-Rickshaw emblem */}
    <g transform="translate(8, 12)">
      {/* Canopy */}
      <path
        d="M12 22 C12 10 22 4 36 4 L52 4 C58 4 62 9 62 16 L62 24 L12 24 Z"
        fill="#10B981"
      />
      {/* Windshield */}
      <path
        d="M42 8 L52 8 C56 8 58 11 58 16 L58 22 L42 22 Z"
        fill="#FEF3C7"
      />
      {/* Lower Body */}
      <path
        d="M8 24 L64 24 C67 24 69 27 69 31 L69 41 C69 44 66 46 63 46 L11 46 C8 46 6 43 6 39 L6 28 C6 25 7 24 8 24 Z"
        fill="#F59E0B"
      />
      {/* Stripe */}
      <rect x="10" y="32" width="54" height="4" rx="2" fill="#065F46" />
      {/* Wheels */}
      <circle cx="20" cy="48" r="8" fill="currentColor" />
      <circle cx="20" cy="48" r="3.2" fill="#E5E7EB" />
      <circle cx="56" cy="48" r="8" fill="currentColor" />
      <circle cx="56" cy="48" r="3.2" fill="#E5E7EB" />
    </g>

    {/* Wordmark */}
    <text
      x="88"
      y="38"
      fill="currentColor"
      fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      fontSize="24"
      fontWeight="800"
      letterSpacing="-0.5"
    >
      Namma
    </text>
    <text
      x="88"
      y="64"
      fill="#10B981"
      fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      fontSize="24"
      fontWeight="800"
      letterSpacing="-0.5"
    >
      Yatri
    </text>
  </svg>
);
