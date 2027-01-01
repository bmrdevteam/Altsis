/** 쓰는 법을 안내로 답하는 스킬: 무엇을 볼지는 코드가, 안내 고르기와 답은 짧은 호출 두 번이 한다. */
import { answerFromGuide, findGuide, readGuideReply } from "../guideDelegate.js";

const turn = (message, { input = {}, ctx = {} } = {}) => ({ ctx: { user: { auth: "member" }, ...ctx }, input: { message, history: [], ...input } });
const says = (...replies) => {
  const seen = [];
  return { seen, complete: async (req) => { seen.push(req); return { text: replies[seen.length - 1], usage: { promptTokens: 1, candidatesTokens: 1, totalTokens: 2 } }; } };
};

test.each([
  ["학생 기록은 어디서 써요?", true],
  ["교사 권한 바꾸는 화면 열어 줘", true],
  ["학부모가 자녀 출결 확인할 수 있어?", false],
  ["비밀번호 어떻게 바꿔?", false],
])("맡아 본다: %s", (message, first) => {
  expect(findGuide({ prepared: turn(message) })).toMatchObject({ first });
});

test.each([
  ["시킨 일", turn("수업 평가 권한을 열어 줘")],
  ["첨부", turn("이건 어디에 써?", { input: { files: [{ name: "a.csv", text: "1" }] } })],
  ["앞 물음에 답한 말", turn("어디서 하는 게 좋을까?", { input: { history: [{ role: "user", content: "안내문 써 줘" }, { role: "assistant", content: "장소는 어디인가요?" }] } })],
  ["긴 부탁", turn(`${"가정통신문에 넣을 내용입니다. ".repeat(12)}어디에 쓸까?`)],
  ["영어", turn("Where can I write student records?")],
])("보지 않는다: %s", (_name, prepared) => {
  expect(findGuide({ prepared })).toBeNull();
});

test("고른 안내를 읽고 답한다. 바로가기는 도구가 준 것이다", async () => {
  const prepared = turn("학부모가 자녀 출결 확인할 수 있어?");
  const { seen, complete } = says("<<<GUIDE>>> 학부모가 보는 화면", "<<<ANSWER>>>\n학부모 화면에서는 볼 수 없습니다.");
  const out = await answerFromGuide({ prepared, complete, guide: findGuide({ prepared }) });
  expect(seen).toHaveLength(2);
  expect(seen[1].messages[0].content).toContain("출석과 낸 과제는 보이지 않으니");
  expect(out).toMatchObject({ text: "학부모 화면에서는 볼 수 없습니다.", toolNames: ["search_product_guide"], usage: { totalTokens: 4 } });
  expect(out.links.map((link) => link.title)).toContain("안내: 학부모가 보는 화면");
});

test("관리자가 열어 달라는 화면은 그 화면의 바로가기가 붙는다", async () => {
  const prepared = turn("교사 권한 바꾸는 화면 열어 줘", { ctx: { user: { auth: "admin" }, isSchoolManager: true } });
  const guide = findGuide({ prepared });
  const title = guide.titles.find((one) => one.includes("권한"));
  const out = await answerFromGuide({ prepared, guide, complete: says(`<<<GUIDE>>> ${title}`, "<<<ANSWER>>>\n**학교 관리**에서 바꿉니다.").complete });
  expect(out.links.some((link) => link.path === "/admin/schools/list")).toBe(true);
});

test("화면을 열라는 말에는 가까운 안내를 고르고 넘기지 말라고 한다. 묻는 말에는 적지 않는다", async () => {
  const systems = async (message) => {
    const prepared = turn(message);
    const { seen, complete } = says("<<<GUIDE>>> 학부모가 보는 화면", "<<<ANSWER>>>\n학부모가 자기 계정으로 보는 화면입니다.");
    await answerFromGuide({ prepared, complete, guide: findGuide({ prepared }) });
    return seen.map((req) => req.system.includes("PASS를 쓰지 않습니다"));
  };
  expect(await systems("학부모 화면 열어 줘")).toEqual([true, true]);
  expect(await systems("학부모가 자녀 출결 확인할 수 있어?")).toEqual([false, false]);
});

test("고른 안내에 그 이름의 화면이 없다고 넘겨도 화면을 열라는 말이면 가까운 화면을 준다", async () => {
  const prepared = turn("결재 탭으로 이동해 줘", { ctx: { registration: { role: "teacher" }, school: {} } });
  const guide = findGuide({ prepared });
  const out = await answerFromGuide({ prepared, guide, complete: says("<<<GUIDE>>> 문서", "<<<PASS>>>").complete });
  expect(out.text).toContain("가장 가까운 화면은 「문서」입니다");
  expect(out.links[0]).toMatchObject({ kind: "page", path: "/docs" });
});

test("줄바꿈 표시와 문서 사이 링크를 답에 남기지 않는다", async () => {
  const prepared = turn("학부모가 자녀 출결 확인할 수 있어?");
  const out = await answerFromGuide({ prepared, guide: findGuide({ prepared }), complete: says("<<<GUIDE>>> 학부모가 보는 화면", "<<<ANSWER>>>\n일정에서 봅니다([일정](calendar.md)).</br>").complete });
  expect(out.text).toBe("일정에서 봅니다(일정).");
});

test("안내의 일이 아니거나, 제목이 목록에 없거나, 안내에 답이 없으면 다음으로 넘긴다", async () => {
  const prepared = turn("학부모가 자녀 출결 확인할 수 있어?");
  const guide = findGuide({ prepared });
  const why = async (...replies) => (await answerFromGuide({ prepared, guide, complete: says(...replies).complete })).why;
  expect(await why("<<<PASS>>>")).toBe("pass");
  expect(await why("<<<GUIDE>>> 없는 안내")).toBe("no-title");
  expect(await why("<<<GUIDE>>> 학부모가 보는 화면", "<<<PASS>>>")).toBe("pass");
  expect(readGuideReply("군말\n<<<ANSWER>>>\n답<<<END>>>")).toEqual({ act: "answer", body: "답" });
});

test("있지만 이 사람에게 닫힌 화면이면 있는 자리를 알려 주고, 없다고 답하지 못하게 한다", async () => {
  const systems = async (permissionEnrollmentV2) => {
    const prepared = turn("수강 신청 화면 열어 줘", { ctx: { registration: { role: "teacher", permissionEnrollmentV2 }, school: {} } });
    const guide = findGuide({ prepared });
    const { seen, complete } = says(`<<<GUIDE>>> ${guide.titles[0]}`, "<<<ANSWER>>>\n지금 권한으로는 열리지 않습니다.");
    await answerFromGuide({ prepared, complete, guide });
    return seen.map((req) => req.system.includes("수업 › 수강 신청. 이 교사의 지금 권한으로는"));
  };
  expect(await systems(false)).toEqual([true, true]);
  expect(await systems(true)).toEqual([false, false]);
});

test("읽은 안내에 답이 없으면 소제목에서 한 번 더 고른다", async () => {
  const prepared = turn("계정 없이 신청서 받으려면 어떻게 해?", { ctx: { isSchoolManager: true } });
  const seen = [];
  const complete = async (req) => {
    seen.push(req);
    const at = req.system.match(/(\d+)\. 활동 › 계정이 없는 사람에게 받기/);
    return { text: seen.length === 1 ? "<<<GUIDE>>> 양식 관리" : at ? `<<<MORE>>> ${at[1]}` : "<<<ANSWER>>>\n「계정 없이 받기」를 누릅니다.", usage: { totalTokens: 2 } };
  };
  const out = await answerFromGuide({ prepared, complete, guide: findGuide({ prepared }) });
  expect(seen).toHaveLength(3);
  expect(seen[2].messages[0].content).toContain("링크를 받은 사람은 로그인하지 않고 답하고");
  expect(out).toMatchObject({ text: "「계정 없이 받기」를 누릅니다.", usage: { totalTokens: 6 } });
});
