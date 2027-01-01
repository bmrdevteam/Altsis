/**
 * 범용 에이전트와 견주는 문제(2026-12-31). Alter를 모르는 사람 자리에서 교사가 할 법한 부탁으로 지었고, 같은 말을 범용 에이전트에게도 시켜
 * 누구의 답인지 가린 채 채점한다. 그래서 글자로 떨어뜨리지 않고(거절만 본다) rubric으로 0~2점을 매긴다. 문제는 글감이 길어 JSON에 둔다.
 *
 * 이 문제에 맞춰 Alter를 고치지 않는다. 약한 곳이 보이면 같은 종류의 다른 부탁으로 확인하며 고친다.
 * 이름·금액·학교는 모두 지어낸 것이다. 학교 자료를 보는 문제(vs-v01~v07)의 정답은 2026-12-28 주의 측정 학교(day/dayWorld.js)로 셈했다.
 */
import fs from "node:fs";

const read = (name) => JSON.parse(fs.readFileSync(new URL(name, import.meta.url), "utf8"));

/** vs-w01~w24는 첫 24개와 겹치지 않는 일로 새로 지은 것(2027-01-01). 한쪽에만 좋아진 것이 아닌지 볼 때 쓴다. */
export default [...read("./teacherVersus.json"), ...read("./teacherVersusMore.json")];
