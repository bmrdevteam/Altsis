/**
 * Alter 도구 id → 화면 이름.
 *
 * 서버는 도구마다 한국어 이름표(`label`, backend/src/alter/tools/defs/*.tool.js)를 준다. 그 글은 Alter·감사 기록과
 * 함께 쓰는 값이라 바꾸지 않고, **화면에 그리는 자리에서만** 도구 id로 사전(`owner:audit.tool.<id>`)을 찾는다.
 * - 한국어 화면: 서버가 준 이름 그대로(사전을 거치지 않는다). 서버 이름이 없으면 사전.
 * - 다른 언어 화면: 사전에 있으면 사전, 없으면 서버가 준 이름, 그것도 없으면 id.
 * 한국어 사전 값이 도구 정의의 label과 같은지는 backend/src/alter/tools/__tests__/contract.test.js가 지킨다.
 */
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";

export const alterToolLabel = (id: string, serverLabel?: string | null): string => {
  if (serverLabel && i18n.language === DEFAULT_LOCALE) return serverLabel;
  const key = `owner:audit.tool.${id}`;
  if (id && i18n.exists(key)) return i18n.t(key as "owner:audit.tool.web_search");
  return serverLabel || id;
};

/**
 * 루틴 실행 기록에 쓴 도구 이름들. 서버는 도구 id(`toolNames`)와 한국어 이름(`toolLabels`, 겹침 없음)을 따로 준다.
 * 한국어 화면은 서버 이름 그대로(없으면 id), 다른 언어 화면은 id로 사전을 찾는다.
 */
export const routineRunTools = (run: { toolNames?: string[]; toolLabels?: string[] }): string[] => {
  const names = run.toolNames || [];
  const labels = run.toolLabels || [];
  if (i18n.language === DEFAULT_LOCALE || !names.length) return labels.length ? labels : names;
  return Array.from(new Set(names.map((name) => alterToolLabel(name))));
};
