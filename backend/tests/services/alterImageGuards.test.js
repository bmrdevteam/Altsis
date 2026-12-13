import { matchDispatchIntent, refersToPriorContent, wantsNewImage } from "../../src/alter/routing/rules/intent.js";
import useSkill, { NOT_ASKED_IMAGE } from "../../src/alter/tools/defs/useSkill.tool.js";

describe("그림 요청 판단 (2026-12-10 사용 테스트)", () => {
  test("'위 내용을 이미지로'는 규칙으로 바로 넘기지 않고 대화 기록을 보는 모델에 맡긴다", () => {
    expect(refersToPriorContent("위 내용을 이미지로 그려주세요")).toBe(true);
    expect(matchDispatchIntent("위 내용을 이미지로 그려주세요")).toBeNull();
    expect(matchDispatchIntent("교실 안전 포스터 그림 그려 줘")).toBe("generate_image");
  });

  test("사진만 올리거나 이미지를 묻는 말은 새 그림 요청이 아니다", () => {
    expect(wantsNewImage("[첨부: 1000021784.jpg]")).toBe(false);
    expect(wantsNewImage("")).toBe(false);
    expect(wantsNewImage("이 이미지 뭐야")).toBe(false);
    expect(wantsNewImage("위 내용을 이미지로 그려주세요")).toBe(true);
  });

  test("그림을 말하지 않은 턴의 이미지 생성 호출은 실행하지 않는다", async () => {
    const out = await useSkill.handler(
      { skillGate: {}, userMessage: "[첨부: 1000021784.jpg]" },
      { skillId: "generate_image", request: "첨부된 이미지의 내용을 확인하고 원하는 작업을 파악" }
    );
    expect(out.summary).toBe(NOT_ASKED_IMAGE);
    expect(out.confirmation).toBeUndefined();
  });
});
