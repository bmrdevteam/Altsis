/** 턴의 답을 화면에 보낼 모양으로 적는다. */
import { publicUsage } from "../alter/core/usage.js";

/**
 * 한 턴의 결과를 화면에 보낼 모양으로. 스트림(done)과 일반 응답이 같은 함수를 쓴다.
 * 필드를 두 곳에 따로 적으면 새 필드가 한쪽에서 빠진다(되묻기 카드가 안 보이던 원인과 같은 꼴).
 */
export const turnReply = (result, conversationId) => ({
  skill: result.skill,
  message: result.text,
  review: result.review || null,
  draft: result.draft || null,
  links: result.links || [], ...(result.open ? { open: result.open } : {}), // 옮겨 갈 화면과 거기서 켤 스킬(alterTurnSkill.js openScreenTurn)
  images: (result.images || []).map((image) => ({
    ...(image.key ? { key: image.key } : {}),
    url: image.url,
    alt: image.alt || "생성된 이미지",
  })),
  scheduleProposal: result.scheduleProposal || null,
  confirmation: result.confirmation || null, ...(result.aiTask ? { aiTask: result.aiTask } : {}), // AI 작업 요청 카드
  customSkill: result.customSkill || null, ...(result.formFiles ? { formFiles: true } : {}), // 대화에 올린 파일을 응답의 파일 칸에 넣으라는 말(화면이 넣는다)
  ...(result.schoolContext ? { schoolContext: true } : {}),
  // 턴 결과 상태(계획 2단계, core/turnOutcome.js). 화면이 답 아래에 「아직 저장하지 않았어요」 줄을 그린다.
  ...(result.outcome?.state ? { outcome: { state: result.outcome.state, ...(result.outcome.card ? { card: result.outcome.card } : {}) } } : {}),
  ask: result.ask || null, ...(result.nextAsk ? { nextAsk: result.nextAsk } : {}), // 빈 입력 칸의 추천 글
  // 남은 단계를 이어 한 턴이면 계획 상태(#866). 기다리는 단계가 있으면 화면이 다음 단계를 잇는다.
  ...(result.plan ? { plan: result.plan } : {}),
  // 측정용 실행 정보: 도구 단계 수와 멈춘 까닭(규칙 이름·도구 이름만, 사용자 글 없음).
  ...(Number.isFinite(result.toolSteps) ? { toolSteps: result.toolSteps } : {}),
  ...(Array.isArray(result.toolNames) ? { toolNames: result.toolNames.slice(0, 40) } : {}),
  ...(result.model ? { model: result.model } : {}),
  ...(result.stop?.rule ? { stop: { rule: result.stop.rule, tool: result.stop.tool || "", count: result.stop.count || 0 } } : {}),
  ...(Array.isArray(result.cost) && result.cost.length ? { cost: result.cost.slice(0, 41) } : {}), // 호출별 단계·토큰 수(agent/turnCost.js)
  ...(result.probe ? { probe: result.probe } : {}), // 턴 살핌: 앞 문서·도구·끊김·초안 출처(alter/core/turnProbe.js)
  ...(result.tokenUsage ? { tokenUsage: publicUsage(result.tokenUsage) } : {}), ...(result.planMiss ? { planMiss: result.planMiss } : {}), // 측정이 Alt와 계획을 버린 까닭(agent/agentPlan.js planMiss)을 본다
  ...(Number.isFinite(result.altTokens) ? { altTokens: result.altTokens } : {}), // 이 답에 쓴 Alt(services/turnAlts.js). 시각 옆에 보인다
  conversationId,
});
