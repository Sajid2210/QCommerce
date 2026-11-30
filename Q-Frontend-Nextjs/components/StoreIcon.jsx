const paths = {
  menu: 'M2 5h20M2 12h20M2 19h20',
  search: 'M16 16l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  heart: 'M12 21 3.4 12.3C-3 5 6 0 12 6c6-6 15-1 8.6 6.3Z',
  bag: 'M5 8h14l1 13H4L5 8ZM9 9V6a3 3 0 0 1 6 0v3',
  close: 'm5 5 14 14M19 5 5 19',
};
export default function Icon({ name, count }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
      {count > 0 && (
        <text x="12" y="16" textAnchor="middle" fontSize="8">
          {count}
        </text>
      )}
    </svg>
  );
}
