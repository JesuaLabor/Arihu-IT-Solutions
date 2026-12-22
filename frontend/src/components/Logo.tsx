export function Emblem({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="222 85 356 410" aria-hidden="true" focusable="false">
      <polygon points="400.00,85.00 577.54,187.50 577.54,392.50 400.00,495.00 222.46,392.50 222.46,187.50" fill="#8CE600" />
      <polygon points="400.00,101.40 558.01,192.62 513.62,218.25 400.00,152.65 286.38,218.25 241.99,192.62" fill="#2E333B" />
      <polygon points="236.67,201.85 286.38,230.55 286.38,413.00 236.67,384.30" fill="#21252B" />
      <polygon points="563.33,201.85 513.62,230.55 513.62,413.00 563.33,384.30" fill="#262A30" />
      <polygon points="400.00,218.25 465.69,256.18 400.00,294.10 334.31,256.18" fill="#2E333B" />
      <polygon points="330.76,265.40 395.56,302.81 395.56,366.36 330.76,328.95" fill="#21252B" />
      <polygon points="469.24,265.40 404.44,302.81 404.44,366.36 469.24,328.95" fill="#262A30" />
      <polygon points="330.76,369.95 395.56,407.36 395.56,476.04 330.76,438.62" fill="#21252B" />
      <polygon points="469.24,369.95 404.44,407.36 404.44,476.04 469.24,438.62" fill="#262A30" />
    </svg>
  )
}

/** Header lockup for dark backgrounds: white "Arihu", lime "IT Solutions". */
export function Logo() {
  return (
    <span className="logo">
      <Emblem />
      <span className="logo-word">
        <span className="logo-name">Arihu</span>
        <span className="logo-sub">IT Solutions</span>
      </span>
    </span>
  )
}
