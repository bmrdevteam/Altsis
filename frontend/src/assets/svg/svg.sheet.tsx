/** 시트와 발표 도구의 그림(Material Icons와 같은 24칸) */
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
  pageNumber: <path d="M20 10V8h-4V4h-2v4h-4V4H8v4H4v2h4v4H4v2h4v4h2v-4h4v4h2v-4h4v-2h-4v-4h4zm-6 4h-4v-4h4v4z" />,
  superscript: <path d="M22 7h-2v1h3v1h-4V7c0-.55.45-1 1-1h2V5h-3V4h3c.55 0 1 .45 1 1v1c0 .55-.45 1-1 1zM5.88 20h2.66l3.4-5.42h.12l3.4 5.42h2.66l-4.65-7.27L17.81 6h-2.68l-3.07 4.99h-.12L8.85 6H6.19l4.32 6.73L5.88 20z" />,
  subscript: <path d="M22 18h-2v1h3v1h-4v-2c0-.55.45-1 1-1h2v-1h-3v-1h3c.55 0 1 .45 1 1v1c0 .55-.45 1-1 1zM5.88 18h2.66l3.4-5.42h.12l3.4 5.42h2.66l-4.65-7.27L17.81 4h-2.68l-3.07 4.99h-.12L8.85 4H6.19l4.32 6.73L5.88 18z" />,
  pageBreak: <path d="M6 2h12v7h-2V4H8v5H6V2zM6 15h2v5h8v-5h2v7H6v-7zM2 11h4v2H2v-2zm6 0h3v2H8v-2zm5 0h3v2h-3v-2zm5 0h4v2h-4v-2z" />,
  toc: <path d="M3 9h14V7H3v2zm0 4h14v-2H3v2zm0 4h14v-2H3v2zm16 0h2v-2h-2v2zm0-10v2h2V7h-2zm0 6h2v-2h-2v2z" />,
  footnote: <path d="M4 5h10v2H4V5zm0 4h10v2H4V9zm0 8h16v2H4v-2zM18.2 4H20v7h-1.7V6.1l-1.3.4V5.1L18.2 4z" />,
  note: <path d="M21 3H3v18h12l6-6V3zm-2 11h-5v5H5V5h14v9zM7 8h10v2H7V8zm0 4h5v2H7v-2z" />,
  checklist: <path d="M22 7h-9v2h9V7zm0 8h-9v2h9v-2zM5.54 11L2 7.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 11zm0 8L2 15.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 19z" />,
  pageSetup: <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11zM8 12h8v2H8v-2zm0 4h8v2H8v-2z" />,
  chart: <path d="M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z" />,
  crop: <path d="M17 15h2V7c0-1.1-.9-2-2-2H9v2h8v8zM7 17V1H5v4H1v2h4v10c0 1.1.9 2 2 2h10v4h2v-4h4v-2H7z" />,
  sortUp: <path d={`M3 5h5v2H3zM3 11h8v2H3zM3 17h11v2H3z${ARROW}`} />,
  sortDown: <path d={`M3 5h11v2H3zM3 11h8v2H3zM3 17h5v2H3z${ARROW}`} />,
};
