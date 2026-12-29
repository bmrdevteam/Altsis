/**
 * 목표 표시(관리자, #1159 P1): 사이드바 「목표」에 학생·교사에게 보일 섹션과 항목, 항목별 목표 숫자를 읽고 바꾼다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 항목 카탈로그와 고치는 규칙은 services/goalDisplayCatalog.js(학교 관리 「목표」 탭 GoalForm.tsx를 옮긴 것)를 쓴다.
 * 그래서 섹션을 끄면 항목마다 꺼짐을 적고, 항목을 켜면 섹션도 켜지고, 표시 순서가 맞춰지는 것이 화면에서 누른 것과 같다.
 * 저장은 같은 컨트롤러(controllers/schools.js updateGoalDisplay)를 같은 사용자로 부르고,
 * 라우트 미들웨어(isAdManager + requireSchoolManagerParam)는 hasAnySchoolManagerRole·isSchoolManager로 카드 전과 저장 전에 다시 본다.
 * pin은 지금 저장된 값이라 카드 뒤 다른 사람이 바꿨으면 저장하지 않는다.
 */

import { sayDone } from "../../core/say.js";
import { schoolTabPath } from "../lib/screenPaths.js";
import { createHash } from "crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import {
  GOAL_ROLE_LABEL,
  GOAL_ROLES,
  goalSections,
  loadGoalCatalogOptions,
  readGoalDisplay,
  readItemPref,
  setItemEnabled,
  setItemTarget,
  setSection,
} from "../../../services/goalDisplayCatalog.js";
import { quoteWith } from "../../core/particle.js";
import { hasAnySchoolManagerRole, isSchoolManager } from "../../../utils/schoolManager.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { replanCheck } from "../lib/verifySaved.js";

const NOT_MANAGER = "목표 표시는 그 학교 관리자만 바꿀 수 있습니다.";
const MAX_FIELDS = 12;

const input = z
  .object({
    action: z.enum(["list", "change"]).describe("list 지금 설정 보기, change 바꾸기"),
    audience: z.enum(["student", "teacher", "both"]).optional().describe("누구의 목표 표시: student 학생, teacher 교사, both 둘 다(기본)"),
    section: z.string().trim().max(30).optional().describe("섹션: 수강 현황, 개설 수업, 담당 수업, 기록, 보드"),
    items: z.array(z.string().trim().min(1).max(60)).max(20).optional().describe("섹션 안 항목 이름(예: 총 학점, 출결, 양식 제목). 비우면 섹션 전체"),
    show: z.boolean().optional().describe("true 보이기, false 숨기기"),
    target: z.number().int().min(0).max(1_000_000).optional().describe("항목 목표 숫자(0이면 목표 없음). 숫자 항목만"),
  })
  .strict();

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const pinOf = (value) => createHash("sha1").update(JSON.stringify(value)).digest("hex").slice(0, 12);
const shown = (on) => (on ? "보임" : "숨김");
const targetText = (value) => (value ? `목표 ${value}` : "목표 없음");

const loadSchool = async (ctx) => {
  if (ctx.deps?.loadSchool) return ctx.deps.loadSchool(ctx);
  const schoolId = ctx.school?._id || ctx.season?.school;
  if (!ctx.academyId || !schoolId) return null;
  const { School } = await import("../../../models/index.js");
  return School(ctx.academyId).findById(schoolId).select("schoolName goalDisplay formArchive").lean();
};

const catalogOptions = (ctx, school) => (ctx.deps?.loadGoalCatalog ? ctx.deps.loadGoalCatalog(school) : loadGoalCatalogOptions(ctx.academyId, school));

const findSection = (sections, said) => {
  const key = squash(said);
  return sections.find((row) => squash(row.title) === key || row.key === key) || sections.find((row) => squash(row.title).includes(key) || key.includes(squash(row.title)));
};

/** 말한 항목 이름을 섹션 안(섹션을 안 말했으면 모든 섹션) 항목으로. 없거나 여럿이면 오류. */
const findItems = (sections, saidItems) => {
  const all = sections.flatMap((section) => section.items.map((item) => ({ section, item })));
  const picked = [];
  for (const said of saidItems) {
    const key = squash(said);
    const exact = all.filter(({ item }) => squash(item.label) === key);
    const hits = exact.length ? exact : all.filter(({ item }) => squash(item.label).includes(key));
    if (hits.length === 1) {
      picked.push(hits[0]);
      continue;
    }
    if (hits.length > 1) return { error: `「${said}」 항목이 여러 섹션에 있습니다(${hits.map(({ section }) => section.title).join(", ")}). section을 넣어 다시 부르세요.` };
    return { error: `「${said}」 항목이 없습니다. 고를 수 있는 항목: ${sections.map((section) => `${section.title}(${section.items.map((item) => item.label).join(", ") || "없음"})`).join(" / ")}` };
  }
  return { picked };
};

const roleListText = (role, display, sections) => {
  const roleDisplay = display[role];
  const parts = sections.map((section) => {
    if (roleDisplay[section.key] === false) return `${section.title} 숨김`;
    const on = [];
    const off = [];
    for (const item of section.items) {
      const pref = readItemPref(roleDisplay.items?.[item.id]);
      if (pref.enabled) on.push(pref.target ? `${item.label}(목표 ${pref.target})` : item.label);
      else off.push(item.label);
    }
    return `${section.title} 보임: ${on.join(", ") || "보이는 항목 없음"}${off.length ? ` (숨긴 항목: ${off.join(", ")})` : ""}`;
  });
  // 목표 숫자를 받는 항목을 함께 적는다: 「종합의견에 5를 넣는 식」처럼 받지 않는 항목을 예로 들었다(#2655).
  const targets = sections.flatMap((section) => (roleDisplay[section.key] === false ? [] : section.items.filter((item) => item.allowTarget).map((item) => item.label)));
  return `${GOAL_ROLE_LABEL[role]} — ${parts.join(" / ")}. 목표 숫자를 받는 항목: ${targets.join(", ") || "없음"}`;
};

/** 한 역할에 바꿀 것을 적용한다. 그 역할에 없는 섹션이면 skip. */
const applyRole = (roleDisplay, sections, data) => {
  const section = data.section ? findSection(sections, data.section) : null;
  if (data.section && !section) return { skip: true };
  const scope = section ? [section] : sections;
  let next = roleDisplay;
  const lines = [];
  if (!(data.items || []).length) {
    if (!section) return { error: "어느 섹션인지(section) 또는 항목(items)을 넣어 다시 부르세요." };
    if (data.target != null) return { error: "목표 숫자는 항목(items)에만 줄 수 있습니다." };
    if (data.show == null) return { error: "보일지 숨길지(show)를 넣어 다시 부르세요." };
    if ((roleDisplay[section.key] !== false) !== data.show) lines.push(`${section.title}: ${shown(!data.show)} → ${shown(data.show)}`);
    return { next: setSection(next, sections, section.key, data.show), lines };
  }
  const found = findItems(scope, data.items);
  if (found.error) return found;
  if (data.show == null && data.target == null) return { error: "보일지 숨길지(show)나 목표 숫자(target)를 넣어 다시 부르세요." };
  for (const { section: home, item } of found.picked) {
    const before = readItemPref(next.items?.[item.id]);
    const sectionOn = next[home.key] !== false;
    if (data.show != null) {
      if ((sectionOn && before.enabled) !== data.show) lines.push(`${home.title} > ${item.label}: ${shown(sectionOn && before.enabled)} → ${shown(data.show)}`);
      next = setItemEnabled(next, sections, home.key, item.id, data.show);
    }
    if (data.target != null) {
      if (!item.allowTarget) return { error: `${quoteWith(item.label, "은/는")} 이미 제출 수/전체 수로 보이는 항목이라 목표 숫자를 받지 않습니다.` };
      const after = data.target > 0 ? data.target : null;
      if ((before.target || null) !== after) lines.push(`${home.title} > ${item.label}: ${targetText(before.target)} → ${targetText(after)}`);
      next = setItemTarget(next, item.id, data.target);
    }
  }
  return { next, lines };
};

/** 카드·저장·저장 뒤 확인이 같이 쓰는 판정. */
const plan = async (ctx, data) => {
  const school = await loadSchool(ctx);
  if (!school) return { error: "학교를 찾지 못했습니다. 학교를 고른 화면에서 다시 요청해 달라고 하세요." };
  if (!hasAnySchoolManagerRole(ctx.user) || !isSchoolManager(ctx.user, school._id)) return { error: NOT_MANAGER };
  const display = readGoalDisplay(school.goalDisplay);
  const options = await catalogOptions(ctx, school);
  const roles = !data.audience || data.audience === "both" ? GOAL_ROLES : [data.audience];
  const base = { school, display, pin: pinOf(display) };
  if (data.action === "list") {
    return { ...base, same: true, summary: `${roles.map((role) => roleListText(role, display, goalSections(role, options))).join("\n")}\n항목을 보이거나 숨기기와 목표 숫자는 이 도구 change로 확인 카드를 만들어 Alter가 저장합니다(새 항목을 만드는 기능은 없음).` }; // 「Alter에서 대신 저장하지 않는다」(#2655)
  }
  const next = { ...display };
  const lines = [];
  for (const role of roles) {
    const result = applyRole(display[role], goalSections(role, options), data);
    if (result.error) return { error: result.error };
    if (result.skip) continue;
    next[role] = result.next;
    lines.push(...result.lines.map((line) => `${GOAL_ROLE_LABEL[role]} · ${line}`));
  }
  if (roles.every((role) => next[role] === display[role])) {
    return { error: `「${data.section}」 섹션이 ${roles.map((role) => GOAL_ROLE_LABEL[role]).join("·")} 목표에 없습니다. 섹션: 수강 현황, 기록, 보드(교사는 개설 수업, 담당 수업도).` };
  }
  if (!lines.length) return { ...base, same: true, summary: "이미 그렇게 설정돼 있습니다. 바꿀 것이 없어 카드를 만들지 않았습니다." };
  const shownLines = lines.slice(0, MAX_FIELDS);
  return {
    ...base,
    next,
    title: "목표 표시 바꾸기",
    summary: `목표 표시: ${lines.join(", ")}.`,
    card: {
      fields: [
        { label: "학교", value: String(school.schoolName || "이 학교") },
        { label: "바뀜", value: `${shownLines.join("\n")}${lines.length > shownLines.length ? `\n외 ${lines.length - shownLines.length}개` : ""}` },
      ],
      note: "목표 표시는 이 학교 학생·교사의 사이드바 「목표」에 보이는 것입니다. 학교 관리 > 「목표」 탭과 같은 곳에 저장합니다.",
    },
  };
};

const schoolsApi = async (ctx) => ctx.deps?.schoolControllers || (await import("../../../controllers/schools.js"));

export default defineTool({
  name: "manage_goal_display", mcp: "off",
  label: "목표 표시",
  activity: "목표 표시를 준비하는 중",
  description:
    "사이드바 「목표」에 학생·교사에게 보일 섹션(수강 현황·개설 수업·담당 수업·기록·보드)과 항목, 항목 목표 숫자를 보고(list) 바꿉니다(change). 학교 관리자만.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "school",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: ["사이드바 「목표」 표시 설정: manage_goal_display."],
  include: (deps = {}) => wantsBoardWork(deps, "adminSetup"),
  verify: replanCheck(plan, "목표 표시가 요청대로 바뀌지 않았습니다.", (data) => data.action === "list"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    if (result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, title: result.title, input: data, pin: result.pin, card: result.card };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError("INVALID_INPUT", 400, result.error);
    if (result.same) return { summary: result.summary };
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 목표 표시가 바뀌었습니다. 다시 요청해 주세요.");
    const api = await schoolsApi(ctx);
    await callController(api.updateGoalDisplay, {
      user: ctx.user,
      params: { _id: String(result.school._id) },
      body: { goalDisplay: result.next },
      label: "목표 표시 저장",
      forbidden: NOT_MANAGER,
    });
    return {
      summary: sayDone(`목표 표시를 바꿨습니다: ${result.summary.replace("목표 표시: ", "")}`, "say.done.goalDisplayChanged", {}, true),
      links: [{ kind: "page", title: "학교 관리 「목표」 탭", path: schoolTabPath(result.school, "목표") }],
      refresh: "school",
    };
  },
});
