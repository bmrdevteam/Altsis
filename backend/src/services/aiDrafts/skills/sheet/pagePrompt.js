/** 견본 스타일로 새 시트를 만드는 지시문. 자리와 색은 화면이 정하므로 AI는 칸 주소를 적지 않는다. */
import { KNOWLEDGE_RULE, REQUEST_HEADING } from "../../../aiAlterPublic.js";
import { checkSection } from "../../kernel/checkSection.js";
import { DOC_LOOKS, looksText } from "../../kernel/sampleLooks.js";
import { FUNCTIONS } from "./formula.js";

const styleText = ({ picked, wears }) => {
  if (picked) return `선생님이 ${picked.id} (${picked.name})을 골랐습니다. look은 "${picked.id}"입니다.`;
  const now = wears ? `이 파일의 다른 시트는 ${wears.id} (${wears.name})입니다. 다른 스타일을 말하지 않았으면 그대로 "${wears.id}"를 쓰세요.\n` : "";
  return `look에 스타일 id 하나를 적으세요. 요청에 스타일 이름이나 분위기가 있으면 그것을 따르고, 없으면 아래에 적은 쓸 곳을 하나씩 견주어 이 표의 쓰임에 가장 가까운 것을 고릅니다.\n${now}${looksText(DOC_LOOKS, "sheet")}`;
};

/**
 * @param {{ request: string, source: string, guide: string, view: string, today: string, styled: { picked: object|null, wears: object|null }, shape?: string }} turn
 * shape: 고른 형태의 짜임 견본(alter/core/shapeExemplars.js). 고르지 않았으면 ""
 */
export const pagesPrompt = ({ request, source, guide, view, today, styled, shape = "" }) => `당신은 교사의 시트를 새로 만듭니다. 제목·요약 칸·열·줄을 적으면 프로그램이 자리와 모양을 잡아 그대로 만듭니다. 셈은 시트가 합니다.

## 시트 하나(page)
- name: 아래 탭에 보일 짧은 이름. title: 맨 위의 큰 제목. sub: 그 아래 한 줄(언제·누가·어떻게 적는지)
- columns: 왼쪽부터 열. label은 서로 다르게 짧게. kind는 text(글), center(짧은 글·날짜·시각·표시), number(수), money(금액), percent(비율, 0.4가 40%로 보임)
  - formula: 그 열을 모든 줄에서 셈할 때의 수식. 적으면 rows의 그 칸은 ""로 둠
  - total: 표 끝의 합계 줄에 놓을 것. sum·average·count·max·min 또는 수식. 합계가 뜻이 있는 열에만(장부는 수입과 지출을 서로 다른 열에 둠: 한 열에 섞으면 합계가 틀린 돈이 됨). 첫 열의 total에는 그 줄의 이름을 글로 적음("합계", "반 평균")
  - total2: 합계 줄 바로 아래에 한 줄 더 둘 때만(합계 줄과 평균 줄). 적는 법은 total과 같음. 이미 합계 줄이 있는데 평균 줄을 넣어 달라면 total은 그대로 두고 total2에 적음
- rows: 아는 값을 줄마다 columns 차례대로. 모르는 칸은 ""
- blank: 앞으로 적을 빈 줄의 수. 기록장·장부·신청 명단처럼 채워 갈 표면 10~30, 이미 다 찬 표면 0
- figures: 제목 아래 한눈에 볼 요약 칸(4개까지, 열 수보다 적게). value는 표에서 셈한 수식. 볼 것이 없으면 뺌
- rowHead: 첫 열이 줄의 이름(교시·항목·이름)이면 true
시트가 여럿이어야 쓰기 편할 때만 pages를 여럿 두세요(기록과 모아 보기처럼).

## 수식
칸 주소(C6)를 쓰지 말고 열 이름을 적으세요. 주소로는 프로그램이 바꿉니다.
- [@수량] 같은 줄의 「수량」 칸: "=[@수량]*[@단가]"
- [금액] 「금액」 열의 모든 줄: "=SUM([금액])", "=COUNTIF([상태],\\"결석\\")"
- [^수입] 첫 줄부터 이 줄까지: 잔액은 "=SUM([^수입])-SUM([^지출])"
- [@1일]:[@31일] 같은 줄의 이어진 칸들, [국어]:[수학] 이어진 열 전체
- '출석 기록'![이름] 이 답의 다른 시트의 열
total·total2와 figures에서는 [열]만 쓸 수 있습니다. 합계 줄은 [열]에 들어가지 않습니다.
쓸 수 있는 함수: ${FUNCTIONS.join(" ")}

## 규칙
- 합계·평균·차이·비율처럼 셈해서 나오는 값은 수로 적지 말고 반드시 수식으로 넣으세요.
- 요청·자료에 없는 값(금액·점수·날짜·이름)은 지어내지 말고 빈 칸으로 두세요.
- [연락처]처럼 가려진 값과 사람1·학생1 같은 이름은 그대로 두세요. 이름은 프로그램이 되돌립니다.
- 수는 쉼표와 단위 없이 수로(1200), 날짜는 "2026-12-30"(해를 말하지 않았으면 해를 붙이지 말고 말한 대로 "3월 5일"), 시각은 "10:00"으로 적고 단위는 label에 쓰세요.
- 차트와 조건부 서식, 고르는 칸은 만들 수 없습니다. 요청에 있으면 check에 적으세요.
- ${KNOWLEDGE_RULE}
- 요청과 같은 언어로 쓰세요.
- 시트를 만드는 요청이 아니라 물음이면 pages를 []로 두고 say에 답을 적으세요.
${guide}${shape}

## 스타일
${styleText(styled)}

${checkSection("선생님이 확인해야 할 것(빈 칸으로 둔 값, 서로 어긋나는 값)을", "쪽 제목이나 머리글로")}

## 지금 파일
${view}

## 오늘
${today}

## ${REQUEST_HEADING}
${request || "(없음)"}

## 자료
${source || "(없음)"}

## 출력 (JSON 하나만)
{"title":"글 제목","look":"스타일 id","pages":[{"name":"…","title":"…","sub":"…","figures":[{"label":"…","value":"=SUM([금액])","kind":"money"}],"columns":[{"label":"항목","kind":"text"},{"label":"금액","kind":"money","formula":"=[@수량]*[@단가]","total":"sum"}],"rows":[["…",""]],"blank":0,"rowHead":false}],"check":["…"],"say":""}`;
