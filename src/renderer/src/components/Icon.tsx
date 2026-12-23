import type { ReactNode } from 'react'

const PATHS = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2" />
      <path d="M9 2h6" />
      <path d="M12 2v3" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  map: (
    <>
      <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" />
      <path d="M9 3v15" />
      <path d="M15 6v15" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 7a2 2 0 0 1 2-2h11a1 1 0 0 1 0 2H6a2 2 0 0 0-2 2z" />
      <rect x="3" y="7" width="18" height="13" rx="3" />
      <path d="M16 13.5h2.5" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M4 18l5-5 3 3 3-3 5 5" />
    </>
  ),
  medal: (
    <>
      <circle cx="12" cy="14.5" r="5.5" />
      <path d="M8.5 3l3 6" />
      <path d="M15.5 3l-3 6" />
      <path d="M12 11.8l.9 1.8 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3z" />
    </>
  ),
  paw: (
    <>
      <circle cx="7" cy="9" r="1.8" />
      <circle cx="10.5" cy="6.5" r="1.8" />
      <circle cx="13.5" cy="6.5" r="1.8" />
      <circle cx="17" cy="9" r="1.8" />
      <path d="M12 11c-3 0-5 2.2-5 4.5S9 19 12 19s5-1.2 5-3.5S15 11 12 11z" />
    </>
  ),
  cart: (
    <>
      <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 2-1.6L21 8H6" />
      <circle cx="9.5" cy="20" r="1.4" />
      <circle cx="18" cy="20" r="1.4" />
    </>
  ),
  sprout: (
    <>
      <path d="M12 21v-8" />
      <path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6z" />
      <path d="M12 13c0-3-2.5-5-6-5 0 3.5 2.5 5 6 5z" />
    </>
  ),
  news: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 8h7" />
      <path d="M7 12h10" />
      <path d="M7 16h10" />
      <path d="M16 8h1.5" />
    </>
  ),
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.8 2.8L16 9.5" />
    </>
  ),
  router: (
    <>
      <rect x="3" y="13" width="18" height="7" rx="2" />
      <path d="M7 16.5h.01" />
      <path d="M11 16.5h.01" />
      <path d="M12 13V9" />
      <path d="M8.5 6.5a5 5 0 0 1 7 0" />
      <path d="M6 4a8 8 0 0 1 12 0" />
    </>
  ),
  child: (
    <>
      <circle cx="12" cy="7.5" r="3" />
      <path d="M6 21v-1.5a6 6 0 0 1 12 0V21" />
      <path d="M9.7 5.4C10 4.2 11 3.5 12 3.5s2 .7 2.3 1.9" />
    </>
  ),
  book: (
    <>
      <path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z" />
      <path d="M8 3v18" />
      <path d="M11 8h5" />
      <path d="M11 12h3" />
    </>
  ),
  growth: (
    <>
      <path d="M3 17h18" />
      <path d="M5 17v-4" />
      <path d="M10 17V8" />
      <path d="M15 17v-7" />
      <path d="M15 5h4v4" />
      <path d="M15.5 5.5 19 9" />
    </>
  ),
  flag: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4h11l-2 4 2 4H5" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="8" width="16" height="4" rx="1" />
      <path d="M5 12h14v8H5z" />
      <path d="M12 8v12" />
      <path d="M12 8C10 4.5 6.5 5.5 6.5 7.5S9 9 12 8z" />
      <path d="M12 8c2-3.5 5.5-2.5 5.5-.5S15 9 12 8z" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9 9l3 3 3-3" />
      <path d="M12 12v5" />
      <path d="M9.5 13.5h5" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2" />
      <path d="M12 19v2" />
      <path d="M3 12h2" />
      <path d="M19 12h2" />
      <path d="M5.6 5.6l1.4 1.4" />
      <path d="M17 17l1.4 1.4" />
      <path d="M18.4 5.6L17 7" />
      <path d="M7 17l-1.4 1.4" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15" r="1.2" />
    </>
  ),
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M9 20h6" />
      <path d="M12 16.5V20" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="2" width="10" height="20" rx="2.5" />
      <path d="M11 18h2" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />
      <path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    </>
  ),
  puzzle: (
    <>
      <path d="M9.5 4.5a2.5 2.5 0 0 1 5 0c0 .6-.2 1.1-.5 1.5H18a1 1 0 0 1 1 1v3.5c.4-.3.9-.5 1.5-.5a2.5 2.5 0 0 1 0 5c-.6 0-1.1-.2-1.5-.5V19a1 1 0 0 1-1 1h-3.5c.3-.4.5-.9.5-1.5a2.5 2.5 0 0 0-5 0c0 .6.2 1.1.5 1.5H6a1 1 0 0 1-1-1v-3.5c-.4.3-.9.5-1.5.5a2.5 2.5 0 0 1 0-5c.6 0 1.1.2 1.5.5V7a1 1 0 0 1 1-1h3.5c-.3-.4-.5-.9-.5-1.5z" />
    </>
  ),
  cloud: <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />,
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.5V21" />
      <path d="M9 21h6" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 3.5l1.6 4.4 4.4 1.6-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6z" />
      <path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
    </>
  ),
  tv: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M9 21h6" />
      <path d="M12 18v3" />
      <path d="M8 6L12 3l4 3" />
    </>
  ),
  droplet: (
    <path d="M12 3.5c3 3.6 5.5 6.4 5.5 9.2a5.5 5.5 0 0 1-11 0C6.5 9.9 9 7.1 12 3.5z" />
  ),
  fishbone: (
    <>
      <path d="M3.5 12h17" />
      <path d="M18 8l3 4-3 4" />
      <path d="M6 8l-2 4 2 4" />
      <path d="M10 9.5 8.5 12l1.5 2.5" />
      <path d="M14 9.5 12.5 12l1.5 2.5" />
    </>
  ),
  ball: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M7 9.5c3 2 7 2 10 0" />
      <path d="M7 14.5c3-2 7-2 10 0" />
      <path d="M12 4v16" />
    </>
  ),
  chevronLeft: <path d="M15 5l-7 7 7 7" />,
  chevronRight: <path d="M9 5l7 7-7 7" />,
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2" />
      <path d="M8.5 10h7" />
      <path d="M8.5 14h7" />
      <path d="M8.5 18h4.5" />
    </>
  ),
  trophy: (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0Z" />
      <path d="M7 5H4.5a2.5 2.5 0 0 0 2.6 3M17 5h2.5a2.5 2.5 0 0 1-2.6 3" />
      <path d="M12 14v3" />
      <path d="M8.5 20h7" />
      <path d="M10 17.5h4L13 20h-2z" />
    </>
  ),
  bag: (
    <>
      <path d="M6.5 8h11l1.2 11.2a1.8 1.8 0 0 1-1.8 1.8H7.1a1.8 1.8 0 0 1-1.8-1.8Z" />
      <path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
    </>
  )
}

export type IconName = keyof typeof PATHS

interface IconProps {
  name: IconName
  size?: number
  className?: string
  strokeWidth?: number
}

export function Icon({ name, size = 20, className, strokeWidth = 1.9 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}
