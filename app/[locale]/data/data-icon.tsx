const paths = {
  upload: "M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5",
  download: "M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4",
  person:
    "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  chart: "M3 4v16h18M6 15l4-5 4 2 6-7",
  bookmark: "M6 4h12v17l-6-4-6 4z",
  lab: "M9 3h6M10 3v6l-5 8.5A2.3 2.3 0 0 0 7 21h10a2.3 2.3 0 0 0 2-3.5L14 9V3M8 14h8",
  database:
    "M4 7c0-2 3.6-3.5 8-3.5S20 5 20 7s-3.6 3.5-8 3.5S4 9 4 7Zm0 0v5c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5V7M4 12v5c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5v-5",
  pencil:
    "m14 6 4 4M4 20l4.5-1 12-12a1.5 1.5 0 0 0 0-2L19 3.5a1.5 1.5 0 0 0-2 0l-12 12L4 20Z",
  wallet:
    "M20 8V5a1 1 0 0 0-1.2-1L5 7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a1 1 0 0 0-1-1H5m16 4h-4a2 2 0 0 0 0 4h4",
  calendar: "M4 6h16v14H4zM8 4v4m8-4v4M4 10h16m-11 4h2m3 0h2m-7 3h2",
  plus: "M12 5v14M5 12h14",
  check: "m5 12 4 4L19 6",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-7 3v6m3-6v6",
} as const;

export function DataIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      className="data-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
