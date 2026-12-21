/**
 * 챗봇 되살리기(계획 3단계): 내 자료·일을 시키는 말은 모델 없이 「에이전트로」 단추,
 * 누르면 앞 질문을 에이전트가 이어 받는다(routes/alterTurnSkill.js).
 */
import { HANDOFF_LABEL, HANDOFF_QUESTION, chatHandoff, resolveTurnSkill, turnMessage } from "../../src/routes/alterTurnSkill.js";
import { taskRequest } from "../../src/alter/routing/rules/taskRequest.js";

describe("챗봇 넘김", () => {
  test("내 자료를 묻거나 일을 시키는 말은 「에이전트로」 하나로 끝낸다", () => {
    for (const message of ["오늘 내 일정 알려줘", "결재 대기 있어?", "내 수업 수강생 몇 명이야", "게시판에 공지 써줘", "학교 예산 기안 써 줘"]) {
      const out = chatHandoff({ runAs: "chat", message });
      expect(out.text).toBe(HANDOFF_QUESTION);
      expect(out.ask.options).toEqual([{ label: HANDOFF_LABEL }]);
      expect(out.tokenUsage).toBeNull();
    }
  });

  test("질문·사용법·아이디어는 챗봇이 답한다", () => {
    for (const message of ["Altsis에서 출결은 어디서 봐?", "수업 계획 아이디어 좀", "안녕"]) {
      expect(chatHandoff({ runAs: "chat", message })).toBeNull();
    }
  });

  test("챗봇 턴이 아니거나 AI 작업 요청 턴이면 보지 않는다", () => {
    expect(chatHandoff({ runAs: "agent", message: "오늘 내 일정 알려줘" })).toBeNull();
    expect(chatHandoff({ runAs: "chat", message: "오늘 내 일정 알려줘", aiTaskMode: { kind: "web" } })).toBeNull();
  });

  test("「에이전트로」를 누른 턴은 앞 질문을 에이전트에 넘긴다(기록 끝의 이번 말은 건너뜀)", () => {
    const history = [
      { role: "user", content: "오늘 내 일정 알려줘" },
      { role: "assistant", content: `${HANDOFF_QUESTION}\n[보인 보기] ${HANDOFF_LABEL}` },
      { role: "user", content: HANDOFF_LABEL },
    ];
    expect(turnMessage("agent", HANDOFF_LABEL, history)).toBe("오늘 내 일정 알려줘");
    // 물음이 없었으면 누른 말 그대로
    expect(turnMessage("agent", HANDOFF_LABEL, [{ role: "user", content: HANDOFF_LABEL }])).toBe(HANDOFF_LABEL);
    expect(turnMessage("agent", "고마워", history)).toBe("고마워");
  });

  test("챗봇 모드는 챗봇으로 돈다", () => {
    expect(resolveTurnSkill({ rawSkill: "chat", message: "수업 계획 아이디어 좀" }).runAs).toBe("chat");
  });
});

describe("처음 요청 거슬러 가기: 화면이 이번 말을 기록 끝에 붙여 보낸 경우", () => {
  test("기록 끝의 이번 말을 건너뛰고 앞 되묻기·처음 요청을 붙인다", () => {
    const history = [
      { role: "user", content: "병원비 기안문 만들어줘" },
      { role: "assistant", content: "쓸 사실이 더 필요해요.\n- 진료일\n알려 주시면 바로 초안을 만들게요." },
      { role: "user", content: "12월 18일, 3만 원이에요" },
    ];
    expect(taskRequest("12월 18일, 3만 원이에요", history)).toBe("병원비 기안문 만들어줘\n12월 18일, 3만 원이에요");
  });
});
