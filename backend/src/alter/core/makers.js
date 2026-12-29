/**
 * 이번 턴에 실린 도구 가운데 저장 없이 결과물을 바로 만들어 건네는 도구(정의의 makes 칸).
 * 「이 일을 할 수 있나」를 모델이 도구 설명만 보고 짐작하면 같은 요청에도 답이 갈렸다(2026-12-19 테트리스:
 * 한 번은 「만들 수 없다」, 한 번은 없는 스킬을 부른 뒤 업무 갈래를 넷 열고서야 문서를 만듦). 만들 수 있는 것은
 * 실린 도구의 makes가 정하고, 없는 스킬·갈래 열기·못 한다는 답이 모두 이 목록을 본다.
 * @param {Array<{ name?: string, makes?: string }>} tools
 * @returns {Array<{ name: string, makes: string }>}
 */
export const makersOf = (tools) =>
  (Array.isArray(tools) ? tools : [])
    .filter((tool) => tool && typeof tool.makes === "string" && tool.makes.trim())
    .map((tool) => ({ name: String(tool.name), makes: tool.makes.trim() }));

/** 「write_document(문서·웹 페이지…)」처럼 한 줄로. 없으면 "". */
export const makersLine = (makers) => (Array.isArray(makers) ? makers : []).map((one) => `${one.name}(${one.makes})`).join(", ");
