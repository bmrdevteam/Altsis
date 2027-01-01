/** 말로 쓰기의 그림. 글자색을 따른다. */
const PATHS = {
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
} as const;

const VoiceIcon = ({ name, size = 18 }: { name: keyof typeof PATHS; size?: number }) => (
  // fill은 도구 줄이 svg를 글자색으로 칠하지 못하게 style로 막는다
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" style={{ fill: "none" }} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {PATHS[name]}
  </svg>
);

export default VoiceIcon;
