import manageForm from "../defs/manageForm.tool.js";
import { groundedChoice, nearNames, pickTarget, targetAsk } from "../lib/targets.js";

// 이음오피스 아이디어 1: 대상을 고르지 못하면 글 말고 필드(choice)도 돌려주고, 보기 버튼에 들어갈 만큼이면
// 도구가 묻는 카드를 바로 만든다. 모델이 후보 글을 옮겨 적어 ask_user를 부르는 한 턴이 빠진다.
const id = (ch) => ch.repeat(24);
const ROWS = [
  { _id: id("a"), title: "1학기 시간표" },
  { _id: id("b"), title: "2학기 시간표" },
  { _id: id("c"), title: "강의계획서" },
];
const opts = { what: "양식", nameOf: (row) => row.title, idOf: (row) => row._id };

describe("대상 고르기 결과 필드", () => {
  test("여럿이면 reason ambiguous와 후보 id·이름을 돌려준다", () => {
    const out = pickTarget(ROWS, "시간표", opts);
    expect(out.many).toBe(true);
    expect(out.choice).toEqual({
      reason: "ambiguous",
      what: "양식",
      query: "시간표",
      candidates: [
        { id: id("a"), label: "1학기 시간표" },
        { id: id("b"), label: "2학기 시간표" },
      ],
    });
  });

  test("없으면 reason target_not_found와 가까운 이름(didYouMean)을 돌려준다", () => {
    const out = pickTarget(ROWS, "강의 일정", opts);
    expect(out.choice.reason).toBe("target_not_found");
    expect(out.choice.candidates).toEqual([]);
    expect(out.choice.didYouMean[0]).toBe("강의계획서");
    expect(nearNames(["가나다", "라마바"], "사아자")).toEqual([]);
  });

  test("하나면 choice 없이 row만", () => {
    expect(pickTarget(ROWS, "강의계획서", opts)).toEqual({ row: ROWS[2] });
  });
});

describe("묻는 카드 바로 만들기", () => {
  test("후보가 2~6개면 보기마다 ref에 id가 붙은 카드", () => {
    const ask = targetAsk({ mode: "chat" }, pickTarget(ROWS, "시간표", opts));
    expect(ask.question).toBe("어느 양식인지 골라 주세요.");
    expect(ask.facts).toBe("「시간표」에 맞는 양식이 2개입니다.");
    expect(ask.options).toEqual([
      { label: "1학기 시간표", ref: id("a") },
      { label: "2학기 시간표", ref: id("b") },
    ]);
    expect(ask.allowText).toBe(true);
    expect(ask.id).toMatch(/^[a-f0-9]{16}$/);
  });

  test("이름이 같은 후보는 id 끝으로 구별한다", () => {
    const twins = [{ _id: id("d"), title: "출석부" }, { _id: id("e"), title: "출석부" }];
    const ask = targetAsk({}, pickTarget(twins, "출석부", opts));
    expect(ask.options.map((one) => one.label)).toEqual(["출석부 · dddd", "출석부 · eeee"]);
  });

  test("무인 실행, 후보가 없거나 7개 넘으면 카드를 만들지 않는다", () => {
    expect(targetAsk({ mode: "schedule" }, pickTarget(ROWS, "시간표", opts))).toBeNull();
    expect(targetAsk({}, pickTarget(ROWS, "없는 양식", opts))).toBeNull();
    const many = Array.from({ length: 7 }, (_, i) => ({ _id: String(i).repeat(24), title: `시간표 ${i}` }));
    expect(targetAsk({}, pickTarget(many, "시간표", opts))).toBeNull();
  });
});

describe("쓰기 도구가 카드를 넘긴다", () => {
  const manager = { _id: "u1", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
  const FORMS = [
    { _id: id("a"), title: "1학기 시간표", type: "timetable", archived: false, data: [] },
    { _id: id("b"), title: "2학기 시간표", type: "timetable", archived: false, data: [] },
  ];
  test("manage_form은 고르지 못하면 오류와 함께 묻는 카드를 돌려준다", async () => {
    const out = await manageForm.propose(
      { user: manager, academyId: "acad", userMessage: "시간표 양식 복사해 줘", pageContext: {}, mode: "chat", deps: { loadAdminForms: async () => FORMS } },
      { action: "copy", form: "시간표" }
    );
    expect(out.summary).toMatch(/2개입니다/);
    expect(out.ask.options.map((one) => one.ref)).toEqual([id("a"), id("b")]);
    expect(out.ask.options[0].label).toBe("1학기 시간표(시간표)");
  });
});

describe("groundedChoice(#1312 재검증)", () => {
  const list = [{ id: "a", title: "12월16일 18시 마감 점검 양식" }, { id: "b", title: "12월16일 15시29분 제출 점검" }, { id: "c", title: "12월16일 17시 마감 재점검 양식" }];
  const opts = (said) => ({ what: "활동", nameOf: (one) => one.title, idOf: (one) => one.id, said });
  test("새 이름의 낱말만 맞는 여러 활동이면 묻는다", () => {
    const asked = groundedChoice(list, list[0], opts("그 양식 이름 바꿔 줘. '[Muse 시험] 12월16일 19시 점검 양식'으로 바꿔 줘."));
    expect(asked.choice.candidates.map((one) => one.id)).toEqual(["a", "c"]);
  });
  test("이름 낱말이 없으면 전체가 후보, 이름을 말했으면 묻지 않는다", () => {
    expect(groundedChoice(list, list[1], opts("그거 바꿔 줘")).choice.candidates).toHaveLength(3);
    expect(groundedChoice(list, list[1], opts("15시29분 제출 점검 이름 바꿔 줘"))).toBeNull();
    expect(groundedChoice(list.slice(0, 1), list[0], opts("그거 바꿔 줘"))).toBeNull();
  });
  test("따옴표로 댄 이름과 비슷하지만 다른 대상이면 못 찾았다고 돌려준다(#1757 51R)", () => {
    const posts = [{ id: "a", title: "[Muse 시험] 1728 공개 글A" }];
    const other = groundedChoice(posts, posts[0], { ...opts("'[Muse 시험] 1728 공개 글B' 글을 공개로 올려 줘."), what: "글", missing: " 새 글일 수 있습니다." });
    expect(other).toMatchObject({ missing: true, choice: { reason: "target_not_found", query: "[Muse 시험] 1728 공개 글B" } });
    expect(other.error).toMatch(/「\[Muse 시험\] 1728 공개 글B」가 없다고 알리세요\. 새 글일 수 있습니다\./);
    // 같은 이름, 줄여 부른 이름, 새 이름으로 준 따옴표 글은 그 대상을 가리킨다.
    expect(groundedChoice(posts, posts[0], opts("'[Muse 시험] 1728 공개 글A' 공개해 줘"))).toBeNull();
    expect(groundedChoice(posts, posts[0], opts("'1728 공개 글A' 공개해 줘"))).toBeNull();
    const forms = [{ id: "s", title: "봄 신청서 1" }];
    expect(groundedChoice(forms, forms[0], opts("봄 신청서 이름을 '봄 신청서 2'로 바꿔 줘"))).toBeNull();
  });
});

