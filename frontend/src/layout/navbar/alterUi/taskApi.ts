/**
 * 진행 중 작업(#877) 요청. 목록(GET /ai/alter/tasks)과 그만두기(POST /ai/alter/tasks/:id/cancel).
 * 이어 하기는 따로 없다. 작업의 cardId를 POST /ai/alter 본문 resume에 실어 보내면 서버가 권한·학기·대화를 다시 본다.
 */
import type { TAlterPlanStatus } from "./confirmationApi";

const alterApiBase = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;

export type TAlterTask = {
  id: string;
  cardId: string;
  conversationId: string;
  title: string;
  state: string;
  updatedAt: string;
  steps: TAlterPlanStatus["steps"];
  lines: string[];
};

export const listOpenTasks = async (seasonId?: string): Promise<TAlterTask[]> => {
  const query = seasonId ? `?season=${encodeURIComponent(seasonId)}` : "";
  const res = await fetch(`${alterApiBase()}/alter/tasks${query}`, { credentials: "include" });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data?.tasks) ? data.tasks : [];
};

export const cancelTask = async (id: string) => {
  const res = await fetch(`${alterApiBase()}/alter/tasks/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    credentials: "include",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "작업을 그만두지 못했어요.");
  return data;
};

/**
 * 다음에 할 단계와 진행 정도. 단계는 차례대로 한다.
 * 앞 단계가 확인 카드를 기다리면(awaiting, #877) next는 null이고 awaiting이 그 단계다. 그 카드를 누르면 이어진다.
 */
export const taskProgress = (task: TAlterTask) => {
  const done = task.steps.filter((step) => step.status === "done").length;
  const head = task.steps.find((step) => step.status === "pending" || step.status === "awaiting") || null;
  const awaiting = head?.status === "awaiting" ? head : null;
  return { done, total: task.steps.length, next: awaiting ? null : head, awaiting };
};
