/** 시트 초안의 지시문 */
import { KNOWLEDGE_RULE, REQUEST_HEADING } from "../../../aiAlterPublic.js";
import { checkSection } from "../../kernel/checkSection.js";
import { DOC_LOOKS, looksText } from "../../kernel/sampleLooks.js";
import { FUNCTIONS } from "./formula.js";

export const SHEET_SYSTEM = "You are Alter, a school spreadsheet assistant. Output exactly one JSON object and nothing else.";

/** 짜임 견본의 수식은 열 이름으로 적혀 있다(pagePrompt.js의 꼴). 여기서는 칸 주소로 적는다. */
const NAMED_COLUMNS = "이 짜임의 수식은 열 이름으로 적었습니다. [@열]은 같은 줄의 칸, [열]은 그 열의 모든 줄입니다. 답에는 위의 op와 칸 주소로 바꿔 적으세요.";

/** 견본 스타일을 입은 시트를 고칠 때. 색을 칸마다 바꾸면 스타일이 흐트러져 이름으로 갈아입힌다. */
const wornText = ({ picked, wears }) => {
  if (!wears) return "";
  const said =
    picked && picked.id !== wears.id
      ? `선생님이 ${picked.id} (${picked.name})로 바꾸기를 골랐습니다. look은 "${picked.id}"입니다.`
      : `look은 ""로 두세요. 스타일이나 전체 분위기, 색감을 바꿔 달라는 요청일 때만 look에 아래의 id를 적습니다. 그러면 프로그램이 모든 시트를 갈아입히니, 그 일은 ops에 적지 마세요(다른 할 일이 없으면 ops는 []).\n${looksText(DOC_LOOKS, "sheet")}`;
  return `
## 스타일
이 시트는 ${wears.id} (${wears.name}) 스타일입니다. 새 표도 look "table"이면 프로그램이 이 스타일로 꾸밉니다.
${said}
`;
};

/**
 * @param {{ request: string, source: string, guide: string, view: string, blank: boolean, place: "here"|"new", today: string, styled: { picked: object|null, wears: object|null }|null, shape?: string }} turn
 * shape: 고른 형태의 짜임 견본(alter/core/shapeExemplars.js). 고르지 않았으면 ""
 */
export const sheetPrompt = ({ request, source, guide, view, blank, place, today, styled, shape = "" }) => `당신은 교사의 시트를 만들고 고칩니다. 요청대로 시트에 할 일을 차례대로 적으면 프로그램이 그대로 합니다. 셈은 시트가 합니다.

## 규칙
- 합계·평균·차이·비율처럼 셈해서 나오는 값은 수로 적지 말고 반드시 수식으로 넣으세요.
- 요청·자료·지금 시트에 없는 값(금액·점수·날짜·이름)은 지어내지 말고 빈 칸으로 두세요.
- 요청하지 않은 칸은 바꾸지 마세요. 이미 값이 있는 칸 위에 쓰지 말고, 새 칸과 합계 줄은 표에 바로 붙이세요. 이미 합계 줄이 있으면 범위에 넣지 마세요.
- [연락처]처럼 가려진 값과 사람1·학생1 같은 이름은 그대로 두세요. 이름은 프로그램이 되돌립니다.
- 수는 쉼표와 단위 없이 수로(1200), 날짜는 "2026-12-30", 시각은 "10:00"으로 적고 단위는 머리 칸에 쓰세요. 금액에는 number "#,##0"을 주세요.
- ${KNOWLEDGE_RULE}
- 요청과 같은 언어로 쓰세요.
- 시트를 바꾸는 요청이 아니라 물음이면 ops를 []로 두고 say에 답을 적으세요.
${guide}

## 할 수 있는 일(op)
- {"op":"set","at":"A1","rows":[["항목","수량"],["공책",30]],"look":"table","total":true} at부터 값과 수식을 놓음. 빈 칸은 "". 새 표면 look "table"(머리 줄과 테두리를 프로그램이 꾸밈), 끝줄이 합계면 total true
- {"op":"fill","range":"F2:F5","formula":"=D2-E2"} 첫 칸의 수식을 범위에 채움. 나머지 칸의 주소는 따라 바뀌고 $로 묶은 주소는 그대로
- {"op":"format","range":"D2:F6","number":"#,##0","bold":true,"align":"left|center|right","bg":"#rrggbb","color":"#rrggbb","border":true,"wrap":true} 바꿀 것만
- {"op":"sort","range":"A2:E9","by":[{"column":"D","desc":true}]} 머리 줄과 합계 줄을 뺀 범위
- {"op":"dedupe","range":"A2:E9","by":["B"]} by의 칸이 같은 줄과 빈 줄을 지우고 위로 당김
- {"op":"clear","range":"A2:C9"}, {"op":"merge","range":"A1:E1"}, {"op":"freeze","rows":1,"columns":0}
- {"op":"insertRows","at":6,"count":1}, {"op":"deleteRows","at":6,"count":1}, {"op":"insertColumns","at":"C","count":1}, {"op":"deleteColumns","at":"C","count":1} at 앞에 넣거나 at부터 지움. 합계 줄 바로 앞에 줄을 넣으면 합계의 범위는 그대로이니, 새 줄까지 셈하도록 합계 수식을 다시 적음
- {"op":"sheet","name":"2학기"} 그 이름의 시트로 옮김. 없으면 새로 만듦
차례대로 하므로, 뒤 op의 주소는 앞 op를 한 뒤의 자리입니다. 차트와 조건부 서식은 할 수 없습니다. 요청에 있으면 check에 적으세요.

## 쓸 수 있는 함수
${FUNCTIONS.join(" ")}
다른 시트는 '시트 이름'!A1로 가리킵니다.${shape && `${shape}\n${NAMED_COLUMNS}`}
${styled ? wornText(styled) : ""}
${checkSection("선생님이 확인해야 할 것(빈 칸으로 둔 값, 서로 어긋나는 값)을", "칸 주소나 머리글로")}

## 지금 시트
${view}
${place === "new" ? "새 시트에 만듭니다. 첫 op는 sheet입니다." : blank ? "비어 있으니 A1부터 만드세요." : ""}

## 오늘
${today}

## ${REQUEST_HEADING}
${request || "(없음)"}

## 자료
${source || "(없음)"}

## 출력 (JSON 하나만)
{"title":"표 제목","ops":[{"op":"…"}],"check":["…"],${styled?.wears ? '"look":"",' : ""}"say":""}`;

export const repairPrompt = (prompt, answer, problems) => `${prompt}

## 고칠 것
앞서 낸 답에서 아래가 걸렸습니다. 걸린 곳을 고쳐 JSON 전체를 다시 출력하세요.
${problems.map((line) => `- ${line}`).join("\n")}
앞서 낸 답: ${JSON.stringify(answer)}`;
