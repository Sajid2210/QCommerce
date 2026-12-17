const paths = {
  menu: 'M2 5h20M2 12h20M2 19h20',
  search: 'M16 16l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  heart: 'M12 21 3.4 12.3C-3 5 6 0 12 6c6-6 15-1 8.6 6.3Z',
  bag: 'M5 8h14l1 13H4L5 8ZM9 9V6a3 3 0 0 1 6 0v3',
  lock: 'M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Zm1 0V7a5 5 0 0 1 10 0v3m-5 5v2',
  check: 'm5 12 4.5 4.5L19 7',
  pin: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  shop: 'M3 10l2-7h14l2 7a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Zm1 3v8h16v-8m-10 8v-5h4v5',
  shield: 'M12 2l8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5zM8 12l3 3 5-6',
  next: 'm9 6 6 6-6 6',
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
