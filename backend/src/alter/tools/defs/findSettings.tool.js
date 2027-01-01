/**
 * 바꿀 설정을 카탈로그에서 찾고 지금 값을 보여 준다("주간 표시 요일", "성경 통독 마감").
 * 읽기만 한다. 바꾸는 것은 change_setting(확인 카드)이다.
 */

import { kindOf, kindsOf } from "../../core/sayLine.js";
import crypto from "crypto";
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { boardScoped, boardTwinLine, boardTwinOf, matchSettings, resolveTarget, SETTINGS } from "../lib/settingsCatalog.js";
import { boundaryFor, insteadText } from "../../core/boundaries.js";
import { syllabusFieldNotSetting } from "../lib/pageRecordGuard.js";
import { aiFeatureLine, onlyAiSwitch, wrongWholeAi } from "../lib/aiFeatureScope.js";
import { screenValueNote } from "../lib/screenValues.js";
import { aiModelLine } from "../lib/aiModelLine.js";
import { memoryPlace } from "../lib/memoryStores.js";
import { readyExceptionTool, readyTool, seasonPartLine, seasonPartPreread } from "../lib/seasonPart.js";
import { quotedNames, withoutQuoted } from "../../core/quotedName.js";

const brief = (s) => `${s.id}: ${s.label} [${s.valueHint}]`;

// 교사·학생 권한이 따로 있는 설정("수강신청 권한(교사)"·"(학생)"). 말에 누구 것인지 없으면 코드가 묻는다.
// 모델에 맡기면 어떤 때는 묻고 어떤 때는 '둘 다'로 짐작해 교사 카드부터 만들었다(2026-12-11 4·5차 측정).
const ROLE_LABEL = /^(.*?)\s*\((교사|학생)\)$/;
const ROLE_NAMED = /교사|선생|교원|학생|둘\s*다|모두|전부|양쪽/;

/** 같은 설정의 교사·학생 행 한 쌍. 없으면 null. */
export const rolePair = (rows) => {
  const groups = new Map();
  for (const row of rows) {
    const m = ROLE_LABEL.exec(row.label || "");
    if (!m || row.current === undefined) continue;
    const key = `${m[1]}\u0000${row.target || ""}`;
    const group = groups.get(key) || { base: m[1], target: row.target };
    group[m[2] === "교사" ? "teacher" : "student"] = row;
    groups.set(key, group);
  }
  return [...groups.values()].find((g) => g.teacher && g.student) || null;
};

/** 누구 것인지 묻는 카드. */
export const roleAsk = (pair) => ({
  id: crypto.randomBytes(8).toString("hex"),
  question: `교사·학생 중 누구의 ${pair.base}인가요?`,
  facts: `지금${pair.target ? `(${pair.target})` : ""}: 교사 ${pair.teacher.current}, 학생 ${pair.student.current}`,
  // 물음·사실 줄·보기의 종류(다른 언어 화면용). 누르면 보내는 값은 「교사」·「학생」·「둘 다」 그대로다.
  ...kindsOf({ question: kindOf("read.ask.roleWhose", { name: pair.base }), facts: kindOf(pair.target ? "read.ask.roleFactsOf" : "read.ask.roleFacts", { teacher: pair.teacher.current, student: pair.student.current, ...(pair.target ? { target: pair.target } : {}) }) }),
  options: [
    { label: "교사", description: `지금 ${pair.teacher.current}`, ...kindsOf({ label: kindOf("read.ask.roleTeacher"), description: kindOf("read.ask.nowValue", { value: pair.teacher.current }) }) },
    { label: "학생", description: `지금 ${pair.student.current}`, ...kindsOf({ label: kindOf("read.ask.roleStudent"), description: kindOf("read.ask.nowValue", { value: pair.student.current }) }) },
    { label: "둘 다", description: "교사부터 확인 카드를 만들어요", ...kindsOf({ label: kindOf("read.ask.roleBoth"), description: kindOf("read.ask.roleBothDesc") }) },
  ],
  multiple: false,
  allowText: false,
});

export default defineTool({
  name: "find_settings", mcp: "off",
  label: "설정 찾기",
  description:
    "바꿀 설정(일정 표시, 활동 공개·마감·응답·상단 고정, 학기 권한·기간·활성화, 학교 전체 기능·알림 등)과 지금 값을 찾습니다. 활동은 target에 활동 이름.",
  input: z
    .object({
      query: z.string().trim().min(1).max(200),
      target: z.string().trim().max(120).optional(),
    })
    .strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  promptHints: [
    "설정을 바꿔 달라면 find_settings로 설정 id와 지금 값을 찾고 change_setting으로 확인 카드를 만듭니다. 목록에 없는 설정은 할 수 없다고 말하고, 위치는 확인한 이름만 씁니다.",
  ],
  include: chatOnly,
  // 학기 권한에 학년·사람을 함께 말했으면 턴 앞에서 권한 예외 도구를 열어 둔다(설정 찾기 왕복 없이).
  preread: seasonPartPreread,
  async handler(ctx, args = {}) {
    const syllabusField = syllabusFieldNotSetting(ctx);
    if (syllabusField) return syllabusField;
    if (onlyAiSwitch(ctx, matchSettings)) return { summary: aiFeatureLine(ctx), settings: [] };
    // 모델이 줄여 쓴 query만 보면 "주말은 안 보이게 하고 8시부터"의 한쪽만 찾는다. 사용자 말로도 찾아 합친다.
    // query가 무언가를 찾았으면 같은 영역(일정·활동·학기…)의 설정만 더한다. "금요일로 마감"의 '요일' 같은 곁말이 딴 영역을 끌어오지 않게.
    // 모델이 query에 옮겨 적은 따옴표 이름도 뺀다: 「수행평가 결과 통지표 발급 설정」의 「평가」가 평가 권한을 끌어왔다(#1159 80R).
    const fromQuery = matchSettings(quotedNames(ctx.userMessage).reduce((text, name) => text.split(name).join(" "), String(args.query || "")));
    const areas = new Set(fromQuery.map((s) => s.area));
    // 따옴표 이름은 설정 말이 아니다: 「수행평가 결과 통지표」의 「평가」가 평가 권한 설정을 끌어왔다(#1159 80R).
    const fromMessage = matchSettings(withoutQuoted(ctx.userMessage)).filter((s) => !areas.size || areas.has(s.area));
    const matched = [...fromQuery, ...fromMessage.filter((s) => !fromQuery.includes(s))].slice(0, 6);
    // 한 보드의 채팅·알림을 말하면 같은 이름의 학교 설정(학교 전체)은 빼고 manage_board로 돌린다(settingsCatalog BOARD_TWINS).
    const onBoard = boardScoped(ctx);
    // 보드 알림을 끄라는 계획 턴에는 manage_board가 실려 있지 않아, 할 수 있는 일을 「제가 바꿀 수 없다」고 답했다(2026-12-27 rg-board-alerts).
    const toBoard = onBoard && matched.some((s) => boardTwinOf(s.id)) && (await readyTool(ctx, "manage_board", "board")) ? { error: "BOARD_SETTING", redo: true, redoWith: "manage_board" } : {};
    const twinLines = onBoard ? matched.filter((s) => boardTwinOf(s.id)).map(boardTwinLine) : [];
    // '이미지 생성'처럼 학원 기능 스위치를 말하면 학교 AI 전체 설정은 빼고 바꿀 수 없다고 알린다(#1027).
    if (matched.some((s) => wrongWholeAi(s, ctx))) twinLines.push(aiFeatureLine(ctx));
    const found = matched.filter((s) => !(onBoard && boardTwinOf(s.id)) && !wrongWholeAi(s, ctx));
    if (!found.length && twinLines.length) return { summary: twinLines.join(" "), settings: [], ...toBoard };
    if (!found.length) {
      // 설정이 아니어도 읽을 수 있는 값(학원 AI 모델, 지금 화면에 보이는 값)은 함께 준다(#1356: 「확인 기능 없음」).
      const asked = `${args.query} ${ctx.userMessage || ""}`;
      const place = memoryPlace(asked);
      const known = `${aiModelLine(ctx, asked) ? ` ${aiModelLine(ctx, asked)}` : ""}${place.line}${screenValueNote(ctx, asked)}`;
      // Altsis 밖에서 할 수 있는 일(글자 크기 등)은 그 방법을 함께 준다. 모델이 없는 설정을 지어내지 않게.
      const boundary = boundaryFor(args.query) || boundaryFor(ctx.userMessage);
      const outside = boundary ? `${boundary.reason} 대신: ${insteadText(boundary)}. ` : "";
      return {
        // 없는 화면 이름("AI 사용량 관리")을 짓지 않게, 위치는 제품 안내에서 확인한 이름만 쓰라고 결과가 말한다(#966).
        summary: `${outside}맞는 설정을 찾지 못했습니다.${known} 양식·보드·수업 한 건에 딸린 값(예: 출력 양식의 문서 발급 설정)은 설정이 아니라 그 자료의 값이라 search_school_data 표 열로 읽습니다(관리자 양식은 admin_forms 표 issue 열). 화면 위치는 search_product_guide로 확인한 메뉴·탭 이름만 안내하고, 찾지 못하면 위치를 모른다고 말합니다. Alter가 바꿀 수 있는 설정: ${SETTINGS.map((s) => s.label).join(", ")}`,
        settings: SETTINGS.map(brief),
        ...(place.links.length ? { links: place.links } : {}),
      };
    }
    const rows = [];
    const ofActivity = []; // 말한 활동이 정해진 설정의 줄
    let candidates = null;
    let pickRows = null;
    let seasonId = "";
    for (const setting of found) {
      const row = { id: setting.id, label: setting.label, value: setting.valueHint };
      // 화면 위치를 아는 설정은 그 이름을 그대로 준다. 모델이 없는 화면 이름을 짓지 않게(#966).
      if (setting.where) row.where = setting.where;
      const resolved = await resolveTarget(setting, ctx, args.target);
      if (resolved.target) {
        row.target = resolved.target.label;
        if (setting.target === "activity") ofActivity.push(row);
        if (setting.target === "season" && resolved.target.season?._id) seasonId ||= String(resolved.target.season._id);
        if (resolved.target.note) row.note = resolved.target.note;
        const blocked = typeof setting.check === "function" ? setting.check(ctx, resolved.target) : "";
        if (blocked) row.note = [row.note, blocked].filter(Boolean).join(" ");
        try {
          row.current = setting.show(await setting.read(ctx, resolved.target), ctx);
        } catch {
          row.current = "읽지 못함";
        }
      } else if (resolved.candidates) {
        candidates = resolved.candidates.map((c) => `${c.label} id ${c.id}`);
        pickRows = resolved.candidates;
      } else if (resolved.error) {
        row.note = resolved.error;
      }
      rows.push(row);
    }
    // 되묻기 카드가 이 값을 함께 보이게 남긴다. 지금 열렸는지 닫혔는지 모른 채 고르게 했다
    // (2026-12-11 4차 측정: 수강신청 열기 되묻기에서 현재 상태가 빠짐).
    // 활동이 정해졌으면 그 활동의 값만 보인다. 「활동 기간」의 「기간」이 학기 기간과도 맞아, 활동 마감을 묻는 카드에 학기 시작일·종료일이 실렸다(179묶음 B1).
    if (ctx.turnFacts) {
      ctx.turnFacts.decisionFacts = (ofActivity.length ? ofActivity : rows)
        .filter((r) => r.current !== undefined && r.current !== "읽지 못함")
        .map((r) => ({ text: `${r.label}${r.target ? ` (${r.target})` : ""} ${r.current}`, value: String(r.current) }));
    }
    const pair = candidates ? null : rolePair(rows);
    // 학기 권한에 학년·사람을 함께 말했으면 기본값의 교사·학생을 묻지 않고 권한 예외로 보낸다(tools/lib/seasonPart.js).
    const partLine = pair && seasonId ? await seasonPartLine(ctx, seasonId, ctx.userMessage) : "";
    if (partLine) twinLines.push(partLine);
    const readyLine = partLine ? await readyExceptionTool(ctx) : "";
    if (readyLine) twinLines.push(readyLine);
    const askRole = pair && !partLine && !ROLE_NAMED.test(`${ctx.userMessage || ""} ${args.query || ""}`);
    const lines = rows.map(
      (r) => `${r.id}(${r.label})${r.current !== undefined ? ` 지금: ${r.current}` : ""}${r.note ? ` — ${r.note}` : ""}`
    );
    // 한 요청에 바꿀 설정이 여럿이면 change_setting을 설정마다 부른다. 카드는 하나로 합쳐진다(writeConfirm).
    const askedMany = fromMessage.length >= 2 && !candidates;
    return {
      summary: `${[...lines, ...twinLines].join(" / ")}${
        askedMany ? " / 요청에 바꿀 설정이 여럿이면 change_setting을 설정마다 부르세요. 확인 카드는 하나로 합쳐집니다." : ""
      }${
        candidates
          ? ` / 같은 이름의 활동이 여럿입니다: ${candidates.join(", ")}. ask_user 선택지로 이 후보(보드 이름 포함)를 보여 주고 고르게 한 뒤 target에 id를 넣으세요.`
          : ""
      }`,
      settings: rows,
      ...(candidates ? { candidates } : {}),
      // 교사·학생 중 누구 것인지 말에 없으면 묻는다. 답("교사"·"학생"·"둘 다")이 다음 요청에 그대로 남는다.
      ...(askRole ? { ask: roleAsk(pair) } : {}),
      // 같은 이름의 활동이 여럿이면 모델에 맡기지 않고 선택지 카드를 바로 보인다(글로만 되묻던 문제).
      // 답("보드/활동")이 다음 요청의 target으로 그대로 쓰인다.
      ...(pickRows && pickRows.length >= 2
        ? {
            ask: {
              id: crypto.randomBytes(8).toString("hex"),
              question: "같은 이름의 활동이 여럿입니다. 어느 활동인가요?",
              ...kindsOf({ question: kindOf("read.ask.sameActivity") }),
              options: pickRows.slice(0, 6).map((c) => ({
                label: c.pick,
                description: `지금 ${c.state}`,
                ...kindsOf({ description: kindOf("read.ask.nowValue", { value: c.state }) }),
              })),
              multiple: false,
              allowText: false,
            },
          }
        : {}),
    };
  },
});
