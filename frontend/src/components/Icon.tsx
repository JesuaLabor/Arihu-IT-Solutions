const paths = {
  chevron: 'm6 9 6 6 6-6',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  search: 'm21 21-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  close: 'M18 6 6 18M6 6l12 12',
  send: 'M3 4l18 8-18 8 3-8z',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  file: 'M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6',
  // one for each service
  managed_it: 'M3 4h18v12H3zM8 20h8M12 16v4',
  cloud: 'M7 19a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 10.1 4.5 4.5 0 0 1 17.5 19Z',
  software: 'm8 7-5 5 5 5M16 7l5 5-5 5',
  cybersecurity: 'M12 3 4 6v6c0 4.5 3.4 7.7 8 9 4.6-1.3 8-4.5 8-9V6ZM9 12l2 2 4-4',
  tabulation: 'M4 20h16M7 16v-5M12 16V5M17 16V9',
  other: 'M4 8h16v12H4zM9 8V4h6v4',
}

export type IconName = keyof typeof paths

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
