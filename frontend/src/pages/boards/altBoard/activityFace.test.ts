import { TAltForm } from "types/altForm";
import {
  activityFace,
  formatActivityWhen,
  formatDotDate,
  formatUpdatedDay,
  submissionProgress,
} from "./activityFace";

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
  test("앱은 제목에 맞는 아이콘과 앱 태그", () => {
    const face = activityFace(form({ kind: "app", title: "독서 기록장" }));
    expect(face.tag).toBe("앱");
    expect(face.icon).toBe("book");
  });

  test("양식은 유형 태그", () => {
    expect(activityFace(form({ title: "반복문 과제" })).tag).toBe("과제");
    expect(activityFace(form({ title: "수업 만족도 설문" })).tag).toBe("설문");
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

describe("날짜 표기", () => {
  test("YYYY.MM.DD", () => {
    expect(formatDotDate(new Date(2026, 11, 5, 0, 0))).toBe("2026.12.05");
    expect(formatDotDate(new Date(2026, 11, 5, 9, 7), true)).toBe(
      "2026.12.05 09:07"
    );
    expect(formatDotDate(new Date(2026, 11, 5), true)).toBe("2026.12.05");
    expect(formatDotDate("")).toBe("");
    expect(formatDotDate("not a date")).toBe("");
  });

  test("수정일과 마감일", () => {
    const iso = new Date(2026, 0, 2, 14, 30).toISOString();
    expect(formatUpdatedDay(iso)).toBe("수정 2026.01.02");
    expect(formatActivityWhen(form({ settings: { closeAt: iso } }))).toBe(
      "2026.01.02 14:30"
    );
    expect(formatActivityWhen(form({ isDraft: true }))).toBe("마감 없음");
  });
});
