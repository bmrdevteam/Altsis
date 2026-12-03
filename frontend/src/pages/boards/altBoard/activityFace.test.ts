import { TAltForm } from "types/altForm";
import { activityFace, submissionProgress } from "./activityFace";

const form = (extra: Partial<TAltForm> = {}): TAltForm =>
  ({
    _id: "f1",
    title: "활동",
    settings: {},
    fields: [],
    isActive: true,
    ...extra,
  }) as TAltForm;

describe("activityFace", () => {
  test("앱은 채운 커버와 앱 태그", () => {
    const face = activityFace(form({ kind: "app", title: "독서 기록장" }));
    expect(face.saturated).toBe(true);
    expect(face.cover).toBe("#ffdc1a");
    expect(face.tag).toBe("앱");
    expect(face.icon).toBe("book");
  });

  test("양식은 밝은 커버", () => {
    const face = activityFace(form({ title: "반복문 과제" }));
    expect(face.saturated).toBe(false);
    expect(face.cover).toBe("#fafafa");
    expect(face.tag).toBe("과제");
  });
});

describe("submissionProgress", () => {
  test("제출이 없으면 막대를 숨긴다", () => {
    expect(submissionProgress(0, 24)).toBeNull();
  });

  test("분모가 있으면 비율", () => {
    const bar = submissionProgress(18, 24);
    expect(bar?.count).toBe(18);
    expect(bar?.denom).toBe(24);
    expect(bar?.ratio).toBeCloseTo(0.75);
  });

  test("분모가 없어도 제출 수는 남긴다", () => {
    const bar = submissionProgress(42, null);
    expect(bar?.count).toBe(42);
    expect(bar?.denom).toBeNull();
    expect(bar?.ratio).toBeGreaterThan(0);
  });
});
