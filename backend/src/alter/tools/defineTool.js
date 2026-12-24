/**
 * One tool definition. The zod input is the only schema.
 * Native parameters and the Gemini argument line are generated from it.
 */

import { normalizeNotFor } from "../routing/rules/notFor.js";
import { expandActorRoles, resolveSkillMeta } from "../core/skillMeta.js";
import { fenceArguments, jsonSchemaFromZod } from "./schema.js";
import { proposeWrite, registerWriteTool } from "./writeConfirm.js";
import { withNextSteps } from "./lib/afterSaveSteps.js";
import { checkedPropose } from "./lib/planInput.js";
import { checkMcpSpec } from "./mcpExposure.js";

const NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;

/**
 * @param {{
 *   name: string,
 *   label?: string,
 *   description: string,
 *   input: import("zod").ZodType,
 *   permission: { roles: string[], access: string },
 *   readOnly: boolean,
 *   untrustedOutput?: boolean,
 *   promptHints: string[],
 *   disabledHint?: string | ((deps: object) => string),
 *   include?: (deps: object) => boolean,
 *   handler?: (ctx: object, input: object) => Promise<object>,
 *   needsConfirm?: boolean,
 *   propose?: (ctx: object, input: object) => Promise<{ summary: string, error?: string }>,
 *   commit?: (ctx: object, input: object) => Promise<{ summary: string }>,
 *   verify?: (ctx: object, input: object, done: object) => Promise<{ ok: boolean, note?: string }>,
 *   preread?: (ctx: object, message: string) => Promise<string>,
 *   judgeFacts?: (input: object) => { key: string, value: string, about: string }[],
 *   judgeAsk?: (closed: Record<string, string>) => string,
 *   mcp: "read" | "confirm" | "off",
 *   mcpFixed?: object,
 *   mcpShares?: string,
 *   studentData?: boolean,
 *   needsScreen?: boolean,
 *   external?: boolean,
 *   mcpRedact?: string[],
 * }} spec
 *
 * 저장하는 도구(meta.kind "write")는 handler를 직접 두지 않는다. propose는 카드 문구만 만들고,
 * commit은 사용자가 확인 카드를 누른 뒤에만 불린다.
 * MCP(학교 밖 AI 앱)로 내보낼지는 mcp 칸에 반드시 적는다. 규칙은 mcpExposure.js 한 곳이다.
 */
export const defineTool = (spec) => {
  if (!NAME_RE.test(String(spec?.name || ""))) {
    throw new Error(`도구 이름이 올바르지 않습니다: ${spec?.name}`);
  }
  if (!spec.input || typeof spec.input.safeParse !== "function") {
    throw new Error(`${spec.name} 입력은 zod 스키마여야 합니다.`);
  }
  const roles = spec.permission?.roles;
  if (!Array.isArray(roles) || roles.length === 0 || roles.some((role) => !role)) {
    throw new Error(`${spec.name} 에 역할이 없습니다.`);
  }
  if (!spec.permission?.access) {
    throw new Error(`${spec.name} 에 access 가 없습니다.`);
  }
  const promptHints = (Array.isArray(spec.promptHints) ? spec.promptHints : [])
    .map((hint) => String(hint || "").trim())
    .filter(Boolean);
  if (promptHints.length === 0) {
    throw new Error(`${spec.name} promptHints 가 비어 있습니다.`);
  }
  const readOnly = spec.readOnly === true;
  const effect = spec.effect === "write" ? "write" : "read";
  const extra = spec.meta && typeof spec.meta === "object" ? spec.meta : {};
  const meta = resolveSkillMeta({
    id: spec.name,
    title: spec.label || spec.name,
    description: spec.description,
    kind: readOnly && effect !== "write" ? "read" : "write",
    channel: "tool",
    costTier: "low",
    allowedTools: [],
    requiredFlags: [],
    screens: [],
    ...extra,
    id: spec.name,
    requiredRoles: extra.requiredRoles || expandActorRoles(roles),
    studentAllowed: extra.studentAllowed ?? roles.includes("student"),
  });
  const writes = meta.kind === "write";
  // 쓰기 도구는 저장 뒤 같은 요청의 남은 일(next_steps)을 첫 호출에 함께 받는다(계획 3단계). 도구 입력(zod)에는 없다.
  const parameters = writes ? withNextSteps(jsonSchemaFromZod(spec.input)) : jsonSchemaFromZod(spec.input);
  if (writes) {
    if (spec.needsConfirm !== true || typeof spec.commit !== "function" || typeof spec.propose !== "function") {
      throw new Error(`${spec.name} 쓰기 도구는 needsConfirm, propose, commit 이 있어야 합니다.`);
    }
    if (spec.handler) {
      throw new Error(`${spec.name} 쓰기 도구는 handler 를 직접 두지 않습니다.`);
    }
    if (readOnly || effect !== "write" || spec.chatOnly !== true) {
      throw new Error(`${spec.name} 쓰기 도구는 readOnly false, effect write, chatOnly 여야 합니다.`);
    }
    // 저장 뒤 열린 화면이 다시 읽을 범위. 빠뜨리면 저장해도 화면이 그대로라 사용자는 실패로 본다.
    // 화면에 보이지 않는 쓰기(기억, 메시지)는 빈 문자열로 적는다.
    if (typeof spec.refresh !== "string") {
      throw new Error(`${spec.name} 쓰기 도구는 저장 뒤 다시 읽을 화면 범위 refresh 를 적어야 합니다(없으면 "").`);
    }
  } else if (typeof spec.handler !== "function") {
    throw new Error(`${spec.name} 에 handler 가 없습니다.`);
  }
  const tool = {
    name: spec.name,
    label: spec.label || "",
    // 실행 중 화면 문구(선택). 없으면 core/stepText가 라벨로 만든다.
    activity: typeof spec.activity === "string" ? spec.activity.slice(0, 40) : "",
    description: String(spec.description || ""),
    input: spec.input,
    permission: { roles: [...roles], access: String(spec.permission.access) },
    readOnly,
    effect,
    meta,
    untrustedOutput: spec.untrustedOutput === true,
    chatOnly: spec.chatOnly === true,
    promptHints,
    // 이 도구가 저장 없이 바로 만들어 건네는 결과물(짧은 명사구). 「무엇을 만들 수 있나」의 한 출처다:
    // use_skill이 없는 스킬을 불렀을 때·open_work 설명·「못 한다」 되돌림이 이 칸으로 실린 도구를 찾는다(core/makers.js).
    // 2026-12-19 테트리스 사례: 문서 도구가 실려 있는데 「만들 수 없다」로 끝나거나 업무 갈래를 넷 열고서야 문서를 만들었다.
    makes: typeof spec.makes === "string" ? spec.makes.trim().slice(0, 120) : "",
    // 이 도구의 인자가 곧 긴 결과물이면 "upper"(#2179). 모델이 이 도구를 부른 단계만 학원 모델의 승급 모델로 다시 쓴다
    // (agent/draftUpgrade.js). 승급할지·한도는 모델 호출 칸을 아는 쪽(services/aiModelTier.js)이 정한다.
    modelTier: spec.modelTier === "upper" ? "upper" : "base",
    // 이 쓰기 도구의 대상 id를 찾는 읽기 도구. 계획 카드 「진행」 턴은 계획의 도구만 실어서 id를 못 찾고 「번호가 없다」로 끝났다(#2424).
    findsWith: Array.isArray(spec.findsWith) ? spec.findsWith.map(String) : [],
    // 이 도구가 하지 않는 일(routing/rules/notFor.js). 대안 카드로 바꿔 치우지 않게 턴 앞 사실과 카드 만들기가 본다.
    notFor: normalizeNotFor(spec.name, spec.notFor),
    // 이 읽기 도구만 비었는지 말할 수 있는 저장소 이름(#1489). 이 도구를 부르지 않고 「리마인더 없음」이라 답하면 되돌린다(core/unbackedLookup.js).
    // 턴 앞 미리 읽기(preread)가 있는 쓰기 도구도 그 저장소를 읽는다: 미리 읽은 턴은 그 저장소를 본 것으로 센다(되돌림 대상은 읽기 도구만).
    stores: (readOnly || typeof spec.preread === "function") && Array.isArray(spec.stores) ? spec.stores.map((word) => String(word).replace(/\s+/g, "")).filter(Boolean) : [],
    // 입력의 자유 글 칸이 실제로 고른 일을 서버 목록에서 풀어 내놓는다(선택, #2727): 「사용자가 시켰는가」 판단(routing/writeJudge.js)에 싣는다.
    // 돌려주는 글은 서버가 정해 둔 글(목록의 이름·정해진 보기)뿐이어야 한다. 입력의 글자를 그대로 돌려주면 읽은 글이 판단에 샌다.
    judgeFacts: typeof spec.judgeFacts === "function" ? spec.judgeFacts : undefined,
    // 이 도구의 일을 시키는 말이 어떤 꼴인지 적은 고정 글(선택, #2749): 같은 판단에 싣는다. 닫힌 값(보기)만 받아 고른다.
    judgeAsk: typeof spec.judgeAsk === "function" ? spec.judgeAsk : undefined,
    // 이 도구를 실은 턴 앞에 미리 읽을 학교 자료(agent/toolPrereads.js). 첫 호출이 거절되고 다시 부르는 왕복을 없앤다.
    preread: typeof spec.preread === "function" ? spec.preread : undefined,
    disabledHint: spec.disabledHint,
    include: typeof spec.include === "function" ? spec.include : () => true,
    needsConfirm: writes,
    // 카드에 실을 input이 입력 형식을 지키는지 도구 단위 시험에서도 본다(lib/planInput.js, #1768).
    propose: writes ? checkedPropose(spec) : undefined,
    commit: writes ? spec.commit : undefined,
    // 저장 뒤 다시 읽기(#879, lib/verifySaved.js). 저장소에서 다시 읽어 저장한 대로인지 본다. 없으면 "none"으로 남는다.
    verify: writes && typeof spec.verify === "function" ? spec.verify : undefined,
    refresh: writes ? spec.refresh : "",
    handler: writes ? (ctx, input) => proposeWrite(tool, ctx, input) : spec.handler,
    parameters,
    arguments: fenceArguments(parameters),
    // MCP 내보내기와 학생 정보·화면·외부 글 표시(mcpExposure.js). 예약 알림·외부 도구 막기도 같은 칸을 본다.
    mcp: spec.mcp,
    studentData: spec.studentData === true,
    needsScreen: spec.needsScreen === true,
    external: spec.external === true,
    mcpRedact: Array.isArray(spec.mcpRedact) ? [...spec.mcpRedact] : [],
    mcpFixed: spec.mcpFixed && typeof spec.mcpFixed === "object" ? { ...spec.mcpFixed } : {},
    mcpShares: typeof spec.mcpShares === "string" ? spec.mcpShares.trim() : "",
  };
  checkMcpSpec(spec.name, spec, tool);
  if (writes) registerWriteTool(tool);
  return tool;
};
