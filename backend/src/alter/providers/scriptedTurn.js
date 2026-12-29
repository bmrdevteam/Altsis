/** 스크립트 응답이 대화에서 이번 차례를 가려 읽는 곳. */
import { withoutTurnData } from "../core/untrusted.js";

export const inTurnRow = (row) => /^<(tool_result|alter_check)\b/.test(String(row?.content || "")); // 도구 결과·서버 점검(finalChecks checkBlock)은 이번 차례

/** 이번 사용자의 말. 화면 자료가 앞에 붙은 턴에서도 문장 첫머리로 명령을 알아보게 자료는 뗀다. */
export const latestUserText = (messages) => {
  const rows = messages || [];
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const content = withoutTurnData(rows[i]?.content || "");
    if (rows[i]?.role !== "user" || content.includes("<tool_result") || inTurnRow(rows[i])) continue;
    return content;
  }
  return "";
};
