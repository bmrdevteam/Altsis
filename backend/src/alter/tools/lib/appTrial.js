/**
 * 웹 앱 열어 보기. 카드를 내기 전에 앱의 스크립트를 격리된 곳(services/codeSandbox.js, QuickJS)에서 가짜 화면과 함께 한 번 돌린다.
 *
 * 테트리스가 게임판을 만들기 전에 그리려다 첫 줄에서 멈췄는데, 문법은 맞고 자동 채점도 통과했다(2026-12-30 측정 fa2).
 * 여는 순간·첫 화면 그리기·처음 보이는 단추 하나까지만 본다. 가짜 화면은 실제와 다를 수 있으니 부르는 쪽은 한 번만 되묻는다.
 */
import fs from "node:fs";
import { runSandboxedCode } from "../../../services/codeSandbox.js";

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const NOT_CODE = /\btype\s*=\s*["']?(?!text\/javascript|application\/javascript)[\w/+-]+/i;

/** 앱 안의 스크립트 글들(자료로 넣은 JSON은 뺀다). */
export const scriptsOf = (html) => [...String(html || "").matchAll(SCRIPT)].filter(([, attrs]) => !NOT_CODE.test(attrs)).map(([, , code]) => code);

const STAGE = fs.readFileSync(new URL("./appTrialStage.js", import.meta.url), "utf8").replace("export const stage", "const stage");

/** 고른 단추(:checked)를 찾아 읽는 앱은 가짜 화면이 값을 몰라 판단하지 않는다. */
const UNSEEN = ":checked";
const DEADLINE_MS = 1500;

/** 열어 보다 멈추면 그 까닭, 아니면 "". 실행기가 바쁘거나 오래 걸리면 모르는 것이라 ""이다. */
export const appTrial = async (html, run = runSandboxedCode) => {
  const code = scriptsOf(html).join("\n;\n");
  if (!code.trim() || code.includes(UNSEEN)) return "";
  const { output = "", error } = await run({ deadlineMs: DEADLINE_MS, code: `${STAGE}\nconst given = JSON.parse(MESSAGE);\nconsole.log(JSON.stringify(stage(given.html, given.code)));`, message: JSON.stringify({ html: String(html), code }) });
  if (error) return "";
  try {
    return JSON.parse(output.trim().split("\n").at(-1));
  } catch {
    return "";
  }
};
