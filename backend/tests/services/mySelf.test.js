/** 내 정보: 소속 학교가 없는 계정에만 학원의 언어 설정을 함께 보낸다. */
import { Registration } from "../../src/models/index.js";
import { findPublicAcademy } from "../../src/services/academyPublic.js";
import { readMySelf } from "../../src/services/mySelf.js";

jest.mock("../../src/models/index.js", () => ({ Registration: jest.fn() }));
jest.mock("../../src/services/academyPublic.js", () => ({ findPublicAcademy: jest.fn() }));
jest.mock("../../src/services/schoolLogos.js", () => ({ withSchoolLogos: async (_academyId, user) => user }));

const academy = { academyId: "alpha", academyName: "학원", i18nEnabled: true, defaultLocale: "ko" };
const me = (schools) => ({ _id: "u1", academyId: "alpha", auth: "member", schools });

beforeEach(() => {
  Registration.mockReturnValue({ find: () => ({ lean: async () => [] }) });
  findPublicAcademy.mockReset().mockResolvedValue(academy);
});

test("학교가 없으면 학원의 언어 설정이 온다", async () => {
  const body = await readMySelf(me([]));
  expect(body.academy).toEqual(academy);
  expect(body.user._id).toBe("u1");
});

test("학교가 있으면 학원을 따로 읽지 않는다", async () => {
  const body = await readMySelf(me([{ school: "s1", schoolId: "s1" }]));
  expect(body.academy).toBeUndefined();
  expect(findPublicAcademy).not.toHaveBeenCalled();
});
