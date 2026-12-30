/**
 * 생각 과정(진행 단계)에 보일 사람용 문구. No domain imports.
 *
 * 도구 결과의 summary는 모델에게 주는 설명이라 설정 키, 표 원문, 설정 목록 전체, "…물어보세요" 같은
 * 지시가 섞인다. 2026-12-11 측정에서 이것이 화면에 그대로 보였다(16문항 중 7문항).
 * 도구가 display를 주면 그것을, 없으면 summary의 첫 문장이 짧고 사람 말일 때만 쓰고, 아니면 비운다
 * (화면은 "라벨 완료"로 보인다). 새 도구가 display를 빠뜨려도 내부 말이 새지 않게 하는 기본값이다.
 */

const MAX = 60;
/** 도구가 준 화면 줄(display)을 자르는 길이 */
export const DISPLAY_MAX = 120;
const INTERNAL = [
  /\|/, // 표 원문
  /[A-Za-z]+[._][A-Za-z]/, // 설정 키·도구 이름(season.enrollment, get_my_courses)
  /[{}[\]<>]/, // JSON·태그
  /^\s*(#{1,6}\s|[-*]\s|>|\*\*)|\*\*/, // 마크다운 제목·목록·굵게("## 현재 화면"이 단계에 보였다)
  /(사용자는|사용자에게|사용자가|모델|도구|물어보|답하세요|하세요|쓰세요|마세요|하십시오)/, // 모델용 지시
];

const firstSentence = (text) => {
  const line = String(text || "").split(/\n/)[0].trim();
  const cut = line.search(/(?<=[^0-9][.!?])\s|(?<=다\.)\s/);
  return (cut > 0 ? line.slice(0, cut) : line).replace(/[.。]\s*$/, "").trim();
};

/** 사람에게 보여도 되는 한 줄이면 그대로, 아니면 "". */
export const safeStepLine = (text) => {
  const line = firstSentence(text);
  if (!line || line.length > MAX) return "";
  return INTERNAL.some((re) => re.test(line)) ? "" : line;
};

/**
 * 하지 못하고 돌아온 결과의 화면 문구. 읽기 도구가 못 찾은 것을 "하지 않음"이라 쓰면 사용자는 Alter가
 * 확인을 건너뛴 줄 안다(2026-12-12 햇살중 실측: "제출 현황: 하지 않음"). 읽기는 찾지 못함·읽지 못함,
 * 쓰기·카드는 하지 않음이다. 문서·앱처럼 만들어 건네는 도구(makes)는 저장하지 않아 readOnly지만 읽는 일이 아니다: 「문서 작성: 읽지 못함」으로
 * 보였다(#3225, 59묶음). 돌려보내 다시 쓰게 한 것(redo)은 다시 쓰는 중이다.
 */
const readsOnly = (tool) => tool?.readOnly === true && !tool.makes && tool.kind !== "draft" && tool.meta?.kind !== "draft";
const NOT_FOUND_RE = /(찾을\s*수\s*없|찾지\s*못|없는\s*(활동|양식|보드|수업|글))/;
const failedText = (data, tool) => {
  if (!readsOnly(tool)) return tool?.makes && data.redo ? "다시 쓰는 중" : "하지 않음";
  return data.code === "NOT_FOUND" || NOT_FOUND_RE.test(String(data.error)) ? "찾지 못함" : "읽지 못함";
};

/**
 * @param {{ display?: unknown, summary?: unknown } | null | undefined} data 도구 결과
 * @param {{ readOnly?: boolean, kind?: string } | null} [tool] 부른 도구(못 한 결과의 문구를 고른다)
 * @returns {string} 화면 문구. 없으면 "".
 */
export const stepText = (data, tool = null) => {
  if (!data || typeof data !== "object") return "";
  // 확인 카드를 만든 결과는 아직 저장 전이다. 비워 두면 화면이 「라벨 완료」로 보여 끝난 줄 안다(#1238).
  if (data.confirmation && !data.error) return "확인 카드 준비";
  if (typeof data.display === "string" && data.display.trim()) return data.display.trim().slice(0, DISPLAY_MAX);
  // 도구가 하지 않고 돌아온 결과(카드 안 만듦, 못 찾음)는 "완료"로 보이면 안 된다
  // (2026-12-11 하루 평가: 전송을 거절당한 네 번이 "1:1 메시지 보내기 완료"로 보임).
  // 거절 summary는 모델에게 주는 말("사용자가 …")이라 화면에 옮기지 않는다. 화면 문구가 필요하면 display로.
  if (data.error) return failedText(data, tool);
  const line = typeof data.summary === "string" ? safeStepLine(data.summary) : "";
  // 쓰기 도구가 카드 없이 돌아온 결과는 읽기(list)나 바꿀 것 없음이다. 빈 글자면 화면이 「라벨 완료」로 그려
  // 저장이 끝난 줄 알았다(#1238 24라운드: 카드가 뜨기 전 「기록 양식 관리 완료」). 저장은 카드를 눌러야 일어난다.
  if (!line && tool && tool.readOnly !== true && tool.kind !== "draft") return "확인함";
  return line;
};

/** 실행 중 문구. 읽기 도구는 확인, 쓰기·초안 도구는 준비. 도구가 activity를 주면 그것. */
export const runningText = (tool) => {
  const label = String(tool?.label || "").trim() || "요청";
  if (typeof tool?.activity === "string" && tool.activity.trim()) return tool.activity.trim();
  return readsOnly(tool) ? `${label} 확인 중` : `${label} 준비 중`;
};

/**
 * 저장 뒤 사용자에게 보이는 글에서 도구 이름(grade_responses 같은)이 든 문장을 뺀다.
 * 저장 결과 summary는 화면에 그대로 보이는데, 모델에게 주던 다음 할 일 문장이 섞여 "학생 답은 grade_responses로
 * 채점합니다"가 보였다(2026-12-12 햇살중 실측). 새 도구가 같은 실수를 해도 화면에는 새지 않게 하는 기본값이다.
 */
const TOOL_NAME = /\b[a-z]+_[a-z_]+\b/;
export const withoutToolNames = (text) => {
  const raw = String(text || "");
  if (!TOOL_NAME.test(raw)) return raw;
  return raw
    .split("\n")
    .map((line) =>
      line
        .split(/(?<=[.!?])\s+/)
        .filter((sentence) => !TOOL_NAME.test(sentence))
        .join(" ")
    )
    .filter((line, i, all) => line.trim() || !all[i].trim())
    .join("\n")
    .trim();
};
