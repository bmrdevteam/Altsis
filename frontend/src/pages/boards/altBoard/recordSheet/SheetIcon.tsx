const PATHS = {
  undo: "M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3",
  redo: "M16 5l4 4-4 4M20 9H10a5 5 0 000 10h3",
  expand: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7",
  close: "M6 6l12 12M18 6L6 18",
} as const;

/** 시트 도구에서만 쓰는 선 아이콘 */
const SheetIcon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ fill: "none" }}
    aria-hidden
  >
    <path d={PATHS[name]} />
  </svg>
);

export default SheetIcon;
