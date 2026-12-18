#!/usr/bin/env node
/**
 * 시험 서버 MCP(POST /api/ai/mcp) 점검. alter-mcp-check 워크플로가 돌린다.
 *
 * 측정용 관리자(ALTER_EVAL_USER_ID·ALTER_EVAL_PASSWORD)로 로그인해 짧게 쓸 개인 접근 토큰을 만들고,
 * initialize·tools/list·tools/call을 부른 뒤 토큰을 끈다. 학원 MCP 스위치가 꺼져 있으면 켜지 않고 멈춘다.
 * 이 로그는 공개다: 도구 이름·통과 여부·오류 코드·바이트 수만 찍는다. 토큰과 결과 글은 찍지 않는다.
 */
import fs from "node:fs";

const env = process.env;
const base = (env.ALTER_EVAL_BASE || "https://next.altsis.org").replace(/\/$/, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const EXPECTED = [
  "find_my_form", "get_calendar", "get_classroom_usage", "get_my_calendar", "get_my_courses", "get_my_goals",
  "get_my_todos", "get_pending_approvals", "get_school_dashboard", "get_season_setup", "lookup_credit_rules",
  "read_activity", "search_product_guide", "search_school_library",
];
const HIDDEN = ["manage_schedule","get_trigger_events","search_school_data","write_document","ask_user","find_settings","change_setting","manage_season","manage_permission_exceptions","manage_school_ai","manage_ai_library","manage_school_links","manage_goal_display","manage_registrations","search_school_users","manage_school_user","manage_record_form","get_current_screen","count_screen_rows","manage_form","get_form_submission_status","read_form_responses","grade_responses","set_grading","copy_activity","delete_board","get_my_day","read_alter_audits","get_my_students","get_course_evaluations","save_course_evaluations","get_student_records","save_student_records","remove_student_records","save_syllabus_info","web_search","generate_image","create_calendar_event","create_reminder","manage_reminder","create_activity","edit_activity","manage_board","decide_approvals","remind_responses","submit_form_response","manage_course","confirm_course","create_course","write_post","read_board_posts","comment_post","manage_post","update_my_calendar_event","delete_my_calendar_event","remember","send_direct_message","get_google_calendar","create_google_calendar_event","call_external_tool","get_google_drive_file"];

const results = [];
const check = (name, ok, note = "") => {
  results.push({ name, ok, note });
  console.log(`${ok ? "통과" : "실패"} · ${name}${note ? ` · ${note}` : ""}`);
};

const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const plus = (days) => new Date(Date.now() + (9 * 3600 + days * 86400) * 1000).toISOString().slice(0, 10);
const ARGS = {
  get_my_todos: {},
  get_my_goals: {},
  search_product_guide: { query: "출석" },
  lookup_credit_rules: {},
  search_school_library: { query: "안내" },
  get_season_setup: {},
  get_school_dashboard: { parts: ["summary", "ai"] },
  get_pending_approvals: {},
  find_my_form: { query: "신청" },
  read_activity: { activities: [{ id: "000000000000000000000000" }] },
  get_calendar: { start: today, end: plus(14) },
  get_my_calendar: { start: today, end: plus(14) },
  get_my_courses: {},
  get_classroom_usage: {},
};

const deployRunning = async () => {
  const url = `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/actions/workflows/test-backend-pipeline.yml/runs?per_page=3`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json" } });
  if (!res.ok) return false;
  return ((await res.json()).workflow_runs || []).some((r) => r.status !== "completed");
};

const cookieOf = (res) =>
  (typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""])
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");

const keysDeep = (value, out = new Set(), depth = 0) => {
  if (depth > 12 || value == null || typeof value !== "object") return out;
  for (const [key, item] of Object.entries(value)) {
    if (!Array.isArray(value)) out.add(key);
    keysDeep(item, out, depth + 1);
  }
  return out;
};
const hiddenIn = (text) => HIDDEN.filter((name) => new RegExp(`\\b${name}\\b`).test(text));

const main = async () => {
  for (const key of ["ALTER_EVAL_USER_ID", "ALTER_EVAL_PASSWORD"]) if (!env[key]) throw new Error(`${key}가 없어요.`);
  for (let i = 0; i < 40 && (await deployRunning()); i += 1) {
    console.log("시험 백엔드 반영 중이라 기다립니다.");
    await sleep(30_000);
  }

  const mcp = async (token, body) => {
    const res = await fetch(`${base}/api/ai/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  };

  const anon = await mcp("", { jsonrpc: "2.0", id: 1, method: "tools/list" });
  check("토큰 없는 요청은 401", anon.status === 401, `HTTP ${anon.status}`);

  const login = await fetch(`${base}/api/users/login/local`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      academyId: (env.ALTER_EVAL_ACADEMY || "alt").trim(),
      userId: env.ALTER_EVAL_USER_ID.trim(),
      password: env.ALTER_EVAL_PASSWORD.trim(),
    }),
  });
  if (!login.ok) throw new Error(`로그인 실패(HTTP ${login.status})`);
  const cookie = cookieOf(login);
  const call = async (path, init = {}) => {
    const res = await fetch(`${base}/api${path}`, { ...init, headers: { "Content-Type": "application/json", Cookie: cookie, ...(init.headers || {}) } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(`${path}: ${body.code || `HTTP ${res.status}`}`), { status: res.status });
    return body;
  };

  const { user } = await call("/users/current");
  const school = (user?.schools || []).find((s) => String(s.schoolName || "").includes(env.ALTER_EVAL_SCHOOL || "시험용 햇살"));
  if (!school) throw new Error("측정 학교를 찾지 못했어요.");
  const { seasons = [] } = await call(`/seasons?school=${school.school}`);
  const season = seasons.find((s) => s.isActivated) || seasons[seasons.length - 1];
  if (!season) throw new Error("측정 학기를 찾지 못했어요.");

  const info = await call("/ai/alter/access-tokens");
  const shown = (info.tools || []).map((t) => t.name).sort();
  check("토큰 화면의 도구 목록이 14개", JSON.stringify(shown) === JSON.stringify(EXPECTED), `${shown.length}개`);
  if (!info.mcpEnabled) {
    check("학원 MCP 스위치", false, "꺼져 있음. 켜지 않고 여기서 멈춥니다.");
    return;
  }
  check("학원 MCP 스위치", true, "켜져 있음");

  const created = await call("/ai/alter/access-tokens", { method: "POST", body: JSON.stringify({ season: season._id, name: "MCP 점검(Actions)" }) });
  const token = created.token;
  const tokenId = created.item?._id || created.item?.id;
  console.log(`::add-mask::${token}`);
  check("토큰 만들기", Boolean(token && tokenId));
  try {
    const init = await mcp(token, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "altsis-mcp-check", version: "1" } } });
    const r = init.json?.result;
    check("initialize", init.status === 200 && r?.serverInfo?.name === "altsis" && r?.protocolVersion === "2025-06-18", `HTTP ${init.status}`);
    const note = await mcp(token, { jsonrpc: "2.0", method: "notifications/initialized" });
    check("initialized 알림은 202", note.status === 202, `HTTP ${note.status}`);

    const list = await mcp(token, { jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = list.json?.result?.tools || [];
    const names = tools.map((t) => t.name).sort();
    check("tools/list가 14개", JSON.stringify(names) === JSON.stringify(EXPECTED), `${names.length}개`);
    const leaked = tools.flatMap((t) => hiddenIn(`${t.description} ${JSON.stringify(t.inputSchema)}`).map((h) => `${t.name}→${h}`));
    check("설명에 MCP에 없는 도구 이름 없음", leaked.length === 0, leaked.join(", "));
    check("모든 도구가 읽기 전용 표시", tools.every((t) => t.annotations?.readOnlyHint === true));

    let id = 10;
    for (const name of EXPECTED) {
      const res = await mcp(token, { jsonrpc: "2.0", id: (id += 1), method: "tools/call", params: { name, arguments: ARGS[name] } });
      const out = res.json?.result;
      const text = out?.content?.[0]?.text || "";
      const keys = keysDeep(out?.structuredContent);
      const code = out?.structuredContent?.error?.code || out?.structuredContent?.code || res.json?.error?.code || "";
      const problems = [];
      if (res.status !== 200 || !out) problems.push(`HTTP ${res.status} ${res.json?.error?.code ?? ""}`);
      if (keys.has("followUp")) problems.push("followUp 남음");
      if (keys.has("topUsers")) problems.push("topUsers 남음");
      const h = hiddenIn(text);
      if (h.length) problems.push(`숨은 도구 이름 ${h.join(",")}`);
      const expectedError = name === "read_activity"; // 없는 id라 오류가 맞다.
      if (out?.isError && !expectedError) problems.push(`도구 오류 ${code}`);
      if (expectedError && !out?.isError) problems.push("없는 활동인데 오류가 아님");
      check(`tools/call ${name}`, problems.length === 0, [out?.isError ? `오류 ${code}` : "결과", `${Buffer.byteLength(text)}바이트`, ...problems].join(" · "));
    }

    const hidden = await mcp(token, { jsonrpc: "2.0", id: 90, method: "tools/call", params: { name: "read_form_responses", arguments: {} } });
    check("숨은 도구(read_form_responses)는 부를 수 없음", hidden.json?.error?.code === -32602, `코드 ${hidden.json?.error?.code}`);
    const write = await mcp(token, { jsonrpc: "2.0", id: 91, method: "tools/call", params: { name: "manage_reminder", arguments: {} } });
    check("쓰기 도구(manage_reminder)는 부를 수 없음", write.json?.error?.code === -32602, `코드 ${write.json?.error?.code}`);
  } finally {
    if (tokenId) {
      await call(`/ai/alter/access-tokens/${tokenId}`, { method: "DELETE" }).then(
        () => check("토큰 끄기", true),
        (err) => check("토큰 끄기", false, err.message)
      );
      const after = await mcp(token, { jsonrpc: "2.0", id: 99, method: "tools/list" });
      check("끈 토큰은 401", after.status === 401, `HTTP ${after.status}`);
    }
  }
};

main()
  .catch((err) => check("점검 실행", false, String(err?.message || err).slice(0, 120)))
  .finally(() => {
    const failed = results.filter((r) => !r.ok);
    const lines = [`## MCP 점검: 통과 ${results.length - failed.length} · 실패 ${failed.length}`, "", ...results.map((r) => `- ${r.ok ? "✅" : "❌"} ${r.name}${r.note ? ` · ${r.note}` : ""}`)];
    if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
    process.exitCode = failed.length ? 1 : 0;
  });

