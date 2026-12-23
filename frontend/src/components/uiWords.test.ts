import i18n from "i18n";
import { activeStatusColumn, describeActivationResult } from "./userActivation/userActivation";
import { homeLabel, kindLabel } from "./material/materialView";
import { FORM_PERMISSION_ROLES } from "./formPermission/RoleToggles";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("공용 부품 문구 (한국어는 전과 같은 글자)", () => {
  test("계정 활성·비활성 안내", () => {
    expect(i18n.t("common:ui.active.confirmOn", { n: 3 })).toBe(
      "선택한 3명을 활성화할까요?\n활성 사용자 수(과금 기준)에 다시 포함됩니다."
    );
    expect(i18n.t("common:ui.active.confirmOff", { n: 3 })).toBe(
      "선택한 3명을 비활성화할까요?\n로그인할 수 없게 되고 활성 사용자 수(과금 기준)에서 빠집니다. 기록은 남습니다."
    );
    expect(describeActivationResult(true, 2, [])).toBe("2명을 활성화했습니다.");
    expect(describeActivationResult(false, 0, [])).toBe(
      "비활성화할 사용자가 없습니다. (이미 비활성화된 상태일 수 있습니다)"
    );
    expect(describeActivationResult(false, 1, [{ reason: "OWNER" }, { reason: "OWNER" }] as never)).toBe(
      "1명을 비활성화했습니다.\n소유자 계정 2명은 바꾸지 않았습니다."
    );
    const column = activeStatusColumn();
    expect([column.text, column.status?.active.text, column.status?.inactive.text]).toEqual(["상태", "활성", "비활성"]);
  });

  test("자료 종류·범위, 권한 역할, 표 검색 칸", () => {
    expect((["all", "response", "file", "image", "pdf", "doc", "sheet", "slide", "other"] as const).map(kindLabel)).toEqual([
      "전체", "내 응답", "파일", "이미지", "PDF", "문서", "표", "발표", "기타",
    ]);
    expect([homeLabel("board"), homeLabel("room")]).toEqual(["이 보드", "이 채팅방"]);
    expect(FORM_PERMISSION_ROLES.map((role) => i18n.t(`common:ui.role.${role}`))).toEqual(["교사", "학생", "학부모"]);
    expect(i18n.t("common:ui.table.searchOf", { name: "이름" })).toBe("이름 검색");
    expect(i18n.t("common:ui.material.goTo", { where: "과학 › 문서" })).toBe("과학 › 문서(으)로 이동");
    expect(i18n.t("common:ui.ai.remain", { n: 40 })).toBe("남은 40%");
  });

  test("표의 상태 열은 그릴 때의 화면 언어를 따른다", async () => {
    await i18n.changeLanguage("en");
    expect(activeStatusColumn().text).toBe("Status");
  });
});
