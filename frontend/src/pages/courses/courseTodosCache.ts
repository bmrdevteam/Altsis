/**
 * Shared in-flight + short TTL cache for course-todos
 * so Sidebar badge and Courses Index share one request.
 */

import { createSharedRead } from "utils/sharedRead";

export type TCourseTodoKind =
  | "approve"
  | "confirmPending"
  | "evaluation";

export type TCourseTodoSurface = "mentoring" | "created" | "enrolled";

export type TEvalChipLabel = "없음" | "대기" | "평가중" | "완료";

/** 평가 칩의 값(서버가 주는 한글 값)을 사전 키(courses:evalChip.<key>)로. 값 자체는 비교·저장용이라 그대로 둔다. */
export const EVAL_CHIP_KEY: Record<TEvalChipLabel, "none" | "waiting" | "inProgress" | "done"> = {
  없음: "none",
  대기: "waiting",
  평가중: "inProgress",
  완료: "done",
};

export type TCourseTodoItem = {
  kind: TCourseTodoKind;
  surface: TCourseTodoSurface;
  syllabusId: string;
  syllabusTitle: string;
  missingEvalLabels?: string[];
  evalStatus?: TEvalChipLabel;
  /** @deprecated use evalStatus; kept for older payloads */
  periodOpen?: boolean;
};

export type TCourseTodosResult = {
  items: TCourseTodoItem[];
  count: number;
};

const cache = createSharedRead<TCourseTodosResult>();

export function courseTodosCacheKey(
  schoolId: string,
  seasonId?: string | null
): string {
  return `${schoolId}:${seasonId || ""}`;
}

/**
 * Returns cached result if fresh; otherwise shares one in-flight fetch.
 */
export function getCourseTodosCached(
  key: string,
  fetcher: () => Promise<TCourseTodosResult>
): Promise<TCourseTodosResult> {
  return cache.read(key, fetcher);
}

export function invalidateCourseTodosCache(key?: string) {
  cache.invalidate(key);
}
