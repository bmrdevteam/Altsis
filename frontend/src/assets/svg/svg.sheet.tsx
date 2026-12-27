/** 시트 도구의 그림(Material Icons와 같은 24칸) */
const ARROW = "M18 19l-3.5-4H17V5h2v10h2.5z";

export const sheetSvgData = {
  wrapText: (
    <path d="M4 19h6v-2H4v2zM20 5H4v2h16V5zm-3 6H4v2h13.25c1.1 0 2 .9 2 2s-.9 2-2 2H15v-2l-3 3 3 3v-2h2c2.21 0 4-1.79 4-4s-1.79-4-4-4z" />
  ),
  formatPaint: (
    <path d="M18 4V3c0-.55-.45-1-1-1H5c-.55 0-1 .45-1 1v4c0 .55.45 1 1 1h12c.55 0 1-.45 1-1V6h1v4H9v11c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-9h8V4h-3z" />
  ),
  formatClear: (
    <path d="M3.27 5L2 6.27l6.97 6.97L6.5 19h3l1.57-3.66L16.73 21 18 19.73 3.55 5.27 3.27 5zM6 5v.18L8.82 8h2.4l-.72 1.68 2.1 2.1L14.21 8H20V5H6z" />
  ),
  sortUp: <path d={`M3 5h5v2H3zM3 11h8v2H3zM3 17h11v2H3z${ARROW}`} />,
  sortDown: <path d={`M3 5h11v2H3zM3 11h8v2H3zM3 17h5v2H3z${ARROW}`} />,
};
