import { pendingClaimNote, pendingDoneClaims } from "../pendingClaims.js";

describe("카드 누르기 전 '했습니다' 문장(core/pendingClaims)", () => {
  test("저장·게시를 마친 것처럼 말한 문장만 고른다", () => {
    const answer =
      "지난 시간의 관찰을 이어 지도안을 작성했습니다. 「2학년 과학」 보드에 비공개 초안으로 올렸습니다.\n공개하려면 확인 카드를 눌러 저장해 주세요.";
    expect(pendingDoneClaims(answer)).toEqual(["「2학년 과학」 보드에 비공개 초안으로 올렸습니다."]);
  });

  test("카드를 누른 뒤의 일, 초안 작성, 조회는 고르지 않는다", () => {
    expect(pendingDoneClaims("카드를 누르면 일정에 추가됩니다. 누르시면 저장했던 값이 바뀝니다.")).toEqual([]);
    expect(pendingDoneClaims("세특 13명 초안을 작성했어요. 응답 0개를 찾았습니다.")).toEqual([]);
    expect(pendingDoneClaims("```\n저장했습니다\n```")).toEqual([]);
  });

  test("되돌림 말에 카드 내용과 고칠 문장을 담는다", () => {
    const note = pendingClaimNote(["보드에 올렸습니다."], "보드에 비공개 초안으로 올립니다.");
    expect(note).toContain("카드 내용: 보드에 비공개 초안으로 올립니다.");
    expect(note).toContain('"보드에 올렸습니다."');
  });
});
