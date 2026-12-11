/**
 * 하루평가 시험 학교 시드의 안전 판단. DB에 닿지 않아 테스트에서 그대로 부른다.
 *
 * 이 시드는 시험 서버에서 한 번 돌리는 것이라, 로컬 전용인 seedLocalAgentDemo와 달리 원격 DB를 받는다.
 * 대신 세 겹으로 막는다.
 * 1. 원격 DB면 실행하는 사람이 그 DB 호스트 이름을 DAYEVAL_SEED_DB_HOST에 그대로 적어야 한다.
 *    .env가 어느 DB를 가리키는지 모르고 돌리는 일을 막는다.
 * 2. 지우는 것은 학원 id `dayeval` 하나뿐이고, 그 학원이 이 시드가 만든 것(표시 이메일)일 때만 지운다.
 * 3. 비밀번호는 환경 변수로만 받고 어디에도 찍지 않는다.
 */

import { validate } from "../../src/utils/validate.js";
import { isLocalMongoUrl } from "./demoSeedPlan.js";

/** `mongodb://`와 `mongodb+srv://` 모두에서 호스트 이름만 뽑는다(아이디·비밀번호·포트 제외). */
export const dbHostsOf = (url) => {
  const match = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?]+)/i.exec(
    String(url || "").trim(),
  );
  if (!match) return [];
  return match[1]
    .split(",")
    .map((entry) => entry.replace(/:\d+$/, "").toLowerCase());
};

/**
 * @param {string[]} argv
 * @param {object} env
 * @returns {{ dryRun: boolean, baseMonday: string, aiFrom: string, scripted: boolean }}
 */
export const parseDaySeedOptions = (argv = [], env = {}) => ({
  dryRun: argv.includes("--dry-run"),
  baseMonday: String(env.DAYEVAL_BASE_MONDAY || "").trim(),
  aiFrom: String(env.DAYEVAL_AI_FROM || "").trim(),
  scripted: argv.includes("--scripted"),
});

/**
 * 실행해도 되는지. 막을 이유가 있으면 사람이 읽을 문장을 돌려준다.
 * @param {{ dbUrl: string, env: object }} input
 * @returns {{ ok: true, local: boolean, host: string } | { ok: false, reason: string }}
 */
export const checkTarget = ({ dbUrl, env = {} }) => {
  const hosts = dbHostsOf(dbUrl);
  if (!hosts.length)
    return { ok: false, reason: "DB_URL이 MongoDB 주소가 아닙니다." };
  if (isLocalMongoUrl(dbUrl)) return { ok: true, local: true, host: hosts[0] };
  const typed = String(env.DAYEVAL_SEED_DB_HOST || "")
    .trim()
    .toLowerCase();
  if (!typed) {
    return {
      ok: false,
      reason:
        `DB_URL이 이 컴퓨터 밖의 DB(${hosts[0]})를 가리킵니다. 시험 서버의 DB가 맞으면 ` +
        `DAYEVAL_SEED_DB_HOST=${hosts[0]} 를 함께 적어 다시 실행하세요. 운영 DB에는 돌리지 마세요.`,
    };
  }
  if (!hosts.includes(typed)) {
    return {
      ok: false,
      reason: `DAYEVAL_SEED_DB_HOST(${typed})가 DB_URL의 호스트(${hosts.join(", ")})와 다릅니다.`,
    };
  }
  return { ok: true, local: false, host: typed };
};

/** 시험 계정 비밀번호. Altsis 비밀번호 규칙(8~26자, 특수문자 하나 이상)을 지켜야 한다. */
export const checkPassword = (password) => {
  const value = String(password || "");
  if (!value)
    return {
      ok: false,
      reason:
        "DAYEVAL_PASSWORD에 시험 계정 비밀번호를 넣어 주세요(화면에 찍지 않습니다).",
    };
  if (!validate("password", value)) {
    return {
      ok: false,
      reason:
        "DAYEVAL_PASSWORD가 Altsis 비밀번호 규칙(8~26자, !@#$%^&*() 중 하나 포함)에 맞지 않습니다.",
    };
  }
  return { ok: true };
};

/**
 * 같은 id의 학원이 이미 있을 때, 지워도 되는 학원인가. 이 시드가 만든 학원만 지운다.
 * @param {object|null} existing - Academy 문서(lean)
 * @param {string} markerEmail - 시드 계획의 표시 이메일
 */
export const canReplaceAcademy = (existing, markerEmail) => {
  if (!existing) return { ok: true, replace: false };
  if (
    String(existing.email || "")
      .trim()
      .toLowerCase() === String(markerEmail).toLowerCase()
  ) {
    return { ok: true, replace: true };
  }
  return {
    ok: false,
    reason: `학원 id ${existing.academyId}가 이미 있고, 이 시드가 만든 학원이 아닙니다. 지우지 않고 멈춥니다.`,
  };
};
