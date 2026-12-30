/** 홈페이지 초안의 지시문 */
import { KNOWLEDGE_RULE, REQUEST_HEADING } from "../../../aiAlterPublic.js";
import { checkSection } from "../../kernel/checkSection.js";
import { looksText, SITE_LOOKS } from "../../kernel/index.js";
import { SITE_LIMITS } from "./contract.js";

export const SITE_SYSTEM = "You are Alter, a school homepage writer. Output exactly one JSON object and nothing else.";

const KINDS = `- {"kind":"hero","kicker":"윗말","title":"두 줄까지의\\n큰 말","text":"한두 문장","go":"단추","more":"둘째 단추"} 첫머리. 맨 앞에 하나
- {"kind":"figures","items":[{"value":"12","label":"체험 부스"}]} 수 2~4개. 요청이나 자료에 수가 있을 때만
- {"kind":"cards","kicker":"윗말","title":"제목","items":[{"title":"…","text":"…"}]} 나란히 놓을 3~6가지
- {"kind":"story","kicker":"…","title":"…","text":["문단","문단"],"photo":"넣을 사진 설명","flip":true} 글과 사진. flip이면 사진이 왼쪽
- {"kind":"steps","kicker":"…","title":"…","items":[{"when":"13:00","title":"…","text":"…"}]} 시간표, 일정, 차례. 서로 다른 일이 셋 이상 있을 때만. 시작과 끝만 알면 facts에 시간 한 줄로. text는 제목과 시각에 없는 사실을 알 때만 적고, 없으면 text를 빼세요
- {"kind":"gallery","kicker":"…","title":"…","items":[{"title":"…","text":"…"}]} 사진 자리 여럿. 사진은 선생님이 넣음
- {"kind":"faq","kicker":"…","title":"…","items":[{"q":"…","a":"…"}]} 묻고 답하기
- {"kind":"facts","kicker":"…","title":"…","rows":[["장소","…"]]} 장소, 연락처, 준비물 같은 사실
- {"kind":"quote","text":"…","by":"…"} 요청이나 자료에 실제로 있는 말만
- {"kind":"call","title":"…","text":"…","go":"단추"} 끝맺는 말과 단추`;

/** 그림을 찾는 학교에서만 싣는다. 실제 모습이어야 할 자리에 남의 사진이 들어가면 읽는 사람이 우리 학교로 안다. */
const FINDING = `

## 사진 찾기
story와 gallery의 사진 자리에는 프로그램이 어울리는 사진을 찾아 넣을 수 있습니다. 사물이나 자연, 재료처럼 어디서 찍어도 같은 것이 이해를 돕는 자리에만 "find"에 찾을 낱말을 1~3개 적으세요(구체적인 사물·장면, 꼭 보여야 할 것을 맨 앞에). story는 "photo" 옆에 "find":"새싹 흙", gallery는 items의 하나마다 {"title":"…","text":"…","find":"나무 숟가락"}. 모두 ${SITE_LIMITS.pictures}곳까지.
- 우리 학교의 학생, 선생님, 교실, 작품, 지난 행사처럼 실제 모습이어야 하는 자리에는 find를 적지 마세요. 그 자리에는 선생님이 사진을 넣습니다.
- 사람 이름과 학교 이름은 낱말에 넣지 마세요.`;
/** 고칠 때는 말한 사진만 바꾼다(화면의 samples/sitePhotos.ts가 있던 사진을 이어 놓는다). */
const KEEPING = `
set으로 다시 쓴 구역에 있던 사진은 프로그램이 이어 놓습니다. 그래서 set의 find는 사진을 넣거나 바꿔 달라는 요청일 때만 적으세요. 적으면 있던 사진이 그 사진으로 바뀝니다.`;

const editing = (view, withPictures) => `## 열린 홈페이지
${view}

## 고치기
열린 홈페이지를 고치는 요청이면 blocks 대신 edits에 할 일만 적으세요. 적지 않은 구역은 사진까지 그대로 남습니다. 번호는 모두 고치기 전의 번호입니다.${withPictures ? KEEPING : ""}
- {"op":"text","n":2,"from":"지금 있는 글자 그대로","to":"바꿀 글"} 낱말이나 문장만 바꿀 때. 한 줄 안에서만
- {"op":"set","n":2,"block":{…}} 구역을 새로 씀. ${withPictures ? "" : "그 구역에 넣은 사진은 지워지므로 "}text로 될 일이면 쓰지 않음
- {"op":"insert","after":3,"block":{…},"menu":"메뉴 이름"} 3번 뒤에 넣음. 맨 앞은 0. menu는 메뉴에도 넣을 때만
- {"op":"remove","n":4}, {"op":"move","n":5,"after":1}
- {"op":"name","text":"홈페이지 이름"}, {"op":"foot","text":"바닥글"}
스타일만 바꾸는 요청이면 edits는 []로 두고 look만 적으세요. 스타일을 바꾸지 않으면 look은 ""입니다. 처음부터 새로 만들어 달라는 요청일 때만 blocks를 쓰세요.`;

/**
 * @param {{ request: string, source: string, guide: string, view: string, foreign: boolean, picked: object|null, today: string, schoolName: string, withPictures?: boolean, shape?: string }} turn
 * withPictures: 사진 자리에 그림을 찾아 넣는가. shape: 고른 형태의 짜임 견본(alter/core/shapeExemplars.js). 고르지 않았으면 ""
 * foreign: 우리 스타일이 아닌 홈페이지(붙여 넣은 HTML, 웹앱)가 열려 있어 구역을 고칠 수 없다
 */
export const sitePrompt = ({ request, source, guide, view, foreign, picked, today, schoolName, withPictures = false, shape = "" }) => `당신은 학교의 홈페이지를 씁니다. 구역의 글과 스타일 이름만 정하면 프로그램이 그립니다.

## 규칙
- 요청과 자료에 없는 학교 사실(이름, 날짜, 시각, 장소, 연락처, 인원, 금액, 실적, 학생의 말)은 지어내지 마세요. 선생님이나 학생의 생각과 다짐도 지어내지 않습니다.
- 모르는 것은 빼고 check에 적으세요. 읽는 사람에게 꼭 있어야 할 것만 facts의 값에 「(선생님이 채움)」으로 두고, 이름, 제목, 문장, 단추, 바닥글, 묻고 답하기에는 그 말을 쓰지 마세요.
- 한 사실은 한 구역에서만 말하세요(첫머리의 날짜와 장소만 facts에 한 번 더). 앞 구역을 말만 바꿔 되풀이하는 구역은 만들지 마세요.
- ${KNOWLEDGE_RULE}
- 구역의 수는 쓸 사실의 양에 맞춥니다. 한두 줄 요청이면 3~5개, 자료가 넉넉하면 6~9개. 요청에 맞는 것을 골라 차례를 짜고, 같은 kind를 잇달아 쓰지 마세요. 늘 같은 짜임으로 만들지 말고 무엇을 알리는 홈페이지인지에 따라 달리하세요.
- 단추(go, more)는 메뉴에 있는 구역으로 갑니다. 그 메뉴 이름을 넣어 「일정 보기」처럼 쓰세요. 신청이나 문의처럼 바깥으로 가야 하는 단추면 「단추에 신청 주소 걸기」처럼 check에 적으세요.
- 제목은 짧고 구체적으로, 글은 한두 문장으로 쓰세요. 「최고의」, 「함께하는 미래」처럼 어느 학교에나 맞는 말은 쓰지 마세요.
- 글에는 태그, 마크다운, 색을 넣지 마세요. 요청과 같은 언어로 쓰세요.
- 홈페이지를 만들거나 고치는 요청이 아니라 물음이면 say에만 답하세요. 타이머나 퀴즈처럼 움직이는 웹앱은 여기서 만들 수 없으니, 글쓰기의 「견본」에서 웹앱을 고르도록 say에 적으세요.
${guide}

## 스타일
${picked ? `선생님이 ${picked.id} (${picked.name})을 골랐습니다. look은 "${picked.id}"입니다.` : `요청에 스타일 이름이나 분위기가 있으면 그것을 따르고, 없으면 무엇을 누구에게 알리는지에 맞는 것을 고르세요.\n${looksText(SITE_LOOKS)}`}

## 구역(kind)
${KINDS}${withPictures ? FINDING : ""}${shape}

${view ? editing(view, withPictures) : foreign ? "## 열린 홈페이지\n이 스타일로 만든 것이 아니어서 구역을 고칠 수 없습니다. 고치는 요청이면 say에 그렇게 적고 blocks는 []로 두세요. 새로 만드는 요청이면 blocks를 쓰세요(지금 것을 바꿉니다)." : ""}

${checkSection("선생님이 확인하거나 채워야 할 것을", "구역 제목으로")}

## 오늘
${today}

## 학교 이름
${schoolName || "(모름. 적지 않습니다)"}

## ${REQUEST_HEADING}
${request || "(없음)"}

## 자료
${source || "(없음)"}

## 출력 (JSON 하나만)
{"title":"글 제목","look":"스타일 id","name":"홈페이지 이름","menu":[["메뉴",3]],"blocks":[…],"foot":"바닥글"${view ? ',"edits":[…]' : ""},"check":["…"],"say":""}
menu의 수는 blocks의 몇 번째 구역인지(1부터)입니다.`;

export const repairPrompt = (prompt, answer, problems) => `${prompt}

## 고칠 것
앞서 낸 답에서 아래가 걸렸습니다. 걸린 곳을 고쳐 JSON 전체를 다시 출력하세요.
${problems.map((line) => `- ${line}`).join("\n")}
앞서 낸 답: ${JSON.stringify(answer)}`;
