import { worldOf } from "../../eval/live/worlds/index.js";
import { loadFilingSeed } from "../lib/filingSeed.js";
import { namedForm } from "../lib/formFinder.js";
import findMyForm from "../defs/findMyForm.tool.js";

const NOW = new Date("2027-03-01T01:00:00Z");
const setup = () => {
  const world = worldOf("requests");
  const opened = [];
  const turnFacts = { hasTool: (name) => opened.includes(name), openTool: async (_, name) => (opened.push(name), { ok: true, note: "" }) };
  const ctx = { academyId: "a", school: { _id: "s", schoolName: "햇살중학교" }, user: { _id: "t1", userId: "t1", userName: "김도윤", auth: "member" }, now: NOW, pageContext: world.context, deps: world.deps, turnFacts };
  return { ctx, opened };
};
const seed = (message) => {
  const { ctx, opened } = setup();
  return loadFilingSeed({ ctx: { ...ctx, userMessage: message }, message, tools: [] }).then((out) => ({ out, opened }));
};

describe("기안·신청 낱말이 없어도 학교 양식의 이름을 말하면 그 양식을 턴 앞에 읽는다", () => {
  test("이름이 든 쓰기 요청이면 칸 목록을 주고 내기 도구를 연다", async () => {
    const trip = await seed("출장 신청서 내 줘. 3월 18일 대전에 가.");
    expect(trip.opened).toEqual(["submit_form_response"]);
    expect(trip.out.data).toContain("「교통수단」");
    const report = await seed("출장 복명서 써서 올려 줘.");
    expect(report.out.data).toContain("학교에 적용할 점");
  });
  test("묻는 말, 새 양식을 만들라는 말, 이름이 없는 말에는 읽지 않는다", async () => {
    for (const text of ["출장 신청서 몇 명 냈어?", "출장 신청서 양식을 새로 만들어 줘", "가정통신문 써 줘"]) {
      const { out, opened } = await seed(text);
      expect(out).toBeNull();
      expect(opened).toEqual([]);
    }
  });
  test("긴 이름이 이기고, 같은 이름이 둘이면 고르지 않는다", () => {
    const pair = (title) => ({ form: { title } });
    expect(namedForm([pair("출장 신청서"), pair("국외 출장 신청서")], "국외 출장신청서 내 줘").form.title).toBe("국외 출장 신청서");
    expect(namedForm([pair("출장 신청서"), pair("출장 신청서")], "출장 신청서 내 줘")).toBeNull();
    const room = { form: { title: "특별실 사용 신청", fields: [{ label: "특별실", type: "select", options: ["과학실", "시청각실"] }] } };
    expect(namedForm([pair("출장 신청서"), room], "시청각실 사용 신청해 줘")).toBe(room);
    expect(namedForm([room], "강당 사용 신청해 줘")).toBeNull(); // 보기에 없는 곳
  });
});

test("find_my_form이 낼 양식 하나를 찾으면 내기 도구를 열고 칸 목록을 준다", async () => {
  const { ctx, opened } = setup();
  const out = await findMyForm.handler({ ...ctx, userMessage: "시청각실 사용 신청해 줘" }, { query: "특별실 사용 신청" });
  expect(opened).toEqual(["submit_form_response"]);
  expect(out.forms[0].id).toBeTruthy();
  expect(out.answerGuide).toContain("보기 과학실 / 음악실");
});
