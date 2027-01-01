import { TAlterSkillId } from "contexts/alterContext";
import { isDraftPrepSkill, SKILL_LABEL } from "./draftUi";
import type { TAlterDocumentReviewResult, TAlterDraftResult } from "./types";
import { draftBodyForHistory, fitDrafts } from "./draftHistory";
import { agentHistoryWindow, cardOutcomeLine } from "./historyWindow";
import { askHistoryLine, TAlterAskCard } from "./askCard";

/** history를 만들 때 읽는 메시지 필드. `setup` 등 다른 필드는 쓰지 않는다. */
export type HistoryMessageLike = {
  role: "user" | "assistant";
  content: string;
  skill?: string;
  draft?: TAlterDraftResult | null;
  review?: TAlterDocumentReviewResult | null;
  attachments?: Array<{ name: string }>;
  id?: string;
  /** 보내기 실패 말풍선. 실패 말풍선과 그 질문은 history에 넣지 않는다. */
  failure?: { userMsgId: string; stopped?: boolean; said?: string } | null;
  /** 다시 연 대화에서 쓰다가 멈춘 답(서버가 쓴 데까지 저장한다) */
  outcome?: { state: string } | null;
  /** 이 답에 붙었던 확인 카드. 눌렀는지·취소했는지를 기록에 적는다(#718). */
  confirmation?: { id: string; stage: string; status?: string; expiresAt?: string } | null;
  /** 이 답의 되묻기 카드. 보인 보기와 그 대상(ref)을 기록에 남긴다(#772). */
  ask?: TAlterAskCard | null;
};

export type AlterHistoryRow = { role: string; content: string };

/** 초안 기록 줄은 draftHistory 한 곳에서 만든다(카드 버튼 안내 포함). */
export { draftBodyForHistory };

/**
 * 요청 Skill에 맞게 history를 줄여 문맥 오염을 막는다.
 * - chat: 최근 20개(답 깊이를 위해 580c909d에서 올린 한도). 이전 초안·점검 결과는 `[이전 ○○ 결과] 요약 200자`로 줄인다. 마지막 초안이 문서면 본문도 싣는다.
 * - agent: 다른 스킬의 말까지 모두, 오래된 말은 줄여서.
 * - 그 외: 같은 skill과 chat 메시지만 최근 8개.
 * 결과는 `{ role, content }`뿐이라 설정 카드(`setup`)는 LLM 문맥에 들어가지 않는다.
 */
export const buildHistoryForSkill = (
  msgs: HistoryMessageLike[],
  skill: TAlterSkillId
): AlterHistoryRow[] => {
  const clip = (s: string, max: number) =>
    s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;

  // 실패한 질문과 실패 말풍선은 모델에 보내는 기록에서 뺀다(다시 시도하면 같은 질문이 새로 들어간다).
  // 멈춘 질문은 남긴다: 「그거 말고 표로」처럼 이어 말한다.
  const failedUserIds = new Set(
    msgs.map((m) => (m.failure?.stopped ? null : m.failure?.userMsgId)).filter((id): id is string => !!id)
  );
  // 쓰다가 멈춘 답은 쓴 데까지 남긴다: 「두 번째 것 자세히」처럼 화면에 보인 글을 두고 이어 말한다.
  // 한 글자도 쓰기 전에 멈춘 말은 답 자리가 비고, 서버가 모델에 실을 때 채운다(backend alter/core/historyTags.js closeUnanswered).
  const said = msgs.map((m) => {
    const text = m.failure?.stopped ? m.failure.said : m.outcome?.state === "stopped" ? m.content : "";
    return text ? { ...m, content: `${text}\n[사용자가 여기서 멈춤]`, failure: null } : m;
  });
  const kept = said.filter(
    (m) =>
      (m.role === "user" || m.role === "assistant") &&
      !m.failure &&
      !(m.id && failedUserIds.has(m.id))
  );
  // 최근 초안들은 본문 전체를 넘긴다. "전개 3은 10분으로" 같은 고치기 요청은 앞 문서 전체를 바탕으로
  // 요청한 곳만 바꿔야 하는데, 2,500자에서 잘리면 뒷부분(평가·예시)을 모른 채 새로 썼다(2026-12-12 실측).
  // 가장 최근 하나만 온전하면 앞서 만든 문서와 견주는 요청에서 있는 내용을 없다고 했다(#2884).
  const withDraft = kept.filter((m) => m.role === "assistant" && draftBodyForHistory(m.draft));
  const fitted = fitDrafts(withDraft.map((m) => draftBodyForHistory(m.draft)));
  const rows = kept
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
      // 에이전트가 만든 문서·활동 초안은 본문까지 기록에 넣는다. "위 내용을 그림으로" 같은 다음 요청이
      // 짧은 요약 한 줄만 보고 엉뚱한 결과를 내지 않게 한다.
      // 챗봇에는 마지막 초안이 문서일 때 그 본문만 싣는다. 「더 짧게 고쳐 줘」는 문서 스킬이 고친다(backend runners/chat/chatPapers.js).
      const lastDocument = withDraft[withDraft.length - 1] === m && (m.draft as { kind?: string } | null)?.kind === "document";
      if (m.role === "assistant" && (skill !== "chat" || lastDocument)) {
        const body = fitted[withDraft.indexOf(m)];
        if (body) content = `${content}\n\n${body}`.trim();
      }
      // 확인 카드를 눌렀는지·취소했는지는 화면에만 있었다. 앞에 적어 줄여도 남게 한다(#718).
      const outcome = m.role === "assistant" ? cardOutcomeLine(m.confirmation) : "";
      if (outcome) content = `${outcome} ${content}`.trim();
      const shownOptions = m.role === "assistant" ? askHistoryLine(m.ask) : "";
      if (shownOptions) content = `${content}\n${shownOptions}`.trim();
      return { role: m.role, content, skill: msgSkill, whole: withDraft.includes(m) };
    });

  if (skill === "chat") {
    return rows.slice(-20).map(({ role, content }) => ({ role, content }));
  }

  // 에이전트는 여러 턴에 걸친 일을 이어 가고 되돌아본다. 오래된 말은 줄이되 빠뜨리지 않는다(#718).
  // 다른 스킬이 만든 초안도 남긴다: 평가 초안 뒤 「문새벽 것만 줄여 줘」 다음에 「남구름도」라고 하면 그 초안이 빠져 있었다(2026-12-30).
  if (skill === "agent") return agentHistoryWindow(rows);
  // draft/채점: 동일 skill + chat 위주, 짧게
  // 바로 앞 주고받음은 스킬이 달라도 남긴다: 에이전트가 되물은 말에 「응답」 모드로 답하면, 그 물음이 빠져
  // 서버가 답만 받고 처음 요청(「병원비 기안문」)을 잃었다(#2291 재검증).
  const filtered = rows.filter(
    (m, i) => m.skill === skill || m.skill === "chat" || !m.skill || i >= rows.length - 2
  );
  return filtered.slice(-8).map(({ role, content }) => ({ role, content }));
};
