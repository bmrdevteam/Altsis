jest.mock("../../src/models/index.js", () => ({ Academy: {} }));
import { findPublicAcademy } from "../../src/services/academyPublic.js";

const modelReturning = (doc) => {
  const lean = jest.fn().mockResolvedValue(doc);
  return { findOne: jest.fn(() => ({ lean })) };
};

describe("findPublicAcademy (로그인 전 학원 조회)", () => {
  test("아이디·이름과 화면 언어 두 칸만 돌려준다", async () => {
    const model = modelReturning({
      academyId: "byeolmuri",
      academyName: "별무리",
      adminId: "admin01",
      email: "a@b.co",
      tel: "010-1234-5678",
      plans: { alt: {} },
      i18nEnabled: true,
      defaultLocale: "en",
      aiEnabled: true,
    });
    const academy = await findPublicAcademy("byeolmuri", model);
    expect(academy).toEqual({
      academyId: "byeolmuri",
      academyName: "별무리",
      i18nEnabled: true,
      defaultLocale: "en",
    });
    expect(model.findOne).toHaveBeenCalledWith(
      { academyId: "byeolmuri" },
      "academyId academyName i18nEnabled defaultLocale"
    );
  });

  test("언어 칸이 없거나 틀린 옛 학원은 꺼짐·한국어", async () => {
    const old = await findPublicAcademy("old", modelReturning({ academyId: "old", academyName: "옛" }));
    expect(old).toEqual({ academyId: "old", academyName: "옛", i18nEnabled: false, defaultLocale: "ko" });
    const odd = await findPublicAcademy(
      "odd",
      modelReturning({ academyId: "odd", academyName: "이상", i18nEnabled: "yes", defaultLocale: "fr" })
    );
    expect(odd).toMatchObject({ i18nEnabled: false, defaultLocale: "ko" });
  });

  test.each([[{ $regex: "^a" }], [{ $ne: "x" }], [["byeolmuri"]], [""], ["a b"], [undefined]])(
    "형식이 틀린 값(%p)은 DB에 묻지 않고 null",
    async (value) => {
      const model = modelReturning({ academyId: "x", academyName: "y" });
      expect(await findPublicAcademy(value, model)).toBeNull();
      expect(model.findOne).not.toHaveBeenCalled();
    }
  );

  test("없는 학원은 null", async () => {
    expect(await findPublicAcademy("nothere", modelReturning(null))).toBeNull();
  });
});
