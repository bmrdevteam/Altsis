/**
 * 하루 평가 실행기. 가상 학교(seedDayEvalSchool.js)가 든 이 컴퓨터의 백엔드에 로그인해 시나리오를 돌리고 채점한다.
 *
 *   cd backend
 *   DAYEVAL_PASSWORD='...' node scripts/runDayEval.js
 *
 * 환경 변수
 *   DAYEVAL_PASSWORD     시드 때 넣은 시험 계정 비밀번호(필수, 찍지 않음)
 *   DAYEVAL_URL          백엔드 주소(기본 http://127.0.0.1:$SERVER_PORT, 없으면 3000). 이 컴퓨터의 주소만 받는다.
 *   DAYEVAL_TEACHER      로그인할 교사 아이디(기본 dvkim)
 *   DAYEVAL_BASE_MONDAY  시드의 기준 월요일(기본 이번 주 월요일, 시드와 같은 규칙)
 *   DAYEVAL_ONLY         쉼표로 나눈 시나리오 id만 돌림
 *   DAYEVAL_OUT          결과 폴더(기본 운영체제 임시 폴더). 결과는 저장소에 올리지 않는다.
 *
 * 시험 서버(next.altsis.org)는 운영과 같은 DB를 쓰므로 거기에는 돌리지 않는다.
 *
 * 가상 학교는 "오늘은 기준 월요일"을 전제로 한다. 월요일이 아닌 날 돌리면 시드·백엔드·이 실행기를 모두
 * 같은 DAYEVAL_NOW로 띄운다(scripts/lib/dayEvalClock.mjs). 그러지 않으면 "내일"·"이번 주 마감"이 어긋난다.
 *   DAYEVAL_NOW=2026-12-14T08:30:00+09:00 node --import ./scripts/lib/dayEvalClock.mjs scripts/seedDayEvalSchool.js
 *   DAYEVAL_NOW=... node --import ./scripts/lib/dayEvalClock.mjs src/index.js
 *   DAYEVAL_NOW=... node --import ./scripts/lib/dayEvalClock.mjs scripts/runDayEval.js
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DAY_ACADEMY_ID } from "../src/alter/eval/day/dayWorld.js";
import { thisMondayFrom } from "../src/alter/eval/day/daySeedPlan.js";
import { buildDayScenarios } from "../src/alter/eval/day/dayScenarios.js";
import { runDayEval } from "../src/alter/eval/day/dayRun.js";
import { checkPassword } from "./lib/dayEvalSeedGuards.js";

const fail = (message) => {
  console.error(`runDayEval: ${message}`);
  process.exit(1);
};

const password = checkPassword(process.env.DAYEVAL_PASSWORD);
if (!password.ok) fail(password.reason);

const url = new URL(
  process.env.DAYEVAL_URL ||
    `http://127.0.0.1:${process.env.SERVER_PORT || 3000}`,
);
if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
  fail(
    `DAYEVAL_URL(${url.hostname})이 이 컴퓨터가 아닙니다. 하루 평가는 이 컴퓨터에 띄운 백엔드에만 돌립니다.`,
  );
}
const origin = url.origin;

let cookie = "";
const fetchFn = (pathname, init = {}) =>
  fetch(`${origin}${pathname}`, {
    ...init,
    headers: { ...(init.headers || {}), ...(cookie ? { Cookie: cookie } : {}) },
  });

const login = await fetchFn("/api/users/login/local", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    academyId: DAY_ACADEMY_ID,
    userId: process.env.DAYEVAL_TEACHER || "dvkim",
    password: process.env.DAYEVAL_PASSWORD,
  }),
});
if (!login.ok)
  fail(
    `로그인 실패(HTTP ${login.status}). 시드를 넣었는지, 백엔드를 다시 띄웠는지 확인하세요.`,
  );
cookie = (
  login.headers.getSetCookie?.() || [login.headers.get("set-cookie") || ""]
)
  .map((c) => c.split(";")[0])
  .filter(Boolean)
  .join("; ");

const current = await (await fetchFn("/api/users/current")).json();
const registration = (current.registrations || []).find(
  (r) => r.isActivated !== false && r.role === "teacher",
);
if (!registration) fail("로그인한 교사의 학기 등록을 찾지 못했습니다.");

// 화면은 달력을 열 때 수업·수강 일정을 달력으로 동기화한다(Calendar.tsx). 시드는 그 일정을 만들지 않아
// 하루 정리가 "수업 0개"를 냈다(2026-12-12 day-brief-week). 교사가 달력을 한 번 연 상태로 맞춘다.
const synced = await fetchFn("/api/calendar-events/sync", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ season: String(registration.season) }),
});
if (!synced.ok) fail(`달력 동기화 실패(HTTP ${synced.status}).`);

const baseMonday =
  process.env.DAYEVAL_BASE_MONDAY || thisMondayFrom(Date.now());
const only = (process.env.DAYEVAL_ONLY || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const scenarios = buildDayScenarios({ baseMonday }).filter(
  (s) => !only.length || only.includes(s.id),
);

const { summary, results, packets } = await runDayEval(scenarios, {
  fetchFn,
  seasonId: String(registration.season),
  onScenario: (r) =>
    console.log(
      `${r.pass ? "통과" : "실패"} ${r.id}${r.pass ? "" : ` (${r.firstFailTurn}턴)`}`,
    ),
});

const outDir =
  process.env.DAYEVAL_OUT || fs.mkdtempSync(path.join(os.tmpdir(), "dayeval-"));
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
fs.writeFileSync(
  path.join(outDir, `day-${stamp}.json`),
  JSON.stringify({ baseMonday, summary, results }, null, 2),
);
fs.writeFileSync(
  path.join(outDir, `day-${stamp}-judge.md`),
  packets.join("\n\n---\n\n"),
);
console.log(JSON.stringify(summary, null, 2));
console.log(`결과: ${outDir}`);
