/**
 * 견본의 스타일. 앱 화면이 아니라 사람이 만드는 문서의 내용이라(내려받은 파일도 같은 모양으로 열린다)
 * 앱의 테마 변수를 쓰지 않고 여기에 색을 둔다.
 * 색만 바꾼 것이 아니라 머리·표·쪽의 짜임(frame)도 스타일마다 다르다.
 */
export const LOOK_IDS = ["indigo", "dancheong", "porcelain", "apricot", "grid", "ink"] as const;
export type TLookId = (typeof LOOK_IDS)[number];

export type TLook = {
  id: TLookId;
  /** 짜임: 겹친 색 면·띠·여백·둥근 면·격자·겹줄 테 */
  frame: "block" | "band" | "air" | "round" | "grid" | "rule";
  serif: boolean;
  /** 바탕, 옅은 면, 줄 */
  paper: string;
  soft: string;
  line: string;
  /** 글자, 흐린 글자 */
  ink: string;
  dim: string;
  /** 큰 면의 색과 그 위의 글자, 그 위의 흐린 글자 */
  deep: string;
  on: string;
  onDim: string;
  /** 표지의 바탕 */
  cover: string;
  /** 대표 색(흰 바탕의 글자로도 읽힌다), 곁들이는 색 */
  main: string;
  spark: string;
  /** 그림에 쓰는 색들 */
  art: readonly [string, string, string, string];
};

const LIST: readonly TLook[] = [
  {
    id: "indigo", frame: "block", serif: false,
    paper: "#ffffff", soft: "#edf2f9", line: "#cdd8e8", ink: "#16233a", dim: "#55637a",
    deep: "#14305c", on: "#ffffff", onDim: "#b9cbe6", cover: "#14305c", main: "#1f4e93", spark: "#5b9be6",
    art: ["#14305c", "#1f4e93", "#5b9be6", "#cfe0f5"],
  },
  {
    id: "dancheong", frame: "band", serif: true,
    paper: "#ffffff", soft: "#eef4f1", line: "#c5d5ce", ink: "#1f2b27", dim: "#5a6a64",
    deep: "#1f5147", on: "#ffffff", onDim: "#bcd6cd", cover: "#ffffff", main: "#1f6353", spark: "#a63d2f",
    art: ["#1f6353", "#a63d2f", "#dfa032", "#27477a"],
  },
  {
    id: "porcelain", frame: "air", serif: true,
    paper: "#ffffff", soft: "#f3f5f8", line: "#d9dee6", ink: "#222b38", dim: "#6a7484",
    deep: "#2a3f6e", on: "#ffffff", onDim: "#c5cee2", cover: "#edf0f5", main: "#2f4f96", spark: "#8fa6d4",
    art: ["#e9edf3", "#ffffff", "#2f4f96", "#c9d2e0"],
  },
  {
    id: "apricot", frame: "round", serif: false,
    paper: "#ffffff", soft: "#fff1e8", line: "#f3d3c1", ink: "#3b2340", dim: "#765f78",
    deep: "#ffd9c2", on: "#3b2340", onDim: "#7a4a4f", cover: "#ffd9c2", main: "#c2452f", spark: "#ff8a66",
    art: ["#ff8a66", "#ffc24d", "#7fc3b1", "#6a4376"],
  },
  {
    id: "grid", frame: "grid", serif: false,
    paper: "#ffffff", soft: "#f2f2f0", line: "#111111", ink: "#111111", dim: "#5b5b58",
    deep: "#111111", on: "#ffffff", onDim: "#bdbdb8", cover: "#ffffff", main: "#d9331a", spark: "#d9331a",
    art: ["#111111", "#d9331a", "#ffffff", "#c9c9c4"],
  },
  {
    id: "ink", frame: "rule", serif: true,
    paper: "#ffffff", soft: "#f4f4f4", line: "#8c8c8c", ink: "#1a1a1a", dim: "#5c5c5c",
    deep: "#1a1a1a", on: "#ffffff", onDim: "#cfcfcf", cover: "#ffffff", main: "#1a1a1a", spark: "#8c8c8c",
    art: ["#1a1a1a", "#5c5c5c", "#c4c4c4", "#ececec"],
  },
];

export const LOOKS: Readonly<Record<TLookId, TLook>> = Object.fromEntries(LIST.map((look) => [look.id, look])) as Record<TLookId, TLook>;
