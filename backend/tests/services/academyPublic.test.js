jest.mock("../../src/models/index.js", () => ({ Academy: {} }));
import { findPublicAcademy } from "../../src/services/academyPublic.js";

const modelReturning = (doc) => {
  const lean = jest.fn().mockResolvedValue(doc);
  return { findOne: jest.fn(() => ({ lean })) };
};

describe("findPublicAcademy (로그인 전 학원 조회)", () => {
  test("아이디와 이름만 돌려준다", async () => {
    const model = modelReturning({
      academyId: "byeolmuri",
      academyName: "별무리",
      adminId: "admin01",
      email: "a@b.co",
      tel: "010-1234-5678",
      plans: { alt: {} },
    });
    const academy = await findPublicAcademy("byeolmuri", model);
    expect(academy).toEqual({ academyId: "byeolmuri", academyName: "별무리" });
    expect(model.findOne).toHaveBeenCalledWith({ academyId: "byeolmuri" }, "academyId academyName");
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
