/**
 * 「문서」 스킬이 글을 쓸 때 아는 것(학교 이름, 오늘)과, 다 쓰고 교사에게 하는 말.
 *
 * 전에는 학교 이름을 몰라 협조 공문의 보내는 곳을 「(선생님이 채움)」으로 비웠고, 영수증 둘의 금액이 같아도 「초안을 만들었습니다」로 끝나
 * 교사가 확인할 것을 알 수 없었다(2026-12-30 deB3 tc-draft-letter·tw-settle).
 */
import { dayKey, weekdayOf } from "../../../../utils/schoolTime.js";
import { loadSchoolTimeZone } from "../../../academyTimeZone.js";

const DAYS = "일월화수목금토";
const CHECK = "<<<CHECK>>>";
const END = "<<<END>>>";
const MORE = "<<<MORE>>>";
const NOTHING = "없음";
const MORE_MAX = 2;

/** 새로 쓰는 글에 싣는 사실. */
export const knownFacts = async ({ academyId, school, now = new Date() }) => {
  const today = dayKey(now, await loadSchoolTimeZone(academyId));
  const name = String(school?.schoolName || "").trim();
  return `\n## 이미 아는 것\n- 오늘: ${today} (${DAYS[weekdayOf(today)]})${name ? `\n- 우리 학교: ${name}` : ""}\n학교 이름이 들어갈 자리는 이 이름으로 채우고 비우지 마세요. 해를 말하지 않은 앞날은 오늘 뒤의 가장 가까운 날로 읽습니다. 지난 지 두 달이 안 된 날을 말했으면 해를 넘기지 말고 그 날짜 그대로 쓰고, 이미 지난 날짜라고 교사에게 할 말에 적습니다. 메모에 줄여 적은 단위나 이름은 앞뒤로 뜻이 분명하면 온전히 풀어 쓰고, 풀어 쓴 것을 교사에게 할 말에 적습니다. 요청에 없으면 오늘 날짜나 작성자 줄을 따로 붙이지 않습니다.\n`;
};

const CHECK_FORMAT = `${CHECK}
교사에게 할 말. 받은 값끼리 어긋나거나 겹치는 것, 정해야 하는데 받지 못한 것, 교사가 말하지 않아 새로 정해 넣은 것을 세 문장까지. 「(선생님이 채움)」으로 둔 칸은 문서를 보고 이 말 뒤에 따로 알리니 여기에 적지 않습니다. 할 말이 없으면 「${NOTHING}」. 문서를 만들었다는 말이나 문서 내용의 요약은 쓰지 않습니다.
${MORE}
교사가 새 문서를 둘 이상 따로 써 달라고 했을 때(「안내문과 역할표를 따로 두 편으로」)만, 이번에 쓰지 않은 문서의 이름을 한 줄에 하나씩. CONTENT에는 맨 앞 한 편만 쓰고, 나머지는 이어서 따로 쓰니 CHECK에서 빠졌다고 말하지 않습니다. 한 편 안의 부분(정답과 해설, 채점 기준표, 회신서)은 나누지 않습니다. 한 편이면 「${NOTHING}」.
`;

/** 출력 형식의 끝 표시 앞에 교사에게 할 말 칸을 넣는다. */
export const withCheck = (format) => format.replace(END, () => `${CHECK_FORMAT}${END}`);

/** 이어서 쓸 문서의 이름. */
export const moreNames = (names) => [...new Set((Array.isArray(names) ? names : []).map((one) => String(one || "").replace(/^[\s\-*•「]+|[」\s]+$/g, "")).filter((one) => one && !one.startsWith(NOTHING) && !one.startsWith("<<<")))].slice(0, MORE_MAX);

/** 답에서 교사에게 할 말과 이어서 쓸 문서 이름을 떼어 낸다. */
export const takeCheck = (text) => {
  const [written, listed = ""] = String(text || "").split(MORE);
  const more = moreNames(listed.split(END)[0].split("\n"));
  const [body, rest] = written.split(CHECK);
  if (rest === undefined) return { text: listed ? `${body}${END}` : body, check: "", more };
  const check = rest.split(END)[0].trim();
  return { text: `${body}${END}`, check: check.startsWith(NOTHING) ? "" : check, more };
};
