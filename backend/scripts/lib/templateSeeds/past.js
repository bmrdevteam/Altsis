/**
 * 지난 기본 템플릿의 기록(`backend/seed/past-templates.json`): 한 번이라도 저장소에 있던 기본 템플릿의 종류·언어·이름과 본문의 지문.
 * 소유자가 「기본 템플릿」을 열면 서버가 이것으로 이미 들어가 있는 옛것을 찾는다(src/services/templateDefaults.js).
 *
 * 손으로 적지 않는다. 스크립트가 파일을 바꾸거나 지우기 전에 그 파일의 지문을 여기에 더한다.
 */
import { templateKey, templatePrint } from "../../../src/services/templatePrint.js";

/**
 * @param {{ kind: string, locale: string, title: string, prints: string[] }[]} past
 * @param {object[]} files 곧 바뀌거나 없어질 템플릿 파일들
 */
export const rememberTemplates = (past, files) => {
  const byKey = new Map(past.map((one) => [templateKey(one), { ...one, prints: [...one.prints] }]));
  for (const { kind, locale = "ko", title, payload } of files) {
    const key = templateKey({ kind, locale, title });
    if (!byKey.has(key)) byKey.set(key, { kind, locale, title, prints: [] });
    const { prints } = byKey.get(key);
    const print = templatePrint(payload);
    if (!prints.includes(print)) prints.push(print);
  }
  return [...byKey.keys()].sort().map((key) => byKey.get(key));
};
