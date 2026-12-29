/**
 * 계약 시험이 부를 도구. 실행 고리와 같은 runTool(입력 검사·가리기·크기 제한)을 거치게 toRuntimeTool로 만든다.
 * createAgentTools()는 턴마다 싣는 갈래(include)로 거르므로, 그 거름과 상관없이 이름으로 꺼낸다.
 */
import { getTool, toRuntimeTool } from "../../registry.js";

export const contractTool = (name, deps = {}) => {
  const tool = getTool(name);
  if (!tool) throw new Error(`계약 시험: 도구 ${name}이 없습니다`);
  return toRuntimeTool(tool, deps);
};
