/**
 * 발표가 입는 스타일. 문서·시트와 함께 쓰는 여섯(looks.ts)에 발표에만 있는 열을 더했다.
 * 열은 홈페이지(faces/)와 웹앱(skins.ts)의 같은 이름과 색·그림을 나눠 쓰고, 쪽의 짜임은 render/deckFaces/가 저마다 그린다.
 */
import { LOOK_IDS, LOOKS, TLook, TLookId } from "./looks";

export const DECK_LOOK_IDS = [...LOOK_IDS, "chalk", "note", "scrap", "riso", "press", "forest", "patch", "night", "jelly", "arcade"] as const;
export type TDeckLookId = (typeof DECK_LOOK_IDS)[number];
/** 발표에만 있는 것 */
export type TOwnDeckLookId = Exclude<TDeckLookId, TLookId>;
export const isOwnDeckLook = (id: TDeckLookId): id is TOwnDeckLookId => !(id in LOOKS);

/** frame이 own이면 짜임을 render/deckFaces/에서 찾는다 */
export type TDeckLook = Omit<TLook, "id" | "frame"> & { id: TDeckLookId; frame: TLook["frame"] | "own" };

const OWN: readonly Omit<TDeckLook, "frame">[] = [
  {
    id: "chalk", serif: false,
    paper: "#25483c", soft: "#1c382e", line: "#6f8f82", ink: "#f4f3ea", dim: "#d3ddd2",
    deep: "#1c382e", on: "#f4f3ea", onDim: "#d3ddd2", cover: "#25483c", main: "#ffe07a", spark: "#ffab9e",
    art: ["#ffe07a", "#a5d8f3", "#ffab9e", "#b9e39a"],
  },
  {
    id: "note", serif: false,
    paper: "#fffdf3", soft: "#f3f0df", line: "#c3d8ea", ink: "#2c2a26", dim: "#5f5b50",
    deep: "#2759a5", on: "#ffffff", onDim: "#dbe7f7", cover: "#2759a5", main: "#2759a5", spark: "#e58a8a",
    art: ["#ffe88a", "#ffc6cf", "#c3ebd2", "#cbdcff"],
  },
  {
    id: "scrap", serif: false,
    paper: "#e0c9a4", soft: "#fffdf7", line: "#cdbb9b", ink: "#33291d", dim: "#5e503d",
    deep: "#0f6469", on: "#ffffff", onDim: "#d5e9ea", cover: "#e0c9a4", main: "#0f6469", spark: "#e2654a",
    art: ["#ffe88f", "#ffd0c4", "#cde8e2", "#f3b93f"],
  },
  {
    id: "riso", serif: false,
    paper: "#fdfcf7", soft: "#ffd84d", line: "#2336b8", ink: "#17226f", dim: "#2f3a83",
    deep: "#2336b8", on: "#ffffff", onDim: "#e2e6ff", cover: "#fdfcf7", main: "#2336b8", spark: "#ff6b8b",
    art: ["#ff6b8b", "#ffd84d", "#2336b8", "#ff8d6b"],
  },
  {
    id: "press", serif: true,
    paper: "#f7f3ea", soft: "#e6dfcd", line: "#b9b09b", ink: "#1c1a17", dim: "#565044",
    deep: "#1c1a17", on: "#f7f3ea", onDim: "#cfc7b4", cover: "#f7f3ea", main: "#9b1c1c", spark: "#9b1c1c",
    art: ["#1c1a17", "#9b1c1c", "#d9d1bd", "#8b8475"],
  },
  {
    id: "forest", serif: false,
    paper: "#f1f7ec", soft: "#dff1ee", line: "#c4d8bf", ink: "#1f3529", dim: "#4c6455",
    deep: "#1f4f3b", on: "#ffffff", onDim: "#d5e8d8", cover: "#dff1ee", main: "#2c6b4c", spark: "#f6bd4b",
    art: ["#3c7355", "#7fb594", "#b5d8c9", "#f6bd4b"],
  },
  {
    id: "patch", serif: false,
    paper: "#dfe5e6", soft: "#fbe7b2", line: "#a9b4bd", ink: "#233041", dim: "#4b586a",
    deep: "#2f5d8c", on: "#ffffff", onDim: "#dbe7f3", cover: "#dfe5e6", main: "#2f5d8c", spark: "#d9566b",
    art: ["#f2c14e", "#d9566b", "#9bb887", "#8a6ea0"],
  },
  {
    id: "night", serif: false,
    paper: "#16142f", soft: "#24214a", line: "#5a5394", ink: "#f6f2ff", dim: "#bdb6e0",
    deep: "#0e0c22", on: "#f6f2ff", onDim: "#bdb6e0", cover: "#16142f", main: "#ffd166", spark: "#8fd3c8",
    art: ["#ffd166", "#8fd3c8", "#f5a3bd", "#9aabff"],
  },
  {
    id: "jelly", serif: false,
    paper: "#e3f6ec", soft: "#eef8f2", line: "#c5e2d2", ink: "#1c3a2b", dim: "#4f6e5e",
    deep: "#1b8549", on: "#ffffff", onDim: "#dff5e8", cover: "#e3f6ec", main: "#1b8549", spark: "#ffc629",
    art: ["#ffc629", "#ff8585", "#5cb4ff", "#4fd08a"],
  },
  {
    id: "arcade", serif: false,
    paper: "#ffe14d", soft: "#fff5c2", line: "#54503f", ink: "#141414", dim: "#54503f",
    deep: "#141414", on: "#ffe14d", onDim: "#ffffff", cover: "#2b3fe0", main: "#2b3fe0", spark: "#ff6d9a",
    art: ["#ff6d9a", "#2b3fe0", "#2fcf87", "#ff9330"],
  },
];

export const DECK_LOOKS: Readonly<Record<TDeckLookId, TDeckLook>> = {
  ...LOOKS,
  ...(Object.fromEntries(OWN.map((look) => [look.id, { ...look, frame: "own" }])) as Record<TOwnDeckLookId, TDeckLook>),
};

/** 사전(boards)에서 발표 스타일의 한 줄 설명을 찾는 열쇠. 홈페이지·웹앱의 설명은 메뉴와 단추를 말하므로 따로 둔다 */
export const deckHintKey = (id: TDeckLookId) => (isOwnDeckLook(id) ? (`sample.deckHint.${id}` as const) : (`sample.lookHint.${id}` as const));
