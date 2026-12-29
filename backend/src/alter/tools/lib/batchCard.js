/**
 * 여러 쓰기를 한 카드에 담을 때의 카드 글(제목·요약·덩이). writeConfirm.js가 쓴다.
 * 글은 한국어 그대로 만들고, 제목에는 다른 언어 화면이 그릴 종류와 값을 덧붙인다(core/say.js).
 */
import { rememberJoined, saidOf, say, sayAs } from "../../core/say.js";

/** 합친 요약. 글자는 전과 같고, 항목 요약마다 그 종류가 있으면 조각 목록으로 잇는다(없는 항목은 원문을 펼쳐 보인다). */
export const batchSummary = (items) => {
  const head = say("say.summary.batch", { n: items.length });
  const text = [head.text, ...items.map((item, i) => `${i + 1}. ${item.summary}`)].join("\n");
  rememberJoined(text, head.i18n, ...items.map((item) => saidOf(item.summary) || null));
  return text;
};

/**
 * 묶음 카드 제목과 그 종류: { title, i18n: { title } }.
 * 모두 같은 도구의 이름표면 도구 id를 실어 화면이 그 언어의 도구 이름으로 그린다.
 * @param {(toolName: string) => string | undefined} labelOf 도구 이름표를 찾는 함수
 */
export const batchTitle = (items, labelOf) => {
  const titles = [...new Set(items.map((item) => item.title))];
  const n = items.length;
  const tools = [...new Set(items.map((item) => item.toolName))];
  const said =
    titles.length !== 1
      ? say("say.title.batch", { n })
      : tools.length === 1 && labelOf(tools[0]) === titles[0]
        ? say("say.title.batchTool", { title: titles[0], n, tool: tools[0] })
        : sayAs(`${titles[0]} ${n}건`, "say.title.batch", { n });
  return { title: said.text, i18n: { title: said.i18n } };
};

/** 묶음 카드의 덩이: 그 일의 제목과 도구 id(제목을 도구 이름으로 그릴 때), 도구가 준 표. */
export const batchGroup = (one) => {
  const card = [one.card].flat()[0];
  const i18n = { ...(card?.i18n || {}), ...(one.i18n?.title ? { title: one.i18n.title } : {}) };
  return { title: one.title, ...card, tool: one.toolName, ...(Object.keys(i18n).length ? { i18n } : {}) };
};
