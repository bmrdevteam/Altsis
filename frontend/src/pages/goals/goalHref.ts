/**
 * 목표 항목 → 이동 경로
 *
 * 기록(archive) 카운트는 본인 Archive 기준이므로 역할과 무관하게 /myArchive 로 이동한다.
 */
import { BOARD_LIST_TAB } from "pages/boards/boardListTabs";
import { COURSE_LIST_TAB, courseListPath } from "pages/courses/courseTabKeys";
import { BOARD_TOTAL_ITEM_ID } from "utils/computeCourseSummaries";

/** 보드 목록의 할 일 탭 */
const BOARD_TODOS_PATH = `/boards#${BOARD_LIST_TAB.todos}`;

export type TGoalSectionKey =
  | "enrolled"
  | "created"
  | "mentoring"
  | "archive"
  | "board";

export function hrefForGoalItem(params: {
  sectionKey: TGoalSectionKey | string;
  itemId?: string;
  label: string;
  boardId?: string;
}): string {
  const { sectionKey, itemId, label, boardId } = params;

  if (sectionKey === "enrolled") {
    return courseListPath(COURSE_LIST_TAB.enrolled);
  }
  if (sectionKey === "created") {
    return courseListPath(COURSE_LIST_TAB.created);
  }
  if (sectionKey === "mentoring") {
    return courseListPath(COURSE_LIST_TAB.mentoring);
  }
  if (sectionKey === "archive") {
    const archiveLabel = itemId?.startsWith("archive:")
      ? itemId.slice("archive:".length)
      : label;
    return `/myArchive/${encodeURIComponent(archiveLabel)}`;
  }
  if (sectionKey === "board") {
    if (itemId === BOARD_TOTAL_ITEM_ID) {
      return BOARD_TODOS_PATH;
    }
    if (boardId) {
      return `/boards/${boardId}`;
    }
    return BOARD_TODOS_PATH;
  }
  return "/goals";
}

export function goalItemKind(
  sectionKey: string
): "enrolled" | "created" | "mentoring" | "archive" | "board" | "other" {
  if (
    sectionKey === "enrolled" ||
    sectionKey === "created" ||
    sectionKey === "mentoring" ||
    sectionKey === "archive" ||
    sectionKey === "board"
  ) {
    return sectionKey;
  }
  return "other";
}
