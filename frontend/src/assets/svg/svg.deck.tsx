/** 발표 모드의 아이콘 */
export const deckSvgData = {
  /** 다른 모드로 바꾸기: 엇갈린 화살표 */
  convert: <path d="M6.99 11 3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z" />,
  /** 발표: 화면과 받침 */
  slides: (
    <path d="M3 4h18v2h-1v9a2 2 0 0 1-2 2h-5v1.6l3.2 2.4-1.2 1.6L12 20.4l-3 2.2L7.8 21l3.2-2.4V17H6a2 2 0 0 1-2-2V6H3V4zm3 2v9h12V6H6z" />
  ),
  /** 한글: 「ㅎ」 */
  hwp: (
    <path d="M9 2.5h6v2H9v-2zM4 6.5h16v2H4v-2zM12 10a5.75 5.75 0 1 1 0 11.5A5.75 5.75 0 0 1 12 10zm0 2a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5z" />
  ),
  play: <path d="M8 5v14l11-7z" />,
  pause: <path d="M6 5h4v14H6V5zm8 0h4v14h-4V5z" />,
  stop: <path d="M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" />,
  underline: <path d="M12 17a6 6 0 0 0 6-6V3h-2.5v8a3.5 3.5 0 0 1-7 0V3H6v8a6 6 0 0 0 6 6zM5 19v2h14v-2H5z" />,
  shapes: (
    <path d="M12 2 6.5 11h11L12 2zm0 3.84L13.93 9h-3.87L12 5.84zM17.5 13a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 7a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zM3 21.5h8v-8H3v8zm2-6h4v4H5v-4z" />
  ),
  fillColor: (
    <path d="M16.56 8.94 7.62 0 6.21 1.41l2.38 2.38-5.15 5.15a1.49 1.49 0 0 0 0 2.12l5.5 5.5c.29.29.68.44 1.06.44s.77-.15 1.06-.44l5.5-5.5c.59-.58.59-1.53 0-2.12zM5.21 10 10 5.21 14.79 10H5.21zM19 11.5s-2 2.17-2 3.5a2 2 0 0 0 4 0c0-1.33-2-3.5-2-3.5zM2 20h20v4H2v-4z" />
  ),
  group: <path d="M8 3H3v5h2v8H3v5h5v-2h8v2h5v-5h-2V8h2V3h-5v2H8V3zm8 4v1h1v8h-1v1H8v-1H7V8h1V7h8z" />,
  toFront: <path d="M8 8h13v13H8V8zM3 3h13v3h-2V5H5v9h1v2H3V3z" />,
  toBack: <path d="M3 3h13v5h5v13H8v-5H3V3zm7 13v3h9v-9h-3v6h-6z" fillRule="evenodd" />,
};
