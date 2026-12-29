/**
 * Altsis 첫 페이지와 도입에 보일 홈페이지(services/platformFront.js): 무엇을 고를 수 있고, 닫히면 어떻게 되는가.
 * 홈페이지를 여는 규칙은 자기 시험(postPublicLink.test.js)이 있으므로 흉내 낸다.
 */
let mock_front;
const mock_open = new Set();
jest.mock("../../src/models/PlatformSetting.js", () => ({
  PLATFORM_SETTING_KEY: "default",
  PlatformSetting: {
    findOne: () => ({ select: () => ({ lean: async () => (mock_front ? { front: mock_front } : null) }) }),
    updateOne: async (_, { $set = {}, $unset = {} }) => {
      mock_front = { ...mock_front };
      Object.entries($set).forEach(([key, value]) => (mock_front[key.slice("front.".length)] = value));
      Object.keys($unset).forEach((key) => delete mock_front[key.slice("front.".length)]);
    },
  },
}));
jest.mock("../../src/services/postPublicLink.js", () => ({
  resolveAddress: async (academyId, name) => (mock_open.has(`${academyId}/${name}`) ? { source: { key: `${academyId}/${name}.html` } } : { error: { status: 404 } }),
}));

import { chooseFrontSite, frontView, readSiteAddress, resolveFrontSite } from "../../src/services/platformFront.js";

beforeEach(() => {
  mock_front = undefined;
  mock_open.clear();
  ["bmr/altsis", "bmr/"].forEach((site) => mock_open.add(site));
});

test.each([
  ["https://altsis.org/sites/bmr/altsis", { academyId: "bmr", name: "altsis" }],
  ["https://altsis.org/sites/bmr/altsis/?a=1#top", { academyId: "bmr", name: "altsis" }],
  ["https://altsis.org/sites/bmr", { academyId: "bmr", name: "" }],
  [" bmr/altsis ", { academyId: "bmr", name: "altsis" }],
  ["bmr", { academyId: "bmr", name: "" }],
  ["https://altsis.org/share/bmr/altsis/x", null],
  ["$where", null],
  ["", null],
])("주소 읽기 %s", (text, site) => expect(readSiteAddress(text)).toEqual(site));

test("열리는 홈페이지만 고를 수 있고, 비우면 처음 것으로 돌아간다", async () => {
  expect(await frontView()).toEqual({ home: { address: "", open: false }, start: { address: "", open: false } });
  expect((await chooseFrontSite("home", "bmr/none")).error).toMatchObject({ status: 400, code: "FRONT_SITE_CLOSED" });
  expect((await chooseFrontSite("other", "bmr")).error.status).toBe(404);
  expect((await chooseFrontSite("home", "https://altsis.org/sites/bmr/altsis")).view.home).toEqual({ address: "bmr/altsis", open: true });
  expect(await resolveFrontSite("home")).toEqual({ key: "bmr/altsis.html" });
  expect(await resolveFrontSite("start")).toBeNull();
  expect((await chooseFrontSite("home", "")).view.home.address).toBe("");
  expect(await resolveFrontSite("home")).toBeNull();
});

test("고른 뒤에 홈페이지를 끄면 고르지 않은 것과 같고, 소유자에게 알린다", async () => {
  await chooseFrontSite("start", "bmr");
  mock_open.clear();
  expect(await resolveFrontSite("start")).toBeNull();
  expect((await frontView()).start).toEqual({ address: "bmr", open: false });
});

test("모르는 자리는 읽지 않는다", async () => {
  mock_front = { constructor: { academyId: "bmr", name: "" } };
  expect(await resolveFrontSite("constructor")).toBeNull();
});
