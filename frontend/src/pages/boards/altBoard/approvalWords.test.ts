import i18n from "i18n";

const has = (key: string, lng: string) => i18n.exists(key, { lng, fallbackLng: [] });

describe("결재 화면 문구", () => {
  test.each(["ko", "en"])("코드가 키로 찾는 이름이 사전에 있다 (%s)", (lng) => {
    ["mine", "pending", "approved", "rejected", "mineSubmitted"].forEach((k) => expect(has(`forms:approvalView.chip.${k}`, lng)).toBe(true));
    ["mine", "pending", "approved", "rejected", "mineSubmitted", "all"].forEach((k) => expect(has(`forms:approvalView.empty.${k}`, lng)).toBe(true));
    ["submittedDesc", "waitingDesc", "stepAsc"].forEach((k) => expect(has(`forms:approvalView.sort.${k}`, lng)).toBe(true));
    ["approved", "rejected", "pending"].forEach((k) => expect(has(`forms:approvalView.status.${k}`, lng)).toBe(true));
    ["approved", "rejected"].forEach((k) => {
      expect(has(`forms:approvalView.bulkConfirm.${k}`, lng)).toBe(true);
      expect(has(`forms:approvalView.bulkDone.${k}`, lng)).toBe(true);
    });
  });

  test("한국어 문구는 전과 같은 글자", () => {
    expect(i18n.t("forms:approvalView.bulkConfirm.approved", { n: 3 })).toBe("3건을 승인할까요?");
    expect(i18n.t("forms:approvalView.bulkConfirm.rejected", { n: 3 })).toBe("3건을 반려할까요?");
    expect(i18n.t("forms:approvalView.bulkDone.approved", { n: 3 })).toBe("3건을 승인했습니다.");
    expect(i18n.t("forms:approvalView.bulkPartial", { ok: 2, fail: 1 })).toBe("2건 성공, 1건 실패");
    expect(i18n.t("forms:approvalView.chip.all", { n: 7 })).toBe("전체 7");
    expect(i18n.t("forms:approvalView.more", { shown: 20, total: 53 })).toBe("더 보기 (20 / 53)");
    expect(i18n.t("forms:approvalView.waitingStep", { step: "2차 승인" })).toBe("2차 승인 대기");
    expect(i18n.t("forms:approvalView.editor.step", { n: 2 })).toBe("2단계");
  });
});
