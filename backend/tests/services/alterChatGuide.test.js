/** 챗봇이 안내 제목을 골라 읽고 다시 답하는 길(services/alterChatGuide.js). 묻는 꼴이 아니라 고른 제목으로 찾는다. */
import { namedRecordItem, withRecordItems } from "../../src/services/schoolRecordItems.js";
import { answerWithGuides, askedGuides, chatGuideNote, placeList, placesLeft } from "../../src/services/alterChatGuide.js";
import { guideMenu, guidePlaces, readGuides } from "../../src/services/alterGuideRetrieve.js";
import { buildAlterGuideLinks } from "../../src/services/alterGuideLinks.js";

const teacher = { auth: "member", isSchoolManager: false };

describe("안내 고르기", () => {
  test("볼 수 있는 안내의 제목만 싣는다", () => {
    expect(chatGuideNote(teacher)).toContain("학부모가 보는 화면");
    expect(chatGuideNote(teacher)).not.toContain("아카데미 관리");
    expect(chatGuideNote({ auth: "admin" })).toContain("아카데미 관리");
    expect(guideMenu(teacher).some((one) => one.key.includes("README"))).toBe(false);
  });

  test("제목만으로 모르는 안내에는 무엇이 있는지 붙이고, 짧은 제목으로 골라도 찾는다", () => {
    expect(chatGuideNote(teacher)).toContain("목표(내 수강 학점·평가·할 일 현황)");
    for (const said of ["목표", "목표(내 수강 학점·평가·할 일 현황)"]) expect(readGuides({ titles: [said], query: "졸업 학점", ...teacher })[0].key).toBe("user-guide/goals.md");
  });

  test("표시에서 제목을 둘까지 읽고, 표시가 없으면 null", () => {
    expect(askedGuides("[[안내: 학부모가 보는 화면, 출석부, 평가]]")).toEqual(["학부모가 보는 화면", "출석부"]);
    expect(askedGuides("[[안내:목표")).toEqual(["목표"]);
    expect(askedGuides("평가는 수업 안에 있습니다.")).toBeNull();
  });

  test.each([
    ["학부모가 자녀 출결도 확인할 수 있어?", ["학부모가 보는 화면"], "user-guide/parent.md", "출석과 낸 과제"],
    ["학부모도 Alter 쓸 수 있어?", ["학부모가 보는 화면"], "user-guide/parent.md", "Alter"],
    ["2학년 과학 출결은 어디에 적어?", ["출석부"], "user-guide/attendance.md", "담당 수업"],
    ["졸업하려면 학점 몇 개 들어야 해?", ["목표"], "user-guide/goals.md", "총 학점"],
    ["세특은 어디서 입력해?", ["평가"], "user-guide/evaluation.md", "담당 수업"],
  ])("%s", (query, titles, key, text) => {
    const hits = readGuides({ titles, query, ...teacher });
    expect(new Set(hits.map((hit) => hit.key))).toEqual(new Set([key]));
    expect(hits[0].index).toBe(0);
    expect(hits.map((hit) => hit.content).join("\n")).toContain(text);
  });

  test("목록에 없는 제목이면 전체에서 찾고, 못 보는 안내는 주지 않는다", () => {
    const hits = readGuides({ titles: ["아카데미 관리"], query: "출석부는 어디 있어?", ...teacher });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((hit) => hit.key.startsWith("user-guide/") || hit.key === "INDEX.md")).toBe(true);
  });
});

describe("다시 답하기", () => {
  const turn = (texts) => {
    const systems = [];
    const ask = async (system) => { systems.push(system); return { text: texts[systems.length - 1] }; };
    return { systems, args: { ask, systemInstruction: "처음", query: "학부모도 Alter 쓸 수 있어?", who: teacher, withGuides: (hits) => hits.map((hit) => hit.content).join("\n") } };
  };

  test("표시가 오면 고른 안내를 실어 한 번 더 부른다", async () => {
    const { systems, args } = turn(["[[안내: 학부모가 보는 화면]]", "학부모 화면에는 없습니다."]);
    const out = await answerWithGuides(args);
    expect(out.text).toBe("학부모 화면에는 없습니다.");
    expect(systems).toHaveLength(2);
    expect(systems[1]).toContain("Alter");
    expect(out.hits[0].key).toBe("user-guide/parent.md");
  });

  test("표시가 없으면 한 번으로 끝나고, 또 표시만 적으면 보이지 않는다", async () => {
    const plain = turn(["안녕하세요."]);
    expect(await answerWithGuides(plain.args)).toEqual({ text: "안녕하세요.", hits: [] });
    expect(plain.systems).toHaveLength(1);
    expect((await answerWithGuides(turn(["[[안내: 평가]]", "[[안내: 평가]]"]).args)).text).toBe("");
  });
});

describe("읽은 안내에 답이 없을 때", () => {
  const manager = { auth: "member", isSchoolManager: true };
  const query = "계정 없이 신청서 받으려면 어떻게 해?";

  test("소제목 번호를 고르면 그곳을 읽고 다시 답한다", async () => {
    const places = guidePlaces({ query, ...manager });
    const n = places.findIndex((one) => one.heading === "계정이 없는 사람에게 받기") + 1;
    expect(n).toBeGreaterThan(0);
    const systems = [];
    const texts = ["[[안내: 양식 관리]]", null, "링크를 만듭니다."];
    const ask = async (system) => {
      systems.push(system);
      const listed = system.match(/(\d+)\. 활동 › 계정이 없는 사람에게 받기/);
      return { text: texts[systems.length - 1] ?? `[[안내:${listed[1]}]]` };
    };
    const out = await answerWithGuides({ ask, systemInstruction: "처음", query, who: manager, withGuides: (hits) => hits.map((hit) => hit.content).join("\n") });
    expect(systems).toHaveLength(3);
    expect(systems[2]).toContain("링크를 받은 사람은 로그인하지 않고 답하고");
    expect(systems[2]).not.toContain("다른 안내의 소제목");
    expect(out.text).toBe("링크를 만듭니다.");
    expect(out.hits[0].key).toBe("user-guide/forms.md");
  });

  test("소제목과 함께 물은 말에 가까운 문단을 보인다", () => {
    const shown = (ask) => placeList(guidePlaces({ query: ask, ...manager }));
    expect(shown("학부모가 계정 없이도 신청서를 낼 수 있게 하려면 어떻게 해야 해?")).toContain("링크를 받은 사람은 로그인하지 않고 답하고");
    expect(shown("학생이 수강 신청한 수업을 취소하면 자기평가나 평가는 어떻게 돼?")).toContain("내가 쓴 자기평가가 화면에서 사라집니다");
    expect(shown("학부모가 계정 없이도 신청서를 낼 수 있게 하려면 어떻게 해야 해?")).not.toContain("guide-images");
  });

  test("이미 읽은 소제목은 빼고, 볼 수 없는 안내의 소제목은 주지 않는다", () => {
    const first = guidePlaces({ query, ...manager })[0];
    expect(placesLeft({ query, hits: [{ content: `## ${first.heading}\n본문` }], ...manager })).not.toContainEqual(first);
    expect(guidePlaces({ query: "도입 비용과 토큰", ...manager }).some((one) => one.title.startsWith("도입 안내"))).toBe(true);
    expect(guidePlaces({ query: "도입 비용과 토큰", ...teacher }).some((one) => one.title.startsWith("도입 안내"))).toBe(false);
  });
});

test("챗봇 바로가기: 화면은 첫 안내의 것만, 안내는 둘까지", () => {
  const hits = ["user-guide/evaluation.md", "admin-guide/form-management.md", "user-guide/goals.md"].map((key) => ({ key }));
  const links = buildAlterGuideLinks(hits, { user: { auth: "admin" }, registration: { role: "teacher" }, closest: true });
  expect(links.map((link) => link.title)).toEqual(["수업", "안내: 평가", "안내: 양식 관리"]);
  const menuFirst = buildAlterGuideLinks([{ key: "user-guide/where-to-find.md" }, ...hits], { user: { auth: "member" }, registration: { role: "teacher" }, closest: true });
  expect(menuFirst.map((link) => link.title)).toEqual(["안내: 메뉴 위치", "수업", "안내: 평가"]);
});

describe("기록 안내에는 이 학교의 항목 이름이 붙는다", () => {
  const school = {
    formArchive: [
      { label: "종합의견", authTeacher: "viewAndEditStudents", authStudent: "undefined", authManager: "undefined" },
      { label: "봉사활동", authTeacher: "undefined", authStudent: "view", authManager: "undefined" },
      { label: "인적 사항", authTeacher: "undefined", authStudent: "undefined", authManager: "viewAndEdit" },
    ],
  };
  const read = (who, key = "user-guide/archive.md") => withRecordItems([{ key, content: "본문" }], { school, ...who })[0].content;

  test("메뉴처럼 그 사람에게 보이는 것만 적는다", () => {
    const teacherSees = read({ registration: { role: "teacher" } });
    expect(teacherSees).toContain("항목: 「종합의견」.");
    expect(teacherSees.endsWith("본문")).toBe(true);
    expect(read({ registration: { role: "teacher" }, manager: true })).toContain("항목: 「종합의견」, 「인적 사항」.");
    expect(read({ registration: { role: "student" } })).toContain("항목: 「봉사활동」.");
    expect(read({ registration: { role: "parent" } })).toContain("항목: 없음.");
  });

  test("이름을 부른 항목의 화면으로 바로 간다", () => {
    const links = (message, registration = { role: "teacher" }) => buildAlterGuideLinks([{ key: "user-guide/archive.md" }], { user: { auth: "member" }, school, registration, message }).map((link) => link.path)[0];
    expect(links("종합 의견 화면 열어 줘")).toBe("/archive/종합의견");
    expect(links("인적 사항 화면 열어 줘")).toBe("/archive"); // 이 교사에게 보이지 않는 항목
    expect(links("봉사활동 화면 열어 줘", { role: "student" })).toBe("/myArchive");
    expect(namedRecordItem({ school: { formArchive: [{ label: "의견/요청", authTeacher: "viewStudents" }] }, message: "의견/요청 열어 줘" })).toBe("");
  });

  test("다른 안내와 항목을 읽지 못한 학교에는 붙이지 않는다", () => {
    expect(read({}, "user-guide/goals.md")).toBe("본문");
    expect(read({ school: {} })).toBe("본문");
  });
});
