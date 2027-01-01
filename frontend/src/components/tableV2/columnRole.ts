import type { TTableHeader } from "./Table";

const NAME_KEY = /(^|\.)(\w*name|\w*title)$/i;

/**
 * 줄을 가리키는 이름이 든 칸. 카드의 제목 칸, 누르면 그 줄이 열리는 글 칸, 이름·제목 칸, 첫 글 칸 순서로 고른다.
 * 첫 글 칸부터 쓰면 수업 표의 줄이 모두 「1학년」으로 읽혔다.
 */
export const nameColumnOf = (header: TTableHeader[]): TTableHeader | undefined => {
  const texts = header.filter(({ type, key }) => type === "text" && key && key !== "tableRowIndex");
  return (
    header.find(({ card }) => card === "title") ??
    texts.find(({ onClick }) => onClick) ??
    texts.find(({ key }) => NAME_KEY.test(`${key}`)) ??
    texts[0]
  );
};

/** 세운 칸의 머리에 적는 aria-sort. 표의 "desc"는 작은 것부터, "asc"는 거꾸로다 */
export const ariaSort = (key: string | undefined, { orderBy, order }: { orderBy: string; order: "asc" | "desc" }) =>
  !key || orderBy !== key ? undefined : order === "asc" ? "descending" : "ascending";

/** 머리글을 눌러 줄을 세울 수 있는 칸인가. 실행 칸은 세울 값이 없다 */
export const isSortable = ({ type, key, text }: { type: string; key?: string; text: string }) =>
  Boolean(key?.trim() && text) && !["button", "rowEdit", "rowOrder"].includes(type);
