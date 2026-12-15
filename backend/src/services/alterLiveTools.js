/**
 * 턴 안에서 늘 수 있는 도구 목록(#872·#1149). runAgentLoop가 쓴다.
 *
 * 이번 턴에 싣는 쓰기·업무 도구는 갈래(routing/routeTurn.js families)가 정한다. 갈래를 놓치면 그 도구가
 * 아예 없어 모델이 할 수 없다고 답했다(모델 라우터 보류 채점 갈래 누락 0.057, #1149 가두리 1번).
 * 그래서 모델이 open_work로 갈래를 열면 그 도구를 tools 배열 뒤에 더하고, 다음 모델 호출부터 도구 정의·
 * 시스템 프롬프트·이름 찾기가 새 목록을 쓴다. 이미 있는 도구를 빼거나 바꾸지는 않는다(더하기만).
 *
 * @param {object[]} tools 턴의 도구 배열(같은 배열이 턴 중에 늘 수 있다)
 * @param {(tools: object[]) => string} buildSystem 도구 목록으로 시스템 프롬프트를 만든다
 * @returns {() => { byName: Map<string, object>, systemBase: string, toolDefs: object[] }}
 */
export const liveToolSet = (tools, buildSystem) => {
  const list = Array.isArray(tools) ? tools : [];
  let seen = -1;
  const state = { byName: new Map(), systemBase: "", toolDefs: [] };
  return () => {
    if (seen === list.length) return state;
    seen = list.length;
    state.byName = new Map(list.map((tool) => [tool.name, tool]));
    state.systemBase = buildSystem(list);
    state.toolDefs = list
      .filter((tool) => tool?.name && tool.parameters)
      .map((tool) => ({ name: tool.name, description: tool.description, parameters: tool.parameters }));
    return state;
  };
};
