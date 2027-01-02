/**
 * 카탈로그의 설정 하나를 바꾼다. 바뀌기 전후를 적은 확인 카드를 만들고, 누른 뒤에만 저장한다.
 * 권한은 설정 화면과 같다(본인·활동 작성자/관리자·학교 관리자). 대상이 여럿이면 고르게 한다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { boardScoped, boardTwinLine, boardTwinOf, resolveTarget, sameValue } from "../lib/settingsCatalog.js";
import { settingFromArg } from "../lib/settingsCandidates.js";
import { settingJudgeFacts } from "../lib/settingJudgeFacts.js";
import { swappedPeriod } from "../lib/reversedPeriod.js";
import { aiFeatureLine, wrongWholeAi } from "../lib/aiFeatureScope.js";
import { sayJoin } from "../../core/say.js";
import { settingChangeSaid, settingResultSaid } from "../lib/settingSay.js";

const CHANGED = "카드를 만든 뒤 설정이 바뀌었습니다. 다시 요청해 주세요.";

const pinOf = (setting, target, current) => `${setting.id}|${target.id}|${JSON.stringify(current ?? null)}`;

const plan = async (ctx, data) => {
  const setting = settingFromArg(data.setting);
  if (!setting) return { error: "NOT_FOUND", summary: "없는 설정입니다. find_settings로 설정 id를 찾으세요." };
  const parsed = setting.parse(data.value, ctx);
  if (parsed.error) return { error: "INVALID_INPUT", summary: parsed.error };
  const resolved = await resolveTarget(setting, ctx, data.target);
  if (resolved.candidates) {
    return {
      error: "INVALID_INPUT",
      summary: `같은 이름의 활동이 여럿입니다: ${resolved.candidates
        .map((c) => `${c.label} id ${c.id}`)
        .join(", ")}. ask_user 선택지로 이 후보(보드 이름 포함)를 보여 주고 고르게 한 뒤 target에 id를 넣어 다시 요청하세요.`,
    };
  }
  // 못 찾은 것을 FORBIDDEN으로 돌려주면 모델이 「권한이 없다」고 답했다(#1447). 권한 때문일 때만 FORBIDDEN.
  if (!resolved.target) return { error: resolved.forbidden ? "FORBIDDEN" : "INVALID_INPUT", summary: resolved.error || "바꿀 수 없습니다." };
  const target = resolved.target;
  // 그 대상에서 뜻이 없는 설정(퀴즈가 아닌 활동의 정답 공개 등)은 카드를 만들지 않는다.
  const blocked = typeof setting.check === "function" ? setting.check(ctx, target) : "";
  if (blocked) return { error: "INVALID_INPUT", summary: blocked };
  const misfit = typeof setting.fits === "function" ? setting.fits(ctx, target, parsed.value) : "";
  if (misfit) return { error: "INVALID_INPUT", summary: misfit };
  const current = await setting.read(ctx, target);
  return { setting, target, current, next: parsed.value };
};

export default defineTool({
  name: "change_setting", mcp: "off",
  label: "설정 바꾸기",
  description:
    "find_settings로 찾은 설정 하나를 바꿉니다. setting에 설정 id, value에 새 값(말 그대로), 활동 설정은 target에 활동 이름이나 id.",
  input: z
    .object({
      setting: z.string().trim().min(1).max(60),
      value: z.string().trim().min(1).max(60),
      target: z.string().trim().max(120).optional(),
    })
    .strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    // 학생은 본인 설정만 바꾼다(활동·학기 설정은 권한 검사에서 막힌다).
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: [
    "change_setting의 value는 사람 말 그대로(월~금, 비공개, 2026-12-20 18:00, 열기). 누구 권한인지·어느 활동인지 모르면 ask_user로 묻습니다.",
  ],
  include: () => true,
  judgeFacts: settingJudgeFacts,
  async propose(ctx, data) {
    // "이 보드 채팅 꺼 줘"로 학교 전체 설정 카드를 만들지 않는다(누를 때가 아니라 카드를 만들 때 본다).
    const asked = settingFromArg(data.setting);
    if (asked && boardTwinOf(asked.id) && boardScoped(ctx)) return { error: "INVALID_INPUT", summary: boardTwinLine(asked), redo: true, redoWith: "manage_board" };
    // "이미지 생성만 꺼 줘"로 학교 AI 전체를 끄는 카드를 만들지 않는다(#1027).
    if (wrongWholeAi(asked, ctx)) return { error: "INVALID_INPUT", summary: aiFeatureLine(ctx) };
    const p = await plan(ctx, data);
    if (p.error) return p;
    const { setting, target, current, next } = p;
    const swapped = swappedPeriod(setting, next, ctx);
    if (swapped) return { error: "INVALID_INPUT", summary: swapped };
    if (sameValue(setting, current, next)) {
      return { error: "INVALID_INPUT", summary: `${target.label} ${setting.label}${particle(setting.label, "은/는")} 이미 ${setting.show(next, ctx)}입니다.` };
    }
    const note = typeof setting.note === "function" ? setting.note(ctx, target, next) : "";
    const where = target.kind === "self" ? "" : `${target.label}의 `;
    return {
      // 글자는 그대로다. 다른 언어 화면이 무엇을 무엇으로 바꾸는지 그리게 종류(설정 이름·값·대상)를 붙인다(#2728).
      summary: sayJoin([settingChangeSaid(`${where}${setting.label}: ${setting.show(current, ctx)} → ${setting.show(next, ctx)}.`, setting, target, current, next), target.note ? ` ${target.note}` : "", note ? ` ${note}` : ""]),
      pin: pinOf(setting, target, current),
      target: `${setting.id}|${target.id}`, // 같은 설정을 다시 부르면 카드에 두 번 담지 않고 새 값으로 바꾼다
      // 「방금 만든 활동」으로 정한 활동은 누를 때 다시 정하지 않게 id로 적는다(#1317).
      ...(target.kind === "activity" && data.target !== target.id ? { input: { ...data, target: target.id } } : {}),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const p = await plan(ctx, data);
    if (p.error) throw new AlterError(p.error === "FORBIDDEN" ? "FORBIDDEN" : "INVALID_INPUT", 400, p.summary);
    const { setting, target, current, next } = p;
    if (pin && pin !== pinOf(setting, target, current)) throw new AlterError("INVALID_INPUT", 409, CHANGED);
    try {
      await setting.apply(ctx, target, next);
    } catch (err) {
      if (err?.userMessage) throw new AlterError("INVALID_INPUT", 400, err.userMessage);
      throw err;
    }
    const where = target.kind === "self" ? "" : `${target.label}의 `;
    const shown = setting.show(next, ctx);
    return {
      summary: settingResultSaid(`${where}${setting.label}${particle(setting.label, "을/를")} ${shown}${particle(shown, "으로/로")} 바꿨습니다.`, setting, target, next),
      refresh: setting.refresh || "",
    };
  },
  // 저장 뒤 다시 읽기(#879): 같은 길로 지금 값을 다시 읽어 바꾼 값과 같은지 본다.
  async verify(ctx, data) {
    const p = await plan(ctx, data);
    if (p.error) return null;
    if (sameValue(p.setting, p.current, p.next)) return { ok: true };
    return { ok: false, note: `${p.setting.label}${particle(p.setting.label, "이/가")} 아직 ${p.setting.show(p.current, ctx)}입니다.` };
  },
});
