import { expectCardSaid } from "./helpers/cardSaid.js";
import { readFileSync } from "fs";
import { join } from "path";
import { Academy } from "../../../models/index.js";

import { canManageAiUsageLimits, normalizeAiUsageLimits } from "../../../services/aiUsageLimits.js";
import { getSetting, matchSettings } from "../lib/settingsCatalog.js";
import changeSetting from "../defs/changeSetting.tool.js";
import findSettings from "../defs/findSettings.tool.js";
import { GUIDE_DOCS } from "../../../data/guideDocs.generated.js";

const fakeAcademy = (limits) => {
  const academy = { academyId: "acad", aiUsageLimits: { ...limits }, saved: 0 };
  academy.save = async () => {
    academy.saved += 1;
    return academy;
  };
  return academy;
};

const withAcademy = async (academy, run) => {
  // 시험 환경의 Academy는 빈 객체라(models/Academy.js) 찾기만 잠시 붙인다.
  const had = Object.prototype.hasOwnProperty.call(Academy, "findOne");
  const before = Academy.findOne;
  Academy.findOne = async (q) => (q?.academyId === "acad" ? academy : null);
  try {
    return await run();
  } finally {
    if (had) Academy.findOne = before;
    else delete Academy.findOne;
  }
};

const ctxFor = (auth, academyId = "acad") => ({
  academyId: "acad",
  user: { _id: "u1", auth, academyId, schools: [{ schoolId: "s" }] },
  userMessage: "이 학교의 사용자 일일 Alt 한도를 12,000으로 변경해 줘.",
});

describe("사용자 일일 Alt 한도를 Alter가 찾고 바꾼다(#966)", () => {
  test("화면에 있는 이름과 흔한 말로 찾는다", () => {
    expect(matchSettings("이 학교의 사용자 일일 Alt 한도를 12,000으로 변경해 줘.")[0].id).toBe("academy.aiDailyUserAlts");
    expect(matchSettings("AI 사용량 한도 바꿔 줘").map((s) => s.id)).toContain("academy.aiDailyUserAlts");
  });

  test("값 말을 읽는다", () => {
    const s = getSetting("academy.aiDailyUserAlts");
    expect(s.parse("12,000").value).toEqual({ enabled: true, dailyUserAlts: 12000 });
    expect(s.parse("12000 Alt/일").value).toEqual({ enabled: true, dailyUserAlts: 12000 });
    expect(s.parse("하루").error).toBeTruthy();
    expect(s.parse("교사 100 Alt/일, 학생 30알트 / 하루").value).toEqual({ enabled: true, roles: { teacher: 100, student: 30 } });
    expect(s.parse("교사 1,200 · 학생 30/일").value).toEqual({ enabled: true, roles: { teacher: 1200, student: 30 } });
    expect(s.parse("끄기").value).toEqual({ enabled: false });
    expect(s.parse("0").error).toBeTruthy();
    expect(s.parse("많이").error).toBeTruthy();
    expect(s.show({ enabled: true, dailyUserAlts: 12000 })).toBe("12,000 Alt/일");
  });

  test("find_settings는 지금 값과 실제 화면 위치를 준다", async () => {
    const academy = fakeAcademy({ enabled: true, dailyUserAlts: 10000 });
    const out = await withAcademy(academy, () => findSettings.handler(ctxFor("manager"), { query: "사용자 일일 Alt 한도" }));
    const row = JSON.stringify(out);
    expect(row).toContain("10,000 Alt/일");
    expect(row).toContain("학교 관리 > AI 탭");
    expect(row).not.toContain("AI 사용량 관리");
  });

  test("목록에 없는 설정이면 화면 위치를 제품 안내에서 확인하라고 결과가 말한다", async () => {
    const out = await findSettings.handler({ academyId: "acad", user: { auth: "member" }, userMessage: "" }, { query: "글꼴 색깔" });
    expect(out.summary).toContain("search_product_guide로 확인한 메뉴·탭 이름만");
  });

  test("카드는 아카데미 전체에 적용된다고 말하고, 누르면 그 값으로 저장한다", async () => {
    const academy = fakeAcademy({ enabled: true, dailyUserAlts: 10000 });
    const ctx = ctxFor("manager");
    const data = { setting: "academy.aiDailyUserAlts", value: "12,000" };
    const card = await withAcademy(academy, () => changeSetting.propose(ctx, data));
    expectCardSaid(card, "change_setting");
    expect(card.error).toBeUndefined();
    expect(card.summary).toContain("10,000 Alt/일 → 12,000 Alt/일");
    expect(card.summary).toContain("모든 학교의 모든 사용자");
    expect(academy.saved).toBe(0);
    const done = await withAcademy(academy, () => changeSetting.commit(ctx, data, { pin: card.pin }));
    expect(done.summary).toContain("12,000 Alt/일");
    expect(academy.saved).toBe(1);
    expect(academy.aiUsageLimits).toMatchObject({ enabled: true, dailyUserAlts: 12000, roles: { manager: 12000, teacher: 12000, student: 12000 } });
  });

  test("꺼져 있던 한도에 숫자를 주면 한도 사용도 켠다고 카드가 말한다", async () => {
    const academy = fakeAcademy({ enabled: false, dailyUserAlts: 5 });
    const card = await withAcademy(academy, () =>
      changeSetting.propose(ctxFor("admin"), { setting: "academy.aiDailyUserAlts", value: "12000" })
    );
    expect(card.summary).toContain("꺼져 있던 사용자별 한도 사용도 켭니다");
  });

  test("끄면 숫자는 남긴다(화면과 같다)", async () => {
    const academy = fakeAcademy({ enabled: true, dailyUserAlts: 10000 });
    const ctx = ctxFor("owner", "other");
    const data = { setting: "academy.aiDailyUserAlts", value: "끄기" };
    const card = await withAcademy(academy, () => changeSetting.propose(ctx, data));
    await withAcademy(academy, () => changeSetting.commit(ctx, data, { pin: card.pin }));
    expect(academy.aiUsageLimits).toMatchObject({ enabled: false, dailyUserAlts: 10000, roles: { student: 10000 } });
  });

  test("교사나 다른 아카데미 관리자는 카드를 만들지도 저장하지도 못한다", async () => {
    const academy = fakeAcademy({ enabled: true, dailyUserAlts: 10000 });
    const data = { setting: "academy.aiDailyUserAlts", value: "12000" };
    for (const ctx of [ctxFor("member"), ctxFor("manager", "other")]) {
      const card = await withAcademy(academy, () => changeSetting.propose(ctx, data));
      expect(card.error).toBe("FORBIDDEN");
      await expect(withAcademy(academy, () => changeSetting.commit(ctx, data, {}))).rejects.toThrow(/소유자·관리자·학교 관리자/);
    }
    expect(academy.saved).toBe(0);
  });

  test("카드를 만든 뒤 값이 바뀌었으면 저장하지 않는다", async () => {
    const academy = fakeAcademy({ enabled: true, dailyUserAlts: 10000 });
    const ctx = ctxFor("manager");
    const data = { setting: "academy.aiDailyUserAlts", value: "12000" };
    const card = await withAcademy(academy, () => changeSetting.propose(ctx, data));
    academy.aiUsageLimits.dailyUserAlts = 11000;
    await expect(withAcademy(academy, () => changeSetting.commit(ctx, data, { pin: card.pin }))).rejects.toThrow(/다시 요청/);
    expect(academy.saved).toBe(0);
  });

  test("권한·값 규칙은 화면 라우트와 같은 서비스다", () => {
    expect(canManageAiUsageLimits({ auth: "owner", academyId: "x" }, "acad")).toBe(true);
    expect(canManageAiUsageLimits({ auth: "admin", academyId: "acad" }, "acad")).toBe(true);
    expect(canManageAiUsageLimits({ auth: "manager", academyId: "x" }, "acad")).toBe(false);
    expect(canManageAiUsageLimits({ auth: "member", academyId: "acad" }, "acad")).toBe(false);
    // 계정은 일반 사용자여도 학교에서 관리자로 정한 사람은 이 값이 있는 AI 탭을 연다.
    const schoolManager = { auth: "member", academyId: "acad", schools: [{ schoolId: "s", schoolAuth: "manager" }] };
    expect(canManageAiUsageLimits(schoolManager, "acad")).toBe(true);
    expect(canManageAiUsageLimits(schoolManager, "other")).toBe(false);
    expect(canManageAiUsageLimits({ auth: "manager", academyId: "acad", schools: [{ schoolId: "s", schoolAuth: "member" }] }, "acad")).toBe(false);
    expect(normalizeAiUsageLimits({ enabled: true, dailyUserAlts: 0 }).error).toBeTruthy();
    expect(normalizeAiUsageLimits({ enabled: true, monthlyUserTokens: 120000 }).value.dailyUserAlts).toBe(12);
    const controller = readFileSync(join(process.cwd(), "src/controllers/academyAiUsageLimits.js"), "utf8");
    expect(controller).toContain("normalizeAiUsageLimits(req.body, academy)");
  });
});

describe("제품 안내의 사용자 편집 팝업 탭은 앱의 탭과 같다(#966)", () => {
  test("안내 표의 탭 이름이 앱 팝업의 탭과 같고, 비밀번호 초기화 위치가 있다", () => {
    const popup = readFileSync(join(process.cwd(), "../frontend/src/pages/admin/users/popup/EditPopup/Index.tsx"), "utf8");
    // 탭 이름은 화면 문구 사전으로 옮겨졌다(#2687): 팝업은 키만 쓰고 이름은 한국어 사전 admin.json에서 찾는다.
    const words = JSON.parse(readFileSync(join(process.cwd(), "../frontend/src/i18n/locales/ko/admin.json"), "utf8"));
    const block = popup.slice(popup.indexOf("items={["), popup.indexOf("]}", popup.indexOf("items={[")));
    const appTabs = [...block.matchAll(/label: i18n\.t\("admin:([\w.]+)"\)/g)].map((m) =>
      m[1].split(".").reduce((node, part) => node?.[part], words)
    );
    expect(appTabs).toEqual(["기본 정보", "소속 학교", "로그인"]);
    const guide = GUIDE_DOCS["admin-guide/user-management.md"];
    const table = guide.slice(guide.indexOf("### 사용자 상세 조회"), guide.indexOf("### 비밀번호 초기화"));
    const guideTabs = [...table.matchAll(/^\| ([^|]+?) \|/gm)].map((m) => m[1]).filter((t) => t !== "탭" && !/^-+$/.test(t));
    expect(guideTabs).toEqual(appTabs);
    expect(guide).toMatch(/로그인\*\* 탭[\s\S]*로컬 로그인 비밀번호\*\* 옆의 \*\*초기화/);
  });
});
