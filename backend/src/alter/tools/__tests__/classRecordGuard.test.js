import { CLASS_RECORD_FIRST, classRecordFirst } from "../lib/classRecordGuard.js";
import writeDocument from "../defs/writeDocument.tool.js";

const LESSON =
  "2학년 과학 다음 시간(8차시)은 '생물 다양성 보전 방안 토의'([9과05-04])이야. 지난 시간엔 학교 주변 생태계 관찰 결과를 나눴어. 수업 계획안 써 줘";

describe("지난 수업 기록 먼저 읽기", () => {
  it("지난 수업 활동을 바탕으로 한 수업 계획안은 한 번 돌려보낸다", () => {
    const ctx = { userMessage: LESSON, turnFacts: {} };
    expect(classRecordFirst(ctx, { title: "수업 계획안" })?.error).toBe(CLASS_RECORD_FIRST);
    // 같은 턴 두 번째는 막지 않는다(기록이 없어도 쓸 수 있게)
    expect(classRecordFirst(ctx, { title: "수업 계획안" })).toBeNull();
  });

  it("평가 글을 이미 읽었으면 돌려보내지 않는다", () => {
    expect(classRecordFirst({ userMessage: LESSON, turnFacts: { courseTextRead: true } })).toBeNull();
  });

  it("지난 수업 말이 없거나 교과 내용 문서가 아니면 그대로 쓴다", () => {
    expect(classRecordFirst({ userMessage: "2학년 과학 생물 다양성 수업 계획안 써 줘", turnFacts: {} })).toBeNull();
    expect(
      classRecordFirst({ userMessage: "지난 시간 회의 결과를 정리해서 회의록 써 줘", turnFacts: {} }, { title: "회의록" })
    ).toBeNull();
  });

  it("write_document가 가드를 거친다", async () => {
    const ctx = { userMessage: LESSON, turnFacts: {} };
    const first = await writeDocument.handler(ctx, { title: "2학년 과학 8차시 수업 계획안", content: "본문".repeat(50) });
    expect(first.error).toBe(CLASS_RECORD_FIRST);
    const second = await writeDocument.handler(ctx, { title: "2학년 과학 8차시 수업 계획안", content: "본문".repeat(50) });
    expect(second.draft?.kind).toBe("document");
  });
});
