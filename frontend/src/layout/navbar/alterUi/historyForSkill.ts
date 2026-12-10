import { TAlterSkillId } from "contexts/alterContext";
import { isDraftPrepSkill, SKILL_LABEL } from "./draftUi";
import type { TAlterDocumentReviewResult, TAlterDraftResult } from "./types";

/** history를 만들 때 읽는 메시지 필드. `setup` 등 다른 필드는 쓰지 않는다. */
export type HistoryMessageLike = {
  role: "user" | "assistant";
  content: string;
  skill?: string;
  draft?: TAlterDraftResult | null;
  review?: TAlterDocumentReviewResult | null;
  attachments?: Array<{ name: string }>;
};

export type AlterHistoryRow = { role: string; content: string };

/**
 * 요청 Skill에 맞게 history를 줄여 문맥 오염을 막는다.
 * - chat: 최근 12개. 이전 초안·점검 결과는 `[이전 ○○ 결과] 요약 200자`로 줄인다.
 * - 그 외: 같은 skill과 chat 메시지만 최근 8개.
 * 결과는 `{ role, content }`뿐이라 설정 카드(`setup`)는 LLM 문맥에 들어가지 않는다.
 */
export const buildHistoryForSkill = (
  msgs: HistoryMessageLike[],
  skill: TAlterSkillId
): AlterHistoryRow[] => {
  const clip = (s: string, max: number) =>
    s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;

  const rows = msgs
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => {
      let content =
        m.content ||
        (m.attachments?.length
          ? m.attachments.map((a) => `[첨부: ${a.name}]`).join(" ")
          : "");
      const msgSkill = (m.skill || "chat") as TAlterSkillId;
      if (
        skill === "chat" &&
        m.role === "assistant" &&
        (m.draft || m.review || (msgSkill !== "chat" && isDraftPrepSkill(msgSkill)))
      ) {
        const label = SKILL_LABEL[msgSkill] || msgSkill;
        const brief = content ? clip(content, 200) : "";
        content = brief
          ? `[이전 ${label} 결과] ${brief}`
          : `[이전 ${label} 결과]`;
      }
      return { role: m.role, content, skill: msgSkill };
    });

  if (skill === "chat") {
    return rows.slice(-12).map(({ role, content }) => ({ role, content }));
  }

  // draft/채점: 동일 skill + chat 위주, 짧게
  const filtered = rows.filter(
    (m) => m.skill === skill || m.skill === "chat" || !m.skill
  );
  return filtered.slice(-8).map(({ role, content }) => ({ role, content }));
};
