/** 발표 초안의 지시문. 글 쓰기(또는 있는 쪽 고치기) 한 번, 「자유」면 새 쪽마다 디자인 한 번. */
import { KNOWLEDGE_RULE, REQUEST_HEADING } from "../../../aiAlterPublic.js";
import { checkSection, FIXED_SECTION } from "../../kernel/checkSection.js";
import { DECK_LOOKS, looksText } from "../../kernel/sampleLooks.js";
import { DECK_LIMITS } from "./contract.js";

export const DECK_SYSTEM = "You are Alter, a school presentation assistant. Output exactly one JSON object and nothing else.";

const layoutsText = (styled) => `## 짜임과 채울 칸
- cover: title, sub(대상·단원 한 줄)${styled ? ", kicker(제목 위의 짧은 말. 과목이나 행사의 갈래), foot(맨 아래 한 줄. 받은 글에 있는 날짜나 만든 곳. 없으면 뺌)" : ""}
- ask: title(물음 하나), sub(활동 방법 한 줄)
- list: title, items 2~5개
- points: title, items 2~4개(나란한 개념)
- steps: title, items 2~5개(순서)
- compare: title, sides 2개 [{"h":"왼쪽 이름","items":[…]}, …], 한쪽에 5개까지
- table: title, rows [["머리",…],["값",…]], 5칸 8줄까지
- big: title, num(수나 낱말 하나), sub(뜻)
- end: title, items 2~4개(정리)
- 어느 짜임이든 notes(그 쪽을 보이며 할 말, 2~4문장)를 더할 수 있습니다. 화면에는 보이지 않는 발표자 메모입니다. 메모나 대본, 발표자 노트를 부탁했을 때만 적습니다.
- items의 하나는 {"h":"핵심 말(15자 안팎)","t":"덧붙이는 말(40자 안팎, 없어도 됨)"}`;
const LOOK_WORDS = "look은 #rrggbb 여섯 가지입니다. bg 바탕, ink 바탕 위의 글, deep 짙은 바탕, on 짙은 바탕 위의 글, soft 옅은 칸, accent 강조 바탕. ink는 bg·soft·accent 위에서, deep은 bg·soft 위에서, on은 deep 위에서 잘 읽혀야 합니다.";

/**
 * 견본의 스타일로 그릴 때: 모델은 이름만 고르고 색과 자리는 화면이 정한다.
 * @param {{ picked: object|null }} styled picked는 선생님이 고른 스타일
 */
const styleText = ({ picked }) =>
  picked
    ? `선생님이 ${picked.id} (${picked.name})을 골랐습니다. look은 "${picked.id}"입니다.`
    : `look에 스타일 id 하나를 적으세요. 요청이나 느낌에 스타일 이름이나 분위기가 있으면 그것을 따르고, 없으면 아래에 적은 쓸 곳을 하나씩 견주어 이 발표의 과목·주제와 볼 사람에 가장 가까운 것을 고릅니다.\n${looksText(DECK_LOOKS, "deck")}`;
/** 그림 자리가 있는 짜임 */
const picturedText = (styled) => (styled ? "ask·list·big" : "cover·ask·list·big·end");

/**
 * @param {{ request: string, source: string, guide: string, mood: string, withPictures: boolean, free: boolean, together: boolean, styled: { picked: object|null }|null, shape?: string }} turn
 * shape: 고른 형태의 짜임 견본(alter/core/shapeExemplars.js). 고르지 않았으면 ""
 */
export const writePrompt = ({ request, source, guide, mood, withPictures, free, together, styled, shape = "" }) => `당신은 교사의 수업 발표를 만듭니다. 요청과 자료로 쪽마다 들어갈 글을 쓰고 알맞은 짜임을 고릅니다. 글자 크기와 자리는 프로그램이 정합니다.

## 규칙
- ${KNOWLEDGE_RULE}
- 멀리서 읽는 화면입니다. 한 쪽에 생각 하나, 한 줄은 짧은 말로 쓰고 자료의 문장을 통째로 옮기지 마세요.
- 자료가 있으면 자료의 차례와 내용을 따르고, 중요한 내용이 빠지지 않게 하세요.
- 요청·자료에 없는 학교 사실(날짜·장소·이름·금액·점수)은 지어내지 말고 「(선생님이 채움)」으로 두세요.
- 쪽 수는 요청을 따르고, 말이 없으면 내용에 맞게 ${DECK_LIMITS.defaultPages}쪽 안팎, 많아도 ${DECK_LIMITS.pages}쪽입니다.
- 첫 쪽은 cover, 마지막 쪽은 end로 하고 같은 짜임을 세 번 이어 쓰지 마세요. 견줄 것은 compare나 table, 순서는 steps, 기억할 수 하나는 big, 생각을 여는 물음은 ask로 씁니다.
- 요청과 같은 언어로 쓰세요.
${guide}

${layoutsText(styled)}${shape}

## ${styled ? "스타일" : "색"}
${styled ? styleText(styled) : `${LOOK_WORDS} 과목과 느낌에 맞게 고르세요.`}
느낌: ${mood || "(정하지 않음. 과목과 내용에 어울리게)"}
${free ? 'style에는 모든 쪽이 함께 따를 디자인을 두 문장으로 적으세요(여백, 되풀이할 도형, 배치의 버릇).\n' : ""}${withPictures ? `
## 그림
그림이 이해를 돕는 쪽에만 picture에 사진을 찾을 낱말을 1~3개 적으세요(구체적인 사물·장면, 꼭 보여야 할 것을 맨 앞에. 예: "새싹 흙"). ${picturedText(styled)} 가운데 쪽 수의 절반까지. 사람 이름과 학교 이름은 적지 마세요.
` : ""}
${together ? DESIGN_TOGETHER : ""}
${checkSection("선생님이 쓰기 전에 확인해야 할 것(자료끼리 다른 값, 자료가 없어 일반 지식으로 쓴 사실)을", "쪽 번호나 쪽 제목으로")}

${FIXED_SECTION}

## ${REQUEST_HEADING}
${request || "(없음)"}

## 자료
${source || "(없음)"}

## 출력 (JSON 하나만)
{"title":"발표 제목","look":${styled ? '"스타일 id"' : '{"bg":"#ffffff","ink":"#…","deep":"#…","on":"#…","soft":"#…","accent":"#…"}'},${free ? '"style":"…",' : ""}"pages":[{"layout":"cover","title":"…","sub":"…"${styled ? ',"kicker":"…"' : ""}${withPictures && !styled ? ',"picture":"…"' : ""}${together ? ',"design":{…}' : ""}},{"layout":"points","title":"…","items":[{"h":"…","t":"…"}]}],"fixed":[],"check":["…"]}`;

const ELEMENTS = `- 도형: {"type":"shape","shape":"rect|roundRect|ellipse|triangle|rightArrow|chevron|diamond|parallelogram|hexagon|donut|line|lineArrow","x":0,"y":0,"w":100,"h":100,"fill":"#…","stroke":{"color":"#…","widthPt":2},"rotationDeg":0}
- 글: {"type":"text","x":72,"y":60,"w":800,"h":90,"valign":"top|middle|bottom","paragraphs":[{"align":"left|center|right","lineSpacingPct":115,"spaceAfterPt":8,"runs":[{"text":"…","sizePt":36,"bold":true,"color":"#…"}]}]}
- 도형에 paragraphs를 넣으면 도형 안에 글이 들어갑니다.
- fill과 background에는 {"kind":"linear","angleDeg":45,"stops":[{"offset":0,"color":"#…"},{"offset":1,"color":"#…"}]}도 쓸 수 있습니다.`;
const TABLE_ELEMENT = '- 표: {"type":"table","x":72,"y":180,"w":1136,"h":460} (글과 색은 프로그램이 채웁니다. 표의 글을 따로 적지 마세요)';

const DESIGN_RULES = `- 화면은 가로 1280, 세로 720(px)입니다. 쪽의 내용에 맞는 배치를 새로 생각하세요. 관계를 도형으로 드러내고, 제목은 크게, 덜 중요한 글은 작게 둡니다.
- 그 쪽의 글을 빠짐없이, 글자를 바꾸지 말고 놓습니다. 다른 글을 더하지 마세요.
- 글자는 18pt 이상. 제목 30~60pt, 본문 20~28pt. 1pt는 1.33px이고 한글 한 글자의 너비는 글자 크기와 같습니다. 칸의 w·h를 글이 들어갈 만큼 잡으세요.
- 글끼리 겹치지 않고, 글은 모두 가장자리에서 40px 안쪽에 둡니다.
- elements는 앞의 것이 아래에 깔립니다. 바탕 도형, 그림, 글의 순서로 25개까지 적으세요.`;

/** 다른 AI 앱에 한 번에 맡길 때는 쪽마다의 디자인도 함께 받는다. */
const DESIGN_TOGETHER = `
## 쪽마다의 디자인
pages의 쪽마다 "design":{"background":"#…","elements":[…]}도 적으세요.
${DESIGN_RULES}
${ELEMENTS}
${TABLE_ELEMENT}
- 그림: picture를 적은 쪽에는 {"type":"image","x":0,"y":0,"w":480,"h":720}을 하나 놓으세요. 프로그램이 사진을 찾아 틀에 맞게 잘라 넣습니다. 그림 위에 글을 두려면 색을 채운 도형을 먼저 깝니다.
`;

/** 쪽 하나의 디자인. 긴 자료는 다시 보내지 않고 그 쪽의 글만 보낸다. */
export const designPrompt = ({ page, at, total, look, style, mood, picture, problems, previous }) => `발표의 ${at + 1}/${total}쪽을 디자인합니다.

## 이 쪽의 글
${JSON.stringify(page.rows ? { layout: page.layout, title: page.title, table: page.rows } : { layout: page.layout, title: page.title, sub: page.sub, num: page.num, items: page.items, sides: page.sides })}

## 디자인
느낌: ${mood || "(내용에 어울리게)"}
모든 쪽의 약속: ${style || "넉넉한 여백과 큰 제목, 단순한 도형"}
색: ${JSON.stringify(look)}
${picture ? `그림: 이 쪽에 사진 한 장이 있습니다(가로 ${picture.width}, 세로 ${picture.height}). {"type":"image","x":…,"y":…,"w":…,"h":…}로 한 번 놓으세요. 틀에 맞게 잘려 들어갑니다. 글을 그림 위에 두려면 색을 채운 도형을 먼저 깝니다.\n` : ""}
## 규칙
${DESIGN_RULES}

## 요소
${ELEMENTS}${page.rows ? `\n${TABLE_ELEMENT}` : ""}
${problems?.length ? `
## 고칠 것
앞서 그린 쪽에서 아래가 걸렸습니다. 걸린 곳을 고쳐 쪽 전체를 다시 출력하세요.
${problems.map((line) => `- ${line}`).join("\n")}
앞서 그린 쪽: ${JSON.stringify(previous)}
` : ""}
## 출력 (JSON 하나만)
{"background":"#…","elements":[…]}`;

/** 견본 스타일을 입은 발표를 고칠 때. 색을 하나씩 바꾸면 스타일이 흐트러져 이름으로 갈아입힌다. */
const wornText = ({ picked, wears }) => `## 스타일
${wears ? `이 발표는 ${wears.id} (${wears.name}) 스타일입니다. 새 쪽도 프로그램이 이 스타일로 그립니다.` : `새 쪽은 프로그램이 ${picked.id} (${picked.name}) 스타일로 그립니다.`}
${picked && wears && picked.id !== wears.id
    ? `선생님이 ${picked.id} (${picked.name})로 바꾸기를 골랐습니다. look은 "${picked.id}"입니다.`
    : wears
      ? `look은 ""로 두세요. 스타일이나 전체 분위기, 색감을 바꿔 달라는 요청일 때만 look에 아래의 id를 적습니다. 그러면 프로그램이 모든 쪽을 갈아입히니, 그 일은 ops에 적지 마세요(다른 할 일이 없으면 ops는 []).\n${looksText(DECK_LOOKS, "deck")}`
      : 'look은 ""로 두세요.'}`;

/**
 * 열린 발표를 고친다. 모델은 할 일만 적고, 적지 않은 쪽과 요소는 그대로 남는다.
 * @param {{ request: string, source: string, guide: string, mood: string, withPictures: boolean, free: boolean, together: boolean, view: string, partial: boolean, look: object | null, styled: { picked: object|null }|null, wears: object|null }} turn
 * wears: 열린 발표가 입고 있는 견본 스타일
 */
export const editPrompt = ({ request, source, guide, mood, withPictures, free, together, view, partial, look, styled, wears }) => `당신은 교사가 열어 둔 발표를 고칩니다. 요청을 이루는 데 필요한 일만 ops에 적으면 프로그램이 그대로 합니다. 적지 않은 쪽과 요소는 그대로 남습니다.

## 규칙
- 요청한 것만 고치세요. 말하지 않은 쪽, 글, 그림, 색은 건드리지 마세요. remove와 delete는 지우거나 줄여 달라고 했을 때만 씁니다.
- 쪽과 요소는 아래 「지금 발표」의 번호로 가리킵니다. 앞에서 넣거나 지워도 번호는 읽은 때 그대로입니다. 「이 쪽」은 지금 보는 쪽입니다.
- 글만 바뀌면 text, 표의 글과 줄은 rows로 고칩니다. 그 요소의 디자인과 글자 크기는 그대로 이어집니다.
- text의 lines와 rows는 고친 뒤의 모습 전체입니다. 바꾸지 않는 줄도 글자 그대로 옮기세요. **로 감싼 글은 굵은 글이니 같은 꼴로 적으세요.
- redo는 그 쪽을 새로 그려 손본 디자인이 사라집니다. 나란한 칸의 수나 배치가 달라져야 할 때만 쓰고, 남길 글을 빠짐없이 옮기세요. 그 쪽의 그림을 다시 쓰려면 picture에 그 그림의 번호(수)를 적으세요.
- 쪽을 더하거나 새 발표를 만들어 달라는 요청이면 insert로 새 쪽을 넣습니다. 자리를 말하지 않았으면 지금 보는 쪽 뒤입니다.
- [연락처]처럼 가려진 값이 든 줄은 그대로 두세요.
- ${KNOWLEDGE_RULE}
- 요청·자료·발표에 없는 학교 사실(날짜·장소·이름·금액·점수)은 지어내지 말고 「(선생님이 채움)」으로 두세요.
- 멀리서 읽는 화면입니다. 짧은 말로 쓰고, 발표와 같은 언어로 쓰세요.
- 발표를 바꾸는 요청이 아니라 물음이면 ops를 []로 두고 say에 답을 적으세요.
${guide}

## 할 수 있는 일(op)
- {"op":"text","page":3,"at":2,"lines":["…","**핵심** 덧붙이는 말"]} 3쪽 2번 요소의 글
- {"op":"rows","page":4,"at":2,"rows":[["때","하는 일"],["낮","광합성"]]} 표
- {"op":"style","page":3,"at":[1,2],"size":32,"color":"#rrggbb","bold":true,"align":"left|center|right","fill":"#rrggbb"} 바꿀 것만. fill은 요소의 바탕
- {"op":"box","page":3,"at":2,"x":72,"y":160,"w":600,"h":400} 옮기거나 크기를 바꿈
- {"op":"remove","page":3,"at":2}
- {"op":"background","page":3,"color":"#rrggbb"} 쪽의 바탕. page에 "all"이나 [1,3]도 됨
- {"op":"notes","page":3,"lines":["…"]} 3쪽의 발표자 메모(화면에는 안 보이고 발표하는 사람만 봄). 쪽마다 다른 말이니 쪽마다 하나씩 적습니다. 그 쪽을 보이며 할 말을 2~4문장으로, 쪽의 글을 그대로 읽지 말고 풀어서 씁니다. lines는 고친 뒤의 메모 전체이고, 지우려면 []
${withPictures ? `- {"op":"picture","page":3,"at":2,"find":"새싹 흙"} 그림을 다른 사진으로. at 없이 x, y, w, h를 적으면 새 그림. find는 찾을 낱말 1~3개(사람 이름과 학교 이름은 안 됨)
` : ""}- {"op":"redo","page":3,"pages":[{"layout":"points","title":"…","items":[…]}]} 새 쪽(여럿도 됨)으로 바꿈
- {"op":"insert","after":3,"pages":[{"layout":"list","title":"…","items":[…]}]} 3쪽 뒤에 넣음. 맨 앞은 0
- {"op":"move","page":5,"after":2}, {"op":"delete","page":4}
${partial ? `- {"op":"read","page":[4,5]} 자세히 보기. 「글만」인 쪽은 자리와 색, 도형을 뺀 것이고 「첫머리만」인 쪽은 글도 덜 보인 것입니다. 빠진 것을 알아야 할 수 있는 일이면 짐작하지 말고 이것만 적으세요. 그 쪽을 자세히 붙여 다시 묻습니다. 글만 보고 할 수 있는 일(글, 표, 글자 크기와 색, 쪽의 바탕, 옮기기와 지우기)에는 쓰지 마세요.
` : ""}
${layoutsText(styled)}

${styled ? wornText({ ...styled, wears }) : `## 새 쪽의 색
redo와 insert가 있을 때만 look을 적습니다. ${LOOK_WORDS}
${look ? `쓰던 색: ${JSON.stringify(look)}. 색을 바꿔 달라고 하지 않았으면 그대로 쓰세요.` : "지금 발표의 색에 맞추세요."}`}${mood ? `\n느낌: ${mood}` : ""}
${free ? 'redo와 insert가 있으면 style에 새 쪽이 따를 디자인을 두 문장으로 적으세요. 지금 발표와 어울리게.\n' : ""}${withPictures ? `그림이 이해를 돕는 새 쪽(${picturedText(styled)})에는 "picture":"찾을 낱말"도 적을 수 있습니다.\n` : ""}${together ? DESIGN_TOGETHER : ""}
${checkSection("선생님이 쓰기 전에 확인해야 할 것(서로 어긋나는 값, 요청에 있지만 할 수 없는 일)을", "쪽 번호나 쪽 제목으로")}

## 지금 발표
가로 1280, 세로 720 화면입니다. 요소마다 번호, 종류, [왼쪽,위,너비,높이], 글을 적었습니다.${partial ? " 말한 쪽과 보고 있는 쪽 말고는 줄여 적었습니다." : ""}
${view}

## ${REQUEST_HEADING}
${request || "(없음)"}

## 자료
${source || "(없음)"}

## 출력 (JSON 하나만)
{"title":"발표 제목","ops":[{"op":"…"}],"look":${styled ? '""' : '{"bg":"#…","ink":"#…","deep":"#…","on":"#…","soft":"#…","accent":"#…"}'},${free ? '"style":"…",' : ""}"check":["…"],"say":""}`;

export const repairPrompt = (prompt, answer, problems) => `${prompt}

## 고칠 것
앞서 낸 답에서 아래가 걸렸습니다. 걸린 곳을 고쳐 JSON 전체를 다시 출력하세요.
${problems.map((line) => `- ${line}`).join("\n")}
앞서 낸 답: ${JSON.stringify(answer)}`;
