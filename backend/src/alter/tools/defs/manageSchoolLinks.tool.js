/**
 * 학교 링크(관리자, #1159 P1): 사이드바에 보이는 학교 링크 목록을 읽고 더하고 고치고 지우고 순서를 바꾼다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 저장은 학교 관리 「링크」 탭과 같은 컨트롤러(controllers/schools.js updateLinks)를 같은 사용자로 부르고,
 * 라우트 미들웨어(isAdManager + requireSchoolManagerParam)는 hasAnySchoolManagerRole·isSchoolManager로 카드 전과 저장 전에 다시 본다.
 * 화면은 목록 전체를 한 번에 저장하므로 여기서도 지금 목록에 한 가지만 바꾼 새 목록을 저장한다.
 * pin은 지금 목록이라 카드 뒤 다른 사람이 링크를 바꿨으면 저장하지 않는다.
 */

import { saidField, sayAs, sayDone, sayJoin } from "../../core/say.js";
import { schoolTabPath } from "../lib/screenPaths.js";
import { createHash } from "crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { hasAnySchoolManagerRole, isSchoolManager } from "../../../utils/schoolManager.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";

const MAX_LINKS = 50;
const NOT_MANAGER = "학교 링크는 그 학교 관리자만 바꿀 수 있습니다.";

const input = z
  .object({
    action: z.enum(["list", "add", "update", "remove", "move"]).describe("list 보기, add 더하기, update 고치기, remove 지우기, move 순서 바꾸기"),
    link: z.string().trim().max(200).optional().describe("고치거나 지우거나 옮길 링크: 지금 이름, 주소, 또는 순서 번호"),
    title: z.string().trim().max(60).optional().describe("링크 이름(add, update)"),
    url: z.string().trim().max(500).optional().describe("링크 주소(add, update)"),
    position: z.number().int().min(1).max(MAX_LINKS).optional().describe("add·move에서 놓을 순서(1이 맨 위). 비우면 맨 끝"),
  })
  .strict();

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const pinOf = (links) => createHash("sha1").update(JSON.stringify(links)).digest("hex").slice(0, 12);
const clean = (links = []) => links.map((row) => ({ url: String(row?.url ?? ""), title: String(row?.title ?? "") }));
const lineOf = (row, index) => `${index + 1}. ${row.title} (${row.url})`;
const listText = (links) => (links.length ? `학교 링크 ${links.length}개: ${links.map(lineOf).join(" / ")}` : "학교 링크가 없습니다.");

/** 주소: 화면(utils/schoolLinks.ts linkHref, #2564)과 같이 「www.…」처럼 앞을 뺐으면 https://를 붙인다. */
const normalizeUrl = (raw) => {
  const text = String(raw || "").trim();
  if (!text) return { error: "링크 주소(url)를 넣어 다시 부르세요." };
  const full = /^https?:\/\//i.test(text) ? text : /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(text) ? `https://${text}` : "";
  if (!full) return { error: `${quoteWith(text, "은/는")} 웹 주소로 읽히지 않습니다. www.naver.com 같은 웹 주소를 물어 주세요.` };
  try {
    return { url: new URL(full).toString() };
  } catch {
    return { error: `${quoteWith(text, "은/는")} 웹 주소로 읽히지 않습니다.` };
  }
};

const ORDER_SUFFIXES = ["번째", "째", "번"];
/** 「2」「2번」「2번째」 → 2. 숫자만 있는 말이 아니면 0. */
const orderNumber = (text) => {
  let rest = String(text || "").replace(/\s+/g, "");
  const suffix = ORDER_SUFFIXES.find((word) => rest.endsWith(word));
  if (suffix) rest = rest.slice(0, -suffix.length);
  return /^\d{1,2}$/.test(rest) ? Number(rest) : 0;
};

/** 「2」·「2번」은 순서, 아니면 이름·주소로 찾는다. 같은 이름이 여럿이면 묻는다. */
const findLink = (links, said) => {
  const text = String(said || "").trim();
  if (!text) return { error: "어떤 링크인지 link에 지금 이름이나 순서 번호를 넣어 다시 부르세요." };
  const number = orderNumber(text);
  if (number) {
    return links[number - 1] ? { index: number - 1 } : { error: `${number}번째 링크가 없습니다. ${listText(links)}` };
  }
  const key = squash(text);
  const exact = links.map((row, index) => ({ row, index })).filter(({ row }) => squash(row.title) === key || squash(row.url) === key);
  const hits = exact.length ? exact : links.map((row, index) => ({ row, index })).filter(({ row }) => squash(row.title).includes(key));
  if (hits.length === 1) return { index: hits[0].index };
  if (hits.length > 1) return { error: `「${text}」에 맞는 링크가 여럿입니다: ${hits.map(({ row, index }) => lineOf(row, index)).join(" / ")}. 순서 번호로 다시 부르세요.` };
  return { error: `「${text}」 링크가 없습니다. ${listText(links)}` };
};

const loadSchool = async (ctx) => {
  if (ctx.deps?.loadSchool) return ctx.deps.loadSchool(ctx);
  const schoolId = ctx.school?._id || ctx.season?.school;
  if (!ctx.academyId || !schoolId) return null;
  const { School } = await import("../../../models/index.js");
  return School(ctx.academyId).findById(schoolId).select("schoolName links").lean();
};

/** 카드·저장·저장 뒤 확인이 같이 쓰는 판정. */
const plan = async (ctx, data) => {
  const school = await loadSchool(ctx);
  if (!school) return { error: "학교를 찾지 못했습니다. 학교를 고른 화면에서 다시 요청해 달라고 하세요." };
  if (!hasAnySchoolManagerRole(ctx.user) || !isSchoolManager(ctx.user, school._id)) return { error: NOT_MANAGER };
  const links = clean(school.links);
  const base = { school, links, pin: pinOf(links) };
  if (data.action === "list") return { ...base, same: true, summary: listText(links) };

  let next = [...links];
  let what = "";
  let did = "";
  if (data.action === "add") {
    if (!data.title) return { error: "링크 이름(title)을 넣어 다시 부르세요." };
    const url = normalizeUrl(data.url);
    if (url.error) return url;
    const same = links.findIndex((row) => row.url === url.url && squash(row.title) === squash(data.title));
    if (same >= 0) return { ...base, same: true, summary: `이미 ${same + 1}번째에 같은 링크가 있습니다. ${listText(links)}` };
    if (links.length >= MAX_LINKS) return { error: `링크는 ${MAX_LINKS}개까지입니다. 하나를 지운 뒤 더해 달라고 하세요.` };
    const at = Math.min((data.position || links.length + 1) - 1, links.length);
    next.splice(at, 0, { url: url.url, title: data.title });
    what = sayAs(`「${data.title}」(${url.url}) 링크를 ${at + 1}번째에 더합니다.`, "say.summary.linkAdd", { title: data.title, url: url.url.slice(0, 120), at: at + 1 }).text;
    did = sayDone(`「${data.title}」(${url.url}) 링크를 ${at + 1}번째에 더했습니다.`, "say.done.linkAdded", { title: data.title, url: url.url.slice(0, 120), at: at + 1 });
  } else {
    const found = findLink(links, data.link);
    if (found.error) return { error: found.error };
    const row = links[found.index];
    if (data.action === "remove") {
      next.splice(found.index, 1);
      what = sayAs(`${found.index + 1}번째 「${row.title}」(${row.url}) 링크를 지웁니다.`, "say.summary.linkRemove", { at: found.index + 1, title: row.title, url: String(row.url).slice(0, 120) }).text;
      did = sayDone(`「${row.title}」(${row.url}) 링크를 지웠습니다.`, "say.done.linkRemoved", { title: row.title, url: String(row.url).slice(0, 120) });
    } else if (data.action === "move") {
      if (!data.position) return { error: "몇 번째로 옮길지 position(1이 맨 위)을 넣어 다시 부르세요." };
      const at = Math.min(data.position, links.length) - 1;
      if (at === found.index) return { ...base, same: true, summary: `${quoteWith(row.title, "은/는")} 이미 ${at + 1}번째입니다. ${listText(links)}` };
      next.splice(found.index, 1);
      next.splice(at, 0, row);
      what = sayAs(`「${row.title}」 링크를 ${found.index + 1}번째에서 ${at + 1}번째로 옮깁니다.`, "say.summary.linkMove", { title: row.title, from: found.index + 1, at: at + 1 }).text;
      did = sayDone(`「${row.title}」 링크를 ${at + 1}번째로 옮겼습니다.`, "say.done.linkMoved", { title: row.title, at: at + 1 });
    } else {
      if (!data.title && !data.url) return { error: "무엇을 고칠지 title(새 이름)이나 url(새 주소)을 넣어 다시 부르세요." };
      const url = data.url ? normalizeUrl(data.url) : { url: row.url };
      if (url.error) return url;
      const changed = { url: url.url, title: data.title || row.title };
      if (changed.url === row.url && changed.title === row.title) return { ...base, same: true, summary: `「${row.title}」 링크는 이미 그 이름·주소입니다.` };
      next[found.index] = changed;
      what = sayAs(`${found.index + 1}번째 링크를 「${row.title}」(${row.url}) → 「${changed.title}」(${changed.url})로 고칩니다.`, "say.summary.linkEdit", { at: found.index + 1, was: row.title, wasUrl: String(row.url).slice(0, 120), title: changed.title, url: changed.url.slice(0, 120) }).text;
      did = sayDone(`${found.index + 1}번째 링크를 「${changed.title}」(${changed.url})로 고쳤습니다.`, "say.done.linkEdited", { at: found.index + 1, title: changed.title, url: changed.url.slice(0, 120) });
    }
  }
  return {
    ...base,
    next,
    did,
    title: "학교 링크 바꾸기",
    summary: what,
    card: {
      fields: [
        { label: "학교", value: String(school.schoolName || "이 학교") },
        saidField({ label: "바뀜", value: what }), // 값의 글자는 그대로이고 다른 언어 화면이 그릴 종류가 곁에 실린다
        saidField({ label: "바뀐 뒤", value: next.length ? next.map(lineOf).join("\n") : "링크 없음" }),
      ],
      note: "학교 링크는 이 학교 사람 모두의 사이드바에 보입니다. 학교 관리 > 「링크」 탭과 같은 곳에 저장합니다.",
    },
  };
};

const schoolsApi = async (ctx) => ctx.deps?.schoolControllers || (await import("../../../controllers/schools.js"));

export default defineTool({
  name: "manage_school_links", mcp: "off",
  label: "학교 링크",
  activity: "학교 링크를 준비하는 중",
  description: "사이드바 학교 링크를 보고(list) 더하고(add) 고치고(update) 지우고(remove) 순서를 바꿉니다(move). 학교 관리자만.",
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
  promptHints: ["사이드바 학교 링크: manage_school_links."],
  include: (deps = {}) => wantsBoardWork(deps, "adminSetup"),
  async verify(ctx, data, done = {}) {
    if (data.action === "list" || !done.next) return null;
    const school = await loadSchool(ctx);
    const saved = clean(school?.links);
    return JSON.stringify(saved) === JSON.stringify(done.next) ? { ok: true } : { ok: false, note: "학교 링크 목록이 요청대로 바뀌지 않았습니다." };
  },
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
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학교 링크가 바뀌었습니다. 다시 요청해 주세요.");
    const api = await schoolsApi(ctx);
    await callController(api.updateLinks, {
      user: ctx.user,
      params: { _id: String(result.school._id) },
      body: { links: result.next },
      label: "학교 링크 저장",
      forbidden: NOT_MANAGER,
    });
    return {
      summary: sayJoin([result.did, " ", listText(result.next)]),
      next: result.next,
      links: [{ kind: "page", title: "학교 관리 「링크」 탭", path: schoolTabPath(result.school, "링크") }],
      refresh: "school",
    };
  },
});
