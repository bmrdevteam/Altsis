import { readFileSync } from "fs";
import { join } from "path";
import { pageNamed } from "../../src/services/alterAnswerPage.js";
import {
  buildAlterGuideLinks,
  canSeePage,
  carryAsk,
  guideDocPath,
  isSafeAppPath,
  normalizeAlterGuideLinks,
} from "../../src/services/alterGuideLinks.js";

describe("guideDocPath", () => {
  test("INDEX는 /guide, 문서는 doc 쿼리", () => {
    expect(guideDocPath("INDEX.md")).toBe("/guide?doc=");
    expect(guideDocPath("user-guide/docs.md")).toBe(
      "/guide?doc=user-guide%2Fdocs"
    );
    expect(guideDocPath("user-guide/README.md")).toBe("/guide?doc=user-guide");
  });
});

describe("isSafeAppPath", () => {
  test("앱 상대 경로만 허용", () => {
    expect(isSafeAppPath("/docs")).toBe(true);
    expect(isSafeAppPath("/guide?doc=user-guide%2Fdocs")).toBe(true);
    expect(isSafeAppPath("//evil.example")).toBe(false);
    expect(isSafeAppPath("https://example.com")).toBe(false);
  });
});

describe("buildAlterGuideLinks", () => {
  const teacher = {
    user: { auth: "member" },
    school: { boardEnabled: true, goalsEnabled: true },
    registration: { role: "teacher", permissionSyllabusV2: true },
  };

  test("문서 안내에 화면과 가이드 링크를 붙인다", () => {
    const links = buildAlterGuideLinks(
      [{ key: "user-guide/docs.md" }],
      teacher
    );
    expect(links).toEqual(
      expect.arrayContaining([
        { kind: "page", title: "문서", path: "/docs" },
        {
          kind: "guide",
          title: "안내: 문서",
          path: "/guide?doc=user-guide%2Fdocs",
        },
      ])
    );
  });

  test("학생에게 /forms 와 수업 개설을 주지 않는다", () => {
    const links = buildAlterGuideLinks(
      [
        { key: "admin-guide/form-management.md" },
        { key: "user-guide/courses.md" },
      ],
      {
        user: { auth: "member" },
        school: {},
        registration: { role: "student" },
        message: "수업 개설은 어떻게 하나요",
      }
    );
    expect(links.some((l) => l.path === "/forms")).toBe(false);
    expect(links.some((l) => l.path === "/courses/design")).toBe(false);
    expect(links.some((l) => l.path === "/guide?doc=user-guide%2Fcourses")).toBe(
      true
    );
  });

  test("학기 등록이 없으면 /docs 화면 링크를 빼다", () => {
    const links = buildAlterGuideLinks([{ key: "user-guide/docs.md" }], {
      user: { auth: "member" },
      school: {},
      registration: null,
    });
    expect(links.some((l) => l.kind === "page" && l.path === "/docs")).toBe(
      false
    );
    expect(links.some((l) => l.kind === "guide")).toBe(true);
  });

  test("학생 기록 화면은 /myArchive", () => {
    const links = buildAlterGuideLinks([{ key: "user-guide/archive.md" }], {
      user: { auth: "member" },
      school: {},
      registration: { role: "student" },
    });
    expect(links.some((l) => l.path === "/myArchive")).toBe(true);
    expect(links.some((l) => l.path === "/archive")).toBe(false);
  });
});

describe("관리 화면 바로가기는 화면 길과 같은 사람에게만", () => {
  const school = { _id: "s1" };
  const admin = { user: { auth: "admin" }, school };
  const manager = { user: { auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] }, school };
  const member = { user: { auth: "member", schools: [{ school: "s1", schoolAuth: "member" }] }, school };

  /** 학교 주소 아래 관리 화면의 길과 RequireAuth의 등급(frontend/src/routes/RouterPage.tsx) */
  const adminRoutes = () => {
    const source = readFileSync(join(process.cwd(), "../frontend/src/routes/RouterPage.tsx"), "utf8");
    const block = source.slice(source.indexOf('<Route path="admin">'), source.indexOf('<Route path="dev">'));
    return [...block.matchAll(/path="([^"]+)"\s*element=\{\s*<RequireAuth auth=\{\[([^\]]*)\]\}/g)].map(([, path, grades]) => ({
      path: `/admin/${path.replace(":pid", "s1")}`,
      manager: grades.includes('"manager"'),
    }));
  };

  test("학교 관리자에게 여는 길이 라우터와 같다", () => {
    const routes = adminRoutes();
    expect(routes.length).toBeGreaterThanOrEqual(9);
    expect(routes.filter((route) => canSeePage(route.path, manager) !== route.manager)).toEqual([]);
    expect(routes.filter((route) => !canSeePage(route.path, admin) || canSeePage(route.path, member))).toEqual([]);
  });

  test("「사용자」는 아카데미 관리자에게 사용자 화면, 학교 관리자에게 학교 관리의 탭", () => {
    const pathOf = (who) => buildAlterGuideLinks([{ key: "admin-guide/user-management.md" }], who).find((link) => link.kind === "page")?.path;
    expect([pathOf(admin), pathOf(manager), pathOf(member)]).toEqual(["/admin/users", "/admin/schools/s1#사용자", undefined]);
    expect([admin, manager, member].map((who) => pageNamed("사용자", who)?.path)).toEqual(["/admin/users", "/admin/schools/s1#사용자", undefined]);
  });
});

describe("normalizeAlterGuideLinks", () => {
  test("외부 URL과 중복을 제거한다", () => {
    const out = normalizeAlterGuideLinks([
      { kind: "page", title: "문서", path: "/docs" },
      { kind: "page", title: "문서", path: "/docs" },
      { kind: "guide", title: "악성", path: "https://evil.example" },
    ]);
    expect(out).toEqual([{ kind: "page", title: "문서", path: "/docs" }]);
  });

  test("https 출처만 웹 링크로 남긴다", () => {
    const out = normalizeAlterGuideLinks([
      { kind: "page", title: "문서", path: "/docs" },
      { kind: "web", title: "공공 날씨 안내", path: "https://example.com/weather" },
      { kind: "web", title: "공공 날씨 안내", path: "https://example.com/weather" },
      { kind: "web", title: "평문", path: "http://example.com/weather" },
      { kind: "guide", title: "악성", path: "https://evil.example" },
    ]);
    expect(out).toEqual([
      { kind: "page", title: "문서", path: "/docs" },
      { kind: "web", title: "공공 날씨 안내", path: "https://example.com/weather" },
    ]);
  });

  test("빈 제목, 공백이 섞인 주소, 너무 긴 주소는 빠진다", () => {
    const out = normalizeAlterGuideLinks([
      { kind: "web", title: "   ", path: "https://example.com/blank" },
      { kind: "web", title: "안내", path: "https://example.com/a b" },
      { kind: "web", title: "길다", path: `https://example.com/${"a".repeat(500)}` },
      { kind: "web", title: "남음", path: "https://example.com/keep" },
    ]);
    expect(out).toEqual([{ kind: "web", title: "남음", path: "https://example.com/keep" }]);
  });
});

describe("carryAsk (#808)", () => {
  test("그 화면에서 이어 하는 바로가기에만 원래 요청을 싣고, continues 표시는 지운다", () => {
    const msg = "Muse 시험 신청 양식에 연락처 칸을 추가해줘";
    expect(carryAsk({ kind: "page", title: "양식", path: "/admin/forms/a", continues: true }, msg)).toEqual({
      kind: "page",
      title: "양식",
      path: "/admin/forms/a",
      ask: msg,
    });
    expect(carryAsk({ kind: "page", title: "글", path: "/boards/a" }, msg)).toEqual({
      kind: "page",
      title: "글",
      path: "/boards/a",
    });
  });

  test("정규화는 화면 바로가기의 요청만 남기고 길이를 자른다", () => {
    const out = normalizeAlterGuideLinks([
      { kind: "page", title: "양식", path: "/admin/forms/a", ask: `  ${"가".repeat(600)}  ` },
      { kind: "guide", title: "안내", path: "/guide", ask: "버림" },
    ]);
    expect(out[0].ask).toHaveLength(500);
    expect(out[1]).toEqual({ kind: "guide", title: "안내", path: "/guide" });
  });
});
