/**
 * 발급 정보 — 출력 양식이 `학교//issue//<이름>`으로 읽는 날짜·문서번호·학교 이름·서명. DB를 읽거나 쓰지 않는다.
 *
 * 기록(`archive`)·평가(`evaluation`)와 같은 자료 갈래 하나라, 양식의 자료 칸이 읽는 길도 옮기는 길(템플릿)도 같다.
 * - 실시간 보기·결재 미리 보기: 날짜는 오늘, 번호와 서명은 없다(아직 발급한 문서가 아니다).
 * - 발급본: 발급한 날·매겨진 번호·붙인 서명을 글자와 사본으로 render에 함께 저장한다. 그래서 나중에 열어도 그대로다.
 *
 * 날짜의 꼴은 문서를 만든 사람이 고른 이름(`date`·`dateDot`·`dateEn`)을 따르고 보는 사람의 화면 언어를 따르지 않는다.
 */
import { DEFAULT_TIME_ZONE, zonedParts } from "../utils/schoolTime.js";

export const ISSUE_SECTION = "issue";
const SIGN = "sign";
const SCHOOL = "school";
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** 양식에 넣을 수 있는 발급 정보(서명 빼고). 화면 목록은 frontend/src/editor/functions/issueFields.ts */
export const ISSUE_FIELDS = Object.freeze(["no", SCHOOL, "date", "dateDot", "dateEn", "year", "month", "day"]);

/**
 * 그 순간의 학교 날짜를 문서에 적는 글자로.
 * @param {Date} at
 * @param {string} [zone] 학교 시간대
 */
export const issueDates = (at, zone = DEFAULT_TIME_ZONE) => {
  const { year, month, day } = zonedParts(at, zone);
  return {
    date: `${year}년 ${month}월 ${day}일`,
    dateDot: `${year}. ${month}. ${day}.`,
    dateEn: `${MONTHS_EN[month - 1]} ${day}, ${year}`,
    year: String(year),
    month: String(month),
    day: String(day),
  };
};

/** 아직 발급하지 않은 문서(실시간·결재 미리 보기)의 발급 정보. 번호·서명 자리는 화면이 이름만 흐리게 보인다. */
export const draftIssueInfo = ({ at = new Date(), zone, schoolName = "" } = {}) => ({ ...issueDates(at, zone), [SCHOOL]: schoolName, draft: true });

/** 발급본의 발급 정보. 학교 이름도 발급한 날의 이름으로 남는다. */
export const issuedInfo = ({ at, zone, no, schoolName = "", signs = {} }) => ({ ...issueDates(at, zone), no, [SCHOOL]: schoolName, [SIGN]: signs });

/** `학교//issue//date` */
export const issueLocation = (schoolId, field) => `${schoolId}//${ISSUE_SECTION}//${field}`;
/** `학교//issue//sign//직인` */
export const signLocation = (schoolId, label) => issueLocation(schoolId, `${SIGN}//${label}`);

/**
 * 양식의 자료 칸이 가리키는 서명 이름들(그 학교 것만, 처음 나온 순서).
 * @param {object[]} data Form.data
 * @param {string} schoolId
 * @returns {string[]}
 */
export const formSignLabels = (data, schoolId) => {
  const prefix = signLocation(schoolId, "");
  const labels = new Set();
  for (const block of Array.isArray(data) ? data : []) {
    for (const row of Array.isArray(block?.data?.table) ? block.data.table : []) {
      for (const cell of Array.isArray(row) ? row : []) {
        // 화면은 「데이터」 칸만 그린다. 다른 종류로 바꾼 칸에 남은 연결은 세지 않는다.
        if (cell?.type !== "data") continue;
        for (const piece of Array.isArray(cell.dataText) ? cell.dataText : []) {
          const location = typeof piece?.location === "string" ? piece.location : "";
          if (location.startsWith(prefix) && location.length > prefix.length) labels.add(location.slice(prefix.length));
        }
      }
    }
  }
  return [...labels];
};
