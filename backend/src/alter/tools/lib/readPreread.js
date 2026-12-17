/**
 * 「지금 상태 보기」 action이 있는 쓰기 도구의 턴 앞 미리 읽기(defineTool preread)를 만든다.
 *
 * newtools r11(2026-12-17): 「학생들도 Alter 쓰게 해 줘」가 manage_school_ai show → set_role 두 단계(4.76 Alt),
 * 「없는 지침 지워 줘」가 manage_ai_library delete 거절 → 답(3.14 Alt)이었다. 도구가 보기 단계에서 읽던 것을
 * 턴 앞에 코드가 미리 읽어 두면, 묻는 말은 도구 없이 답하고 바꾸는 말은 첫 호출에 바로 바꾼다.
 * 도구의 보기 판정(plan)을 그대로 불러 화면·카드와 같은 말을 쓴다. 권한이 없거나 실패하면 빈 글.
 */
export const readPreread = ({ plan, read, heading }) => async (ctx, _message) => {
  const result = await plan(ctx, read);
  const summary = String(result?.summary || "").trim();
  if (result?.error || !summary) return "";
  return `[${heading}(코드가 턴 앞에 미리 읽음)] ${summary}\n이 내용으로 답할 수 있으면 같은 것을 다시 읽으려고 ${read.action} action을 부르지 마세요. 바꾸라는 말이면 바꾸는 action으로 바로 부르고, 바꾸거나 지울 대상이 위에 없으면 도구 없이 없다고 답하며 있는 것을 알립니다.`;
};
