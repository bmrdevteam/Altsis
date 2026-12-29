/**
 * 템플릿의 특징(#2813): 본문에서 계산한다. 켜진 것만 나오고, 카드의 표시와 설정 요약의 글이 맞는지 본다.
 */
import i18n from "i18n";
import {
  templateTraits,
  traitChipLabel,
  traitSettingName,
} from "./templateTraits";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

/** 지어낸 본문: 강의실 신청 */
const reservation = {
  fields: [
    {
      label: "날짜",
      type: "multiDate",
      validation: { allowedDays: [5, 1, 2, 3, 4] },
      duplicateCheck: { enabled: true, mode: "free", allowedCount: 1 },
    },
    { label: "교시", type: "multiSelect", duplicateCheck: { enabled: true } },
    {
      label: "사용 목적",
      type: "textarea",
      duplicateCheck: { enabled: false },
    },
    {
      label: "결재",
      type: "approval",
      approvalLine: {
        steps: [
          { order: 1, label: "교감" },
          { order: 0, label: "부장" },
        ],
      },
    },
    {
      label: "담당 확인",
      type: "approval",
      approvalLine: { steps: [{ order: 0, label: "담당 교사" }] },
    },
  ],
  rubrics: [],
  settings: { allowResubmit: true, shareResponses: true },
};

const chips = (payload: unknown) =>
  templateTraits("boardActivity", payload)
    .filter((trait) => trait.chip)
    .map(traitChipLabel);
const settings = (payload: unknown) =>
  templateTraits("boardActivity", payload).map((trait) =>
    [traitSettingName(trait), trait.detail].filter(Boolean).join(": "),
  );

describe("특징 계산", () => {
  it("결재 단계(가장 긴 결재선), 겹침 방지, 받는 요일, 다시 제출, 응답 공개", () => {
    expect(chips(reservation)).toEqual(["결재 2단계", "겹침 방지"]);
    expect(settings(reservation)).toEqual([
      "결재 단계: 부장 · 교감",
      "겹침 방지: 날짜 · 교시",
      "받는 요일: 월 · 화 · 수 · 목 · 금",
      "다시 제출",
      "응답 공개",
    ]);
  });

  it("채점 기준표 수, AI 대화, 문서 작성, 매주 반복", () => {
    const payload = {
      fields: [
        { label: "질문하기", type: "aiChat" },
        { label: "보고서", type: "docResponse" },
      ],
      rubrics: [
        { id: "r1", title: "근거의 타당성" },
        { id: "r2", title: "경청" },
      ],
      settings: {
        weekdaySchedule: { enabled: true, daysOfWeek: [5, 1] },
      },
    };
    expect(chips(payload)).toEqual([
      "채점 기준표 2개",
      "AI 대화",
      "문서 작성",
      "매주 반복",
    ]);
    expect(settings(payload)).toContain("매주 반복: 월 · 금");
    expect(settings(payload)).toContain("채점 기준표: 근거의 타당성 · 경청");
  });

  it("켜지지 않은 것은 나오지 않는다. 본문이 비었거나 모양이 틀려도 던지지 않는다", () => {
    expect(
      templateTraits("boardActivity", {
        fields: [{ label: "이름", type: "text" }],
        rubrics: [],
        settings: {
          allowResubmit: false,
          weekdaySchedule: { enabled: false, daysOfWeek: [1] },
        },
      }),
    ).toEqual([]);
    for (const payload of [undefined, null, {}, { fields: "x", settings: 3 }])
      expect(templateTraits("boardActivity", payload)).toEqual([]);
  });

  it("관리자 양식과 꾸러미에는 특징이 없다", () => {
    expect(templateTraits("print", reservation)).toEqual([]);
    expect(templateTraits("pack", reservation)).toEqual([]);
  });

  it("목록에 함께 온 본문 조각으로 계산해도 본문 전체로 계산한 것과 같다", () => {
    // 서버가 조각에 싣는 칸(services/templates.js의 PEEK_PATHS)만 남긴 모양
    const peek = {
      fields: reservation.fields.map((field: any) => ({
        label: field.label,
        type: field.type,
        ...(field.duplicateCheck
          ? { duplicateCheck: field.duplicateCheck }
          : {}),
        ...(field.validation
          ? { validation: { allowedDays: field.validation.allowedDays } }
          : {}),
        ...(field.approvalLine ? { approvalLine: field.approvalLine } : {}),
      })),
      settings: reservation.settings,
    };
    expect(templateTraits("boardActivity", peek)).toEqual(
      templateTraits("boardActivity", reservation),
    );
  });

  it("영어 화면: 표시와 설정 이름에 한국어가 섞이지 않는다", async () => {
    await i18n.changeLanguage("en");
    const texts = [...chips(reservation), ...settings(reservation)];
    expect(texts).toContain("2-step approval");
    expect(texts).toContain("Days accepted: Mon · Tue · Wed · Thu · Fri");
    // 결재 단계의 이름과 칸 이름은 템플릿에 적힌 글(자료)이다
    const own = /부장|교감|날짜|교시/g;
    expect(texts.join(" ").replace(own, "")).not.toMatch(/[가-힣]/);
  });
});
