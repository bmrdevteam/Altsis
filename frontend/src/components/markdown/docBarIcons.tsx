/** 문서 줄 단추의 그림. 글자색을 따른다. */
const PATHS = {
  outline: <path d="M4 6h16M4 12h10M4 18h13" />,
  find: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  page: <rect x="6" y="3" width="12" height="18" rx="1.5" />,
  print: (
    <>
      <path d="M7 8V4h10v4" />
      <rect x="4" y="8" width="16" height="8" rx="1.5" />
      <path d="M7 14h10v6H7z" />
    </>
  ),
  download: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
} as const;

export type DocBarIconName = keyof typeof PATHS;

const DocBarIcon = ({ name }: { name: DocBarIconName }) => (
  <svg
    aria-hidden="true"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {PATHS[name]}
  </svg>
);

export default DocBarIcon;
