import {
  CLASS_RECORD_FIRST,
  classRecordFirst,
  courseInMessage,
  recordLines,
  withoutNames,
} from "../lib/classRecordGuard.js";
import writeDocument from "../defs/writeDocument.tool.js";

const LESSON =
  "2학년 과학 다음 시간(8차시)은 '생물 다양성 보전 방안 토의'([9과05-04])이야. 지난 시간엔 학교 주변 생태계 관찰 결과를 나눴어. 수업 계획안 써 줘";

const school = { academyId: "a1", school: { _id: "s1" }, seasonId: "season1", user: { _id: "u1" } };

/** 학교 정보가 있는 ctx. 기록은 대역 loader가 준다. */
const withRecords = (students, calls = []) => ({
  ...school,
  userMessage: LESSON,
  turnFacts: {},
  loadCourseEvaluations: async (input) => {
    calls.push(input);
    if (!input.course) return { courses: [{ classTitle: "1학년 과학" }, { classTitle: "2학년 과학" }] };
    return { detail: true, courses: [{ classTitle: input.course }], students };
  },
});

describe("지난 수업 기록 먼저 읽기", () => {
  it("학교 정보가 없으면 모델에게 읽으라고 한 번 돌려보낸다", async () => {
    const ctx = { userMessage: LESSON, turnFacts: {} };
    expect((await classRecordFirst(ctx, { title: "수업 계획안" }))?.error).toBe(CLASS_RECORD_FIRST);
    // 같은 턴 두 번째는 막지 않는다(기록이 없어도 쓸 수 있게)
    expect(await classRecordFirst(ctx, { title: "수업 계획안" })).toBeNull();
  });

  it("기록을 코드가 직접 읽어 학생 이름을 빼고 건넨다", async () => {
    const calls = [];
    const ctx = withRecords(
      [
        { name: "김하늘", values: { 수행평가: "하늘이는 화단에서 무당벌레가 진딧물을 먹는 모습을 관찰함 010-1234-5678", "세부 능력 및 특기 사항": "성실함" } },
        { name: "이바다", values: { 수행평가: "운동장 가장자리 토끼풀 군락에서 꿀벌 방문을 셈" } },
      ],
      calls
    );
    const out = await classRecordFirst(ctx, { title: "2학년 과학 8차시 수업 계획안" });
    expect(calls[1]).toMatchObject({ course: "2학년 과학", includeText: true });
    expect(out.summary).toContain("무당벌레가 진딧물");
    expect(out.summary).toContain("토끼풀 군락");
    expect(out.summary).not.toMatch(/김하늘|하늘이|이바다|성실함|010-1234/);
    expect(ctx.turnFacts.courseTextRead).toBe(true);
    expect(out.display).toBe("지난 수업 기록 2건 읽음");
  });

  it("읽을 기록이 없으면 돌려보내지 않고 쓰게 둔다", async () => {
    const ctx = withRecords([{ name: "김하늘", values: {} }]);
    expect(await classRecordFirst(ctx, { title: "수업 계획안" })).toBeNull();
  });

  it("평가 글을 이미 읽었으면 돌려보내지 않는다", async () => {
    expect(await classRecordFirst({ userMessage: LESSON, turnFacts: { courseTextRead: true } })).toBeNull();
  });

  it("지난 수업 말이 없거나 교과 내용 문서가 아니면 그대로 쓴다", async () => {
    expect(await classRecordFirst({ userMessage: "2학년 과학 생물 다양성 수업 계획안 써 줘", turnFacts: {} })).toBeNull();
    expect(
      await classRecordFirst({ userMessage: "지난 시간 회의 결과를 정리해서 회의록 써 줘", turnFacts: {} }, { title: "회의록" })
    ).toBeNull();
  });

  it("말에 나온 수업 중 가장 긴 이름을 고른다", () => {
    expect(courseInMessage(["과학", "2학년 과학"], "2학년 과학 다음 시간")).toBe("2학년 과학");
    expect(courseInMessage(["국어"], "지난 시간 토론")).toBe("국어");
    expect(courseInMessage(["국어", "수학"], "지난 시간 토론")).toBe("");
  });

  it("이름과 성을 뺀 이름을 지우고 같은 글은 한 번만", () => {
    expect(withoutNames("김하늘은 하늘이와 함께", ["김하늘"])).toBe("한 학생은 한 학생이와 함께");
    const lines = recordLines([
      { name: "가", values: { 수행평가: "같은 글" } },
      { name: "나", values: { 수행평가: "같은 글" } },
    ]);
    expect(lines).toEqual(["- (수행평가) 같은 글"]);
  });

  it("write_document가 가드를 거친다", async () => {
    const ctx = { userMessage: LESSON, turnFacts: {} };
    const first = await writeDocument.handler(ctx, { title: "2학년 과학 8차시 수업 계획안", content: "본문".repeat(50) });
    expect(first.error).toBe(CLASS_RECORD_FIRST);
    const second = await writeDocument.handler(ctx, { title: "2학년 과학 8차시 수업 계획안", content: "본문".repeat(50) });
    expect(second.draft?.kind).toBe("document");
  });
});
