/** 설정 카드의 「형태」 목록(서버 core/draftShapes.js에서 만든 serverWords.json)과, 지금 화면이 비어 있는지 */
import type { TAlterPageContext } from "contexts/alterContext";
import type { PrepKind } from "./draftUi";
import words from "./serverWords.json";

export type TShapeKind = Exclude<keyof typeof words.shapes, "must">;
export type TShape = { id: string; name: string; group?: string; type?: string };

const KINDS: Readonly<Record<string, readonly TShape[]>> = words.shapes;
export const shapesOf = (kind: PrepKind): readonly TShape[] => (kind && Object.hasOwn(KINDS, kind) ? KINDS[kind] : []);
export const shapeOf = (kind: TShapeKind, id?: string) => shapesOf(kind).find((one) => one.id === id);
/** 활동에 「꼭 넣을 것」 */
export const MUST_HAVE: readonly TShape[] = words.shapes.must;

/** 열린 발표·시트·홈페이지에 아직 아무것도 없는가. 화면 밖이면 새로 만든다. */
export const isBlankPage = (kind: PrepKind, page: TAlterPageContext | null): boolean => {
  if (kind === "deck") return !page?.getDeckView?.();
  if (kind === "site") return !page?.getSiteView?.()?.view;
  if (kind === "sheet") return !page?.getSheetView?.()?.rows.some(({ cells }) => cells.some(Boolean));
  return true;
};
