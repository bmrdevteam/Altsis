/**
 * 고른 형태(draftShapes.js)의 짜임 견본(src/data/exemplars/shapes/<발표·시트·홈페이지>/<형태>.json). 새로 만들 때만, 형태를 골랐을 때만 싣는다.
 * 발표와 홈페이지는 쪽·구역의 차례와 거기 담는 것을, 시트는 모델이 내는 JSON과 같은 꼴을 보인다.
 * 문서 견본은 core/exemplars.js, 활동 견본은 core/activityExemplars.js. No domain imports.
 */
import { readFileSync } from "node:fs";
import { DRAFT_SHAPES, draftShape } from "./draftShapes.js";

const listed = (rows, name) => rows.map((row, at) => `${at + 1}. ${row[name]}: ${row.holds}`).join("\n");
/** 결과물마다의 이름, 짜임을 그리는 법, 받지 않은 것을 다루는 법 */
const KINDS = Object.freeze({
  deck: {
    made: "발표", draw: ({ pages }) => listed(pages, "layout"),
    missing: "받은 사실(수·날짜·이름·결과)이 있어야 쓸 수 있는 쪽인데 받지 않았으면, 지어내지 말고 그 쪽을 두지 않습니다.",
  },
  sheet: {
    made: "시트", draw: ({ pages }) => JSON.stringify({ pages }),
    missing: "이름·점수·금액·날짜는 받은 것만 적고 나머지는 빈 칸으로 둡니다. 이번 쓰임에 맞지 않는 열과 요약 칸은 두지 않습니다.",
  },
  site: {
    made: "홈페이지", draw: ({ blocks }) => listed(blocks, "kind"),
    missing: "받은 사실(수·날짜·이름·한 말)이 있어야 쓸 수 있는 구역인데 받지 않았으면, 지어내지 말고 그 구역을 두지 않습니다.",
  },
});

const read = (kind, id) => JSON.parse(readFileSync(new URL(`../../data/exemplars/shapes/${kind}/${id}.json`, import.meta.url), "utf8"));
const EXEMPLARS = Object.freeze(
  Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, Object.fromEntries(DRAFT_SHAPES[kind].map(({ id }) => [id, read(kind, id)]))])),
);

/**
 * 고른 형태의 짜임과 본받는 법. 고르지 않았거나 모르는 형태면 "".
 * @param {"deck"|"sheet"|"site"} kind
 * @param {string} id 화면이 보낸 context.shape
 */
export const shapeNote = (kind, id) => {
  const shape = KINDS[kind] && draftShape(kind, id);
  if (!shape) return "";
  const { made, draw, missing } = KINDS[kind];
  const one = EXEMPLARS[kind][shape.id];
  return `

## 고른 형태: ${shape.name}
선생님이 이 형태를 골랐습니다. 아래는 이 형태로 잘 만든 ${made}의 짜임입니다. 본받을 것은 짜임, 자세한 정도, 말투입니다. 「」 안의 말과 제목은 보기이니 그대로 옮기지 않습니다.
- 요청이 먼저입니다. 형태는 방향일 뿐 정해진 틀이 아닙니다. 요청한 분량과 차례를 따르고, 맞지 않는 자리는 빼고 필요한 자리는 더하세요.
- ${missing}
- 형태는 주제가 아닙니다. 무엇에 관한 것인지는 요청과 자료에서만 읽으세요.${one.fit ? `\n- ${one.fit}` : ""}
이 짜임이 좋은 까닭:
${one.why.map((line) => `- ${line}`).join("\n")}
<짜임>
${draw(one)}
</짜임>`;
};
