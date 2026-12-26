/** 역할별 하루 Alt: 저장 규칙, 누구에게 어느 값을 쓰는지, 인원 세기, Alter의 값 말. */
import { altRateOf, altTokensOf, loggedAltTokens } from "../../src/constants/aiAltRates.js";
import { altLimitRoleOf, dailyAltsFor, normalizeAiUsageLimits } from "../../src/services/aiUsageLimits.js";
import { countAltRoles } from "../../src/services/aiUsageLimitSummary.js";
import { applyAltLimit, parseAltLimit, sameAltLimit, showAltLimit } from "../../src/alter/tools/lib/altLimitValue.js";

const mockExists = jest.fn();
jest.mock("../../src/models/index.js", () => ({ Registration: () => ({ exists: (query) => mockExists(query) }) }));

const id = (n) => String(n).padStart(24, "0");
const roles = { manager: 200, teacher: 100, student: 30 };
const person = { user: id(7), userId: "t7", userName: "교사7", dailyAlts: 300 };

beforeEach(() => mockExists.mockReset());

test("배수: 정한 모델만 곱하고, 배수를 두기 전 기록은 토큰 수 그대로 읽는다", () => {
  expect(altTokensOf("gpt-6-luna", 10000)).toBe(13000);
  expect(altTokensOf("gemini-3.5-flash-lite", 10000)).toBe(40000);
  expect(altRateOf("toString")).toBe(1);
  expect(altRateOf(undefined)).toBe(1);
  expect(loggedAltTokens({ totalTokens: 500 })).toBe(500);
  expect(loggedAltTokens({ totalTokens: 500, altTokens: 2000 })).toBe(2000);
});

test("저장: 역할별 값과 가장 큰 값을 함께 두고, 보내지 않은 사람별 값은 지우지 않는다", () => {
  const { value } = normalizeAiUsageLimits({ enabled: true, roles, users: [person] });
  expect(value).toEqual({ enabled: true, dailyUserAlts: 200, monthlyUserTokens: 0, roles, users: [person] });
  const academy = { aiUsageLimits: value };
  const single = normalizeAiUsageLimits({ enabled: true, dailyUserAlts: 50 }, academy).value;
  expect(single.roles).toEqual({ manager: 50, teacher: 50, student: 50 });
  expect(single.users).toEqual([person]);
  expect(normalizeAiUsageLimits({ enabled: true, roles, users: [] }, academy).value.users).toEqual([]);
});

test("저장: 0인 역할이나 틀린 사람 값은 거절한다(0은 한도 없음이 되어 버린다)", () => {
  expect(normalizeAiUsageLimits({ enabled: true, roles: { ...roles, student: 0 } }).error).toBe("roles");
  expect(normalizeAiUsageLimits({ enabled: true, roles, users: [{ ...person, dailyAlts: 0 }] }).error).toBe("users");
  expect(normalizeAiUsageLimits({ enabled: true, roles, users: [{ ...person, user: "x" }] }).error).toBe("users");
});

test("사람별 값이 먼저, 그다음 관리자, 교사 등록, 나머지는 학생이다", async () => {
  const academy = { aiUsageLimits: { enabled: true, dailyUserAlts: 200, roles, users: [person] } };
  mockExists.mockImplementation(async ({ user }) => (user === id(2) ? { _id: 1 } : null));
  expect(await dailyAltsFor("a", { _id: id(7), auth: "member" }, academy)).toBe(300);
  expect(await dailyAltsFor("a", { _id: id(1), auth: "admin" }, academy)).toBe(200);
  expect(await dailyAltsFor("a", { _id: id(2), auth: "member" }, academy)).toBe(100);
  expect(await dailyAltsFor("a", { _id: id(3), auth: "member" }, academy)).toBe(30);
  expect(await altLimitRoleOf("a", { _id: id(4), auth: "member", schools: [{ school: id(9), schoolAuth: "manager" }] })).toBe("manager");
});

test("한도를 껐으면 null이고, 역할별 값이 같으면 등록을 읽지 않는다", async () => {
  const user = { _id: id(3), auth: "member" };
  expect(await dailyAltsFor("a", user, { aiUsageLimits: { enabled: false, roles } })).toBeNull();
  expect(await dailyAltsFor("a", user, { aiUsageLimits: { enabled: true, dailyUserAlts: 12 } })).toBe(12);
  expect(mockExists).not.toHaveBeenCalled();
});

test("인원: 관리자가 먼저, 교사와 학생을 겹쳐 세지 않고 비활성 계정은 뺀다", () => {
  const users = [{ _id: 1, auth: "admin" }, { _id: 2, auth: "member" }, { _id: 3, auth: "member" }];
  const rows = [[1, "teacher"], [2, "teacher"], [2, "teacher"], [2, "student"], [3, "student"], [4, "student"], [3, "parent"]];
  expect(countAltRoles(users, rows.map(([user, role]) => ({ user, role })))).toEqual({ manager: 1, teacher: 1, student: 1 });
});

test("Alter: 역할을 적으면 그 역할만 바꾸고 나머지와 사람별 값은 둔다", async () => {
  expect(parseAltLimit("교사 1,200, 학생 30").value).toEqual({ enabled: true, roles: { teacher: 1200, student: 30 } });
  expect(parseAltLimit("교사 100,학생 30").value.roles).toEqual({ teacher: 100, student: 30 });
  expect(parseAltLimit("교사 0").error).toBeTruthy();
  expect(parseAltLimit("교장 10").error).toBeTruthy();
  const academy = { aiUsageLimits: { enabled: true, dailyUserAlts: 200, roles, users: [person] }, save: jest.fn() };
  await applyAltLimit(academy, { enabled: true, roles: { student: 40 } });
  expect(academy.aiUsageLimits).toMatchObject({ roles: { ...roles, student: 40 }, users: [person] });
  expect(showAltLimit({ enabled: true, roles })).toBe("관리자 200 · 교사 100 · 학생 30 Alt/일");
  expect(sameAltLimit({ enabled: true, roles }, { enabled: true, roles: { student: 30 } })).toBe(true);
  expect(sameAltLimit({ enabled: true, roles }, { enabled: true, dailyUserAlts: 30 })).toBe(false);
});
