/** 발표 초안의 지시문. 글 쓰기 한 번, 「자유」면 쪽마다 디자인 한 번. */
import { KNOWLEDGE_RULE, REQUEST_HEADING } from "../../../aiAlterPublic.js";
import { DECK_LIMITS } from "./contract.js";

export const DECK_SYSTEM = "You are Alter, a school presentation assistant. Output exactly one JSON object and nothing else.";

/**
 * @param {{ request: string, source: string, guide: string, mood: string, withPictures: boolean, free: boolean, together: boolean, after: string }} turn
 */
export const writePrompt = ({ request, source, guide, mood, withPictures, free, together, after }) => `당신은 교사의 수업 발표를 만듭니다. 요청과 자료로 쪽마다 들어갈 글을 쓰고 알맞은 짜임을 고릅니다. 글자 크기와 자리는 프로그램이 정합니다.

## 규칙
- ${KNOWLEDGE_RULE}
- 멀리서 읽는 화면입니다. 한 쪽에 생각 하나, 한 줄은 짧은 말로 쓰고 자료의 문장을 통째로 옮기지 마세요.
- 자료가 있으면 자료의 차례와 내용을 따르고, 중요한 내용이 빠지지 않게 하세요.
- 요청·자료에 없는 학교 사실(날짜·장소·이름·금액·점수)은 지어내지 말고 「(선생님이 채움)」으로 두세요.
- 쪽 수는 요청을 따르고, 말이 없으면 내용에 맞게 ${DECK_LIMITS.defaultPages}쪽 안팎, 많아도 ${DECK_LIMITS.pages}쪽입니다.
- 첫 쪽은 cover, 마지막 쪽은 end로 하고 같은 짜임을 세 번 이어 쓰지 마세요. 견줄 것은 compare나 table, 순서는 steps, 기억할 수 하나는 big, 생각을 여는 물음은 ask로 씁니다.
- 요청과 같은 언어로 쓰세요.
${guide}

## 짜임과 채울 칸
- cover: title, sub(대상·단원 한 줄)
- ask: title(물음 하나), sub(활동 방법 한 줄)
- list: title, items 2~5개
- points: title, items 2~4개(나란한 개념)
- steps: title, items 2~5개(순서)
- compare: title, sides 2개 [{"h":"왼쪽 이름","items":[…]}, …], 한쪽에 5개까지
- table: title, rows [["머리",…],["값",…]], 5칸 8줄까지
- big: title, num(수나 낱말 하나), sub(뜻)
- end: title, items 2~4개(정리)
- items의 하나는 {"h":"핵심 말(15자 안팎)","t":"덧붙이는 말(40자 안팎, 없어도 됨)"}

## 색
look은 #rrggbb 여섯 가지입니다. bg 바탕, ink 바탕 위의 글, deep 짙은 바탕, on 짙은 바탕 위의 글, soft 옅은 칸, accent 강조 바탕. ink는 bg·soft·accent 위에서, deep은 bg·soft 위에서, on은 deep 위에서 잘 읽혀야 합니다. 과목과 느낌에 맞게 고르세요.
느낌: ${mood || "(정하지 않음. 과목과 내용에 어울리게)"}
${free ? 'style에는 모든 쪽이 함께 따를 디자인을 두 문장으로 적으세요(여백, 되풀이할 도형, 배치의 버릇).\n' : ""}${withPictures ? `
## 그림
그림이 이해를 돕는 쪽에만 picture에 사진을 찾을 낱말을 1~3개 적으세요(구체적인 사물·장면, 예: "새싹 흙"). cover·ask·list·big·end 가운데 쪽 수의 절반까지. 사람 이름과 학교 이름은 적지 마세요.
` : ""}${after ? `
## 이미 있는 발표
아래 글 뒤에 이어 붙입니다. 같은 내용을 되풀이하지 마세요.
${after}
` : ""}
${together ? DESIGN_TOGETHER : ""}
## 확인할 것
check에는 선생님이 쓰기 전에 확인해야 할 것(자료끼리 다른 값, 자료가 없어 일반 지식으로 쓴 사실)을 짧게 적으세요. 없으면 []입니다.

## ${REQUEST_HEADING}
${request || "(없음)"}

## 자료
${source || "(없음)"}

## 출력 (JSON 하나만)
{"title":"발표 제목","look":{"bg":"#ffffff","ink":"#…","deep":"#…","on":"#…","soft":"#…","accent":"#…"},${free ? '"style":"…",' : ""}"pages":[{"layout":"cover","title":"…","sub":"…"${withPictures ? ',"picture":"…"' : ""}${together ? ',"design":{…}' : ""}},{"layout":"points","title":"…","items":[{"h":"…","t":"…"}]}],"check":["…"]}`;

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

