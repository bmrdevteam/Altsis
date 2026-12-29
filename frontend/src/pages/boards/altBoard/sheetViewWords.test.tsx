import { render } from "@testing-library/react";
import { Trans } from "react-i18next";
import i18n from "i18n";
import { weekdayLabel } from "i18n/format";
import { NAME_FIELD_LABEL, ROOM_FIELD_LABEL } from "./timetableFieldHints";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("기록의 시간표·요약·채점 문구", () => {
  test("한국어 문구는 전과 같은 글자", () => {
    expect(i18n.t("forms:summary.showN", { n: 5 })).toBe("응답 5개 보기");
    expect(i18n.t("forms:summary.moreN", { n: 3 })).toBe("외 3개…");
    expect(i18n.t("forms:summary.total", { n: 20 })).toBe("전체 응답 20개");
    expect(i18n.t("forms:summary.avgOf", { max: 10 })).toBe("/ 10점 평균");
    expect(i18n.t("forms:summary.avgOfFinal", { max: "10" })).toBe("/ 10점 평균 (확정)");
    expect(i18n.t("forms:summary.finalized", { n: 2 })).toBe("확정 2");
    expect(i18n.t("forms:summary.points", { n: 4 })).toBe("4점");
    expect(i18n.t("forms:grade.scoreOf", { score: 3, max: 5 })).toBe("3 / 5점");
    expect(i18n.t("forms:grade.scoreCompact", { score: 3, max: 5 })).toBe("3/5점");
    expect(i18n.t("forms:grade.levelPoints", { label: "우수", points: 3 })).toBe("우수 (3점)");
    expect(i18n.t("forms:grade.method.rubrics", { n: 2 })).toBe("루브릭 2개");
    expect(i18n.t("forms:timetable.error", { error: "x" })).toBe("시간표: x");
  });

  test("채점 안내는 굵은 글씨와 줄 바꿈이 그대로다", () => {
    const { container } = render(
      <Trans i18n={i18n} ns="forms" i18nKey="grade.hint" components={{ b: <strong />, br: <br /> }} />
    );
    expect(container.innerHTML).toBe(
      "<strong>채점 저장</strong>: 초안으로만 저장합니다. 학생에게는 결과가 보이지 않습니다.<br><strong>평가 확정</strong>: 학생에게 평가 결과를 공개합니다."
    );
  });

  test("시간표의 요일 칸은 월요일부터, 항목 이름 맞추기는 화면 언어와 상관없이 같다", async () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((index) => weekdayLabel((index + 1) % 7));
    expect(days.join("")).toBe("월화수목금토일");
    await i18n.changeLanguage("en");
    expect([NAME_FIELD_LABEL, ROOM_FIELD_LABEL]).toEqual(["이름", "강의실"]);
  });
});
