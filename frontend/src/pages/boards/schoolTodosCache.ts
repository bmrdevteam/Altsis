import { useEffect, useState } from "react";
import { invalidateGoalsCache } from "pages/goals/goalsCache";

/**
 * Shared in-flight + short TTL cache for school-todos
 * so Sidebar badge and Boards Index share one request.
 */

export type TSchoolTodoItem = {
  kind: "approve" | "grade" | "outgoing" | "unsubmitted";
  boardId: string;
  boardTitle: string;
  formId: string;
  formTitle: string;
  rowId?: string;
  fieldId?: string;
  fieldLabel?: string;
  stepLabel?: string;
  respondentName?: string;
  respondentId?: string;
  currentApproverName?: string;
  currentApproverId?: string;
  currentStep?: number;
  totalSteps?: number;
  progress?: string;
  pendingCount?: number;
  myResponseCount?: number;
  requiredResponseCount?: number | null;
  submittedAt?: string;
  quizMode?: boolean;
  assessmentMode?: boolean;
  closeAt?: string | null;
};

export type TSchoolTodosResult = {
  items: TSchoolTodoItem[];
  count: number;
};

const TTL_MS = 30_000;

const resultCache = new Map<
  string,
  { at: number; data: TSchoolTodosResult }
>();
const inflight = new Map<string, Promise<TSchoolTodosResult>>();

export function schoolTodosCacheKey(
  schoolId: string,
  seasonId?: string | null
): string {
  return `${schoolId}:${seasonId || ""}`;
}

/**
 * Returns cached result if fresh; otherwise shares one in-flight fetch.
 */
export function getSchoolTodosCached(
  key: string,
  fetcher: () => Promise<TSchoolTodosResult>
): Promise<TSchoolTodosResult> {
  const hit = resultCache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return Promise.resolve(hit.data);
  }

  const pending = inflight.get(key);
  if (pending) return pending;

  const promise = fetcher()
    .then((data) => {
      resultCache.set(key, { at: Date.now(), data });
      inflight.delete(key);
      return data;
    })
    .catch((err) => {
      inflight.delete(key);
      throw err;
    });

  inflight.set(key, promise);
  return promise;
}

export function invalidateSchoolTodosCache(key?: string) {
  if (key) {
    resultCache.delete(key);
    inflight.delete(key);
  } else {
    resultCache.clear();
    inflight.clear();
  }
}

/**
 * 할 일 수가 바뀌었을 수 있다는 신호(#2663). 응답·승인·반려·채점을 저장하면 useAPIv2가 부른다.
 * 예전에는 보드 탭 수·사이드바 수가 저마다 처음 열 때만 읽어, 기록에서 승인해도 수가 그대로였다.
 */
const TODOS_CHANGED = "altsis:todos-changed";
export function todosChanged() {
  invalidateSchoolTodosCache();
  invalidateGoalsCache(); // 목표의 필수 응답 진행도 같은 쓰기로 바뀐다(#2733)
  if (typeof window !== "undefined") window.dispatchEvent(new Event(TODOS_CHANGED));
}
/** 행을 쓰는 API를 감싼다: 성공하면 todosChanged. */
export const afterRowWrite =
  <A extends any[], R>(fn: (...args: A) => Promise<R>) =>
  async (...args: A): Promise<R> => {
    const out = await fn(...args);
    todosChanged();
    return out;
  };
/** 신호가 올 때마다 늘어나는 수. 할 일을 읽는 효과의 의존성에 넣는다. */
export function useTodosVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(TODOS_CHANGED, bump);
    return () => window.removeEventListener(TODOS_CHANGED, bump);
  }, []);
  return version;
}
