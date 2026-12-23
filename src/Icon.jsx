// Small line icons, drawn here so no icon library is needed.
const paths = {
  dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z',
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  menu: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 2-3 5-3 8h3zm0 8v10',
  best: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8',
  team: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5A6 6 0 0 1 21 20',
  notes: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  hours: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.500 2',
  delivery: 'M5.5 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18.500 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.500 16H15l3.500-7H16M5.500 16l3-6H13',
  pickup: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  table: 'M3 9h18M5 9l-1 11M19 9l1 11M12 9v11M9 20h6',
  theme: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
  site: 'M4 11 12 4l8 7M6 10v10h12V10',
  logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  arrow: 'M7 17 17 7M9 7h8v8',
}

export default function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
