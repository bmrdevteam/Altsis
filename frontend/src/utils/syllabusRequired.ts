import i18n from "i18n";
/**
 * 강의계획서 표의 필수 칸(편집기 표의 data-inputrequired 칸) 다루기(#2559).
 * 수업 개설·수정 화면이 같이 쓴다. 필수 칸은 늘 표시하고(global.scss), 비우고 저장하면 빈 칸을 붉게 하고 첫 칸으로 간다.
 * 예전에는 빈칸 알림만 떠 어느 칸이 꼭 채울 칸인지 알 수 없었고, 수정 화면은 검사하지 않았다.
 */
const REQUIRED = 'div[data-inputrequired="true"]';

/** 글 칸은 글이 없으면, 파일셀은 올린 파일이 없으면 빈 칸이다. */
const isEmptyCell = (cell: HTMLElement) =>
  cell.dataset.filecount === undefined ? !(cell.textContent || "").trim() : cell.dataset.filecount === "0";

/** 빈 필수 칸 수. 빈 칸은 붉게 표시하고 첫 칸을 보여 준다. */
export const flagEmptyRequiredCells = (root: ParentNode = document) => {
  const cells = Array.from(root.querySelectorAll<HTMLElement>(REQUIRED));
  const empty = cells.filter(isEmptyCell);
  cells.forEach((cell) => (empty.includes(cell) ? cell.setAttribute("data-missing", "true") : cell.removeAttribute("data-missing")));
  empty[0]?.scrollIntoView({ block: "center" });
  empty[0]?.focus();
  return empty.length;
};

export const emptyRequiredMessage = (count: number) => i18n.t(count === 1 ? "common:util.syllabusRequiredOne" : "common:util.syllabusRequiredMany", { n: count });

/** 필수 칸이 다 찼으면 true. 비었으면 표시하고 알린다. */
export const requiredCellsFilled = (root: ParentNode = document) => {
  const missing = flagEmptyRequiredCells(root);
  if (missing) window.alert(emptyRequiredMessage(missing));
  return !missing;
};
