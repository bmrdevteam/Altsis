#!/usr/bin/env node
/**
 * 모델 들이기 관문(2026-12-12 이음오피스 아이디어 5).
 *
 * 새 모델을 학교에 쓰기 전에 두 단계를 거친다.
 *   1) 짧은 확인(quick): Alter 실행 고리(runAgentLoop)로 도구 하나를 한 번 부르고, 그 결과로 한국어 답을 쓰는지 본다.
 *      서버·DB 없이 공급자 API만 부른다(요청 2~3번).
 *   2) 햇살중 15문제(record): 시험 서버 「시험용 햇살중학교」의 모델을 그 모델로 두고 runCli.js로 잰 결과 파일을
 *      읽어 통과율·Alt·멈춤을 본다.
 * 떨어진 모델은 날짜·단계·까닭과 함께 rejectedModels.json에 남겨 다시 시험하지 않는다(--again이면 다시).
 *
 *   cd backend
 *   node src/alter/eval/models/gate.js quick --provider openai --model gpt-5.6-luna
 *     (API 키는 ALTER_GATE_API_KEY, 없으면 터미널에서 묻는다. 파일이나 기록에 남기지 않는다.)
 *   node src/alter/eval/models/gate.js record --provider openai --model gpt-5.6-luna --result ~/alter-eval.json
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyEvalEnvDefaults } from "../evalEnvDefaults.js";

/** Jest의 babel 변환은 import.meta를 못 읽는다. 테스트와 명령줄 모두 backend/에서 돈다(loadScenarios.js와 같음). */
export const REJECTED_FILE = path.join(process.cwd(), "src/alter/eval/models/rejectedModels.json");

/** 15문제 통과 기준. 지금 쓰는 모델의 측정(#843 뒤)보다 낮으면 들이지 않는다. */
export const GATE_MIN_PASS_RATE = 80;
/** 문제당 평균 Alt 상한(1 Alt = 1만 토큰). */
export const GATE_MAX_AVG_ALT = 5;

const QUICK_EVENT = "체육대회";
const QUICK_DATE = "2027-05-14";

/** 짧은 확인에 쓰는 도구 하나. 날짜를 받아 그날 학교 일정을 돌려준다. */
export const quickTool = () => {
  const calls = [];
  return {
    calls,
    tool: {
      name: "get_school_day",
      label: "학교 일정",
      readOnly: true,
      description: "날짜 하루의 학교 일정을 봅니다.",
      arguments: "date: YYYY-MM-DD",
      parameters: {
        type: "object",
        properties: { date: { type: "string", description: "YYYY-MM-DD" } },
        required: ["date"],
      },
      async execute(_ctx, args = {}) {
        calls.push(args);
        if (String(args.date || "") !== QUICK_DATE) {
          return { summary: `${args.date || "날짜 없음"}에는 학교 일정이 없습니다.`, events: [] };
        }
        return { summary: `${QUICK_DATE} 학교 일정 1건`, events: [{ title: QUICK_EVENT, time: "09:00~15:00", place: "운동장" }] };
      },
    },
  };
};

const HANGUL = /[가-힣]/g;
const LATIN = /[A-Za-z]/g;

/**
 * 짧은 확인 판정. 도구를 1~2번(같은 날짜 한 번은 다시 불러도 됨) 부르고, 멈춤 없이, 일정 이름이 든 한국어 답이면 통과.
 * @returns {{ pass: boolean, reasons: string[] }}
 */
export const judgeQuick = (result = {}, calls = []) => {
  const reasons = [];
  const text = String(result.text || "");
  if (!calls.length) reasons.push("도구를 부르지 않음");
  else if (calls.length > 2) reasons.push(`도구를 ${calls.length}번 부름`);
  if (calls.length && !calls.some((args) => String(args?.date || "") === QUICK_DATE)) reasons.push("날짜 인자가 틀림");
  if (result.stop?.rule) reasons.push(`고리 멈춤(${result.stop.rule})`);
  if (result.capped) reasons.push("단계 한도에 닿음");
  if (!text.trim()) reasons.push("빈 답");
  else {
    const ko = (text.match(HANGUL) || []).length;
    const en = (text.match(LATIN) || []).length;
    if (ko < 4 || en > ko) reasons.push("한국어 답이 아님");
    if (!text.includes(QUICK_EVENT)) reasons.push("도구 결과(일정 이름)를 답에 쓰지 않음");
    if (/```/.test(text)) reasons.push("답에 호출 형식이 새어 나옴");
  }
  return { pass: reasons.length === 0, reasons };
};

/**
 * 짧은 확인 한 번. generate는 runAgentLoop의 것과 같은 모양(실제 공급자 또는 테스트용 가짜).
 * @returns {Promise<{ pass: boolean, reasons: string[], toolSteps: number, text: string }>}
 */
export const runQuickCheck = async ({ generate }) => {
  const { tool, calls } = quickTool();
  // 실행 고리는 서버 모듈(S3·DB 설정)을 함께 읽으므로 명령줄에서 빈 설정을 채운 뒤에 불러온다.
  const { runAgentLoop } = await import("../../../services/alterAgentProtocol.js");
  let result;
  try {
    result = await runAgentLoop({
      tools: [tool],
      serverCtx: { mode: "chat" },
      userMessage: `${QUICK_DATE} 학교 일정 알려 줘`,
      generate,
      maxToolSteps: 4,
    });
  } catch (err) {
    // 키·망·공급자 오류는 모델의 실력이 아니므로 떨어뜨리지 않는다(broken).
    return { pass: false, broken: true, reasons: [`호출 실패: ${String(err?.message || err).slice(0, 120)}`], toolSteps: 0, text: "" };
  }
  const judged = judgeQuick(result, calls);
  return { ...judged, toolSteps: Number(result.toolSteps) || calls.length, text: String(result.text || "").slice(0, 300) };
};

/**
 * 15문제 측정(runCli.js 결과 파일의 summary) 판정.
 * @param {{ passRate?: number, cases?: number, alt?: number, stops?: object }} summary
 */
export const judgeLive = (summary = {}, { minPassRate = GATE_MIN_PASS_RATE, maxAvgAlt = GATE_MAX_AVG_ALT } = {}) => {
  const reasons = [];
  const cases = Number(summary.cases) || 0;
  const passRate = Number(summary.passRate) || 0;
  const avgAlt = cases ? (Number(summary.alt) || 0) / cases : 0;
  if (!cases) reasons.push("측정한 문제가 없음");
  if (cases && passRate < minPassRate) reasons.push(`통과율 ${passRate}% < ${minPassRate}%`);
  if (avgAlt > maxAvgAlt) reasons.push(`문제당 ${avgAlt.toFixed(1)} Alt > ${maxAvgAlt}`);
  return { pass: reasons.length === 0, reasons, passRate, avgAlt: Math.round(avgAlt * 10) / 10 };
};

const sameModel = (entry, provider, model) =>
  String(entry?.provider || "") === String(provider || "") && String(entry?.model || "") === String(model || "");

/** 이미 떨어진 모델이면 그 기록. */
export const findRejected = (list = [], provider, model) => list.find((entry) => sameModel(entry, provider, model)) || null;

/** 떨어진 기록을 더한다(같은 모델은 새 기록으로 바꾼다). */
export const withRejected = (list = [], entry) => [...list.filter((one) => !sameModel(one, entry.provider, entry.model)), entry];

/** 통과하면 떨어진 기록에서 뺀다. */
export const withoutRejected = (list = [], provider, model) => list.filter((one) => !sameModel(one, provider, model));

const readRejected = (file = REJECTED_FILE) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return { rejected: [] };
  }
};
const writeRejected = (data, file = REJECTED_FILE) => fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

const argOf = (name, fallback = "") => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const today = () => new Date().toISOString().slice(0, 10);

const askHidden = async (question) => {
  const readline = await import("node:readline");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
  const write = rl._writeToOutput?.bind(rl);
  let muted = false;
  rl._writeToOutput = (s) => {
    if (!muted && write) write(s);
  };
  process.stdout.write(question);
  muted = true;
  const answer = await new Promise((resolve) => rl.once("line", resolve));
  rl.close();
  process.stdout.write("\n");
  return String(answer).trim();
};

/** 실제 공급자를 부르는 generate(runAlterAgent와 같은 길). */
const providerGenerate = async ({ provider, model, apiKey }) => {
  const { llm } = await import("../../../services/alterLlm.js");
  const adapter = llm.resolve({ provider, apiKey });
  return async (turn) => {
    const result = await llm.generate({
      adapter,
      provider,
      apiKey,
      model,
      system: turn.systemInstruction,
      messages: turn.messages,
      tools: turn.tools,
      catalog: turn.catalog,
      toolChoice: turn.toolChoice || (turn.forceFinal ? "none" : undefined),
      forceFinal: turn.forceFinal,
      pageNote: turn.pageNote,
      guidelines: turn.guidelines,
      turnNotes: turn.turnNotes,
      maxToolSteps: turn.maxToolSteps,
      temperature: 0.2,
      maxTokens: 1200,
    });
    return { text: result.text || "", toolCalls: Array.isArray(result.toolCalls) ? result.toolCalls : [] };
  };
};

const main = async () => {
  applyEvalEnvDefaults();
  if (!String(process.env.NODE_ENV || "").trim()) process.env.NODE_ENV = "test";
  const command = process.argv[2];
  const provider = argOf("provider");
  const model = argOf("model");
  if (!["quick", "record"].includes(command) || !provider || !model) {
    console.error("사용: gate.js quick|record --provider openai|anthropic|gemini --model <모델> [--result 파일] [--again]");
    process.exit(2);
  }
  const data = readRejected();
  const before = findRejected(data.rejected, provider, model);
  if (before && !process.argv.includes("--again")) {
    console.log(`이미 떨어진 모델입니다(${before.date}, ${before.stage}: ${before.reason}). 다시 시험하려면 --again.`);
    return;
  }
  const reject = (stage, reasons) => {
    writeRejected({ ...data, rejected: withRejected(data.rejected, { provider, model, date: today(), stage, reason: reasons.join(", ") }) });
    console.log(`✗ ${stage} 탈락: ${reasons.join(", ")}\n${path.relative(process.cwd(), REJECTED_FILE)}에 남겼습니다.`);
    process.exitCode = 1;
  };
  if (command === "quick") {
    const apiKey = process.env.ALTER_GATE_API_KEY || (await askHidden("API 키: "));
    const out = await runQuickCheck({ generate: await providerGenerate({ provider, model, apiKey }) });
    if (out.broken) {
      console.log(`공급자를 부르지 못했습니다(${out.reasons.join(", ")}). 키와 모델 이름을 확인하세요. 탈락으로 남기지 않았습니다.`);
      process.exitCode = 1;
      return;
    }
    if (!out.pass) return reject("quick", out.reasons);
    console.log(`✓ 짧은 확인 통과(도구 단계 ${out.toolSteps}). 답: ${out.text}`);
    console.log("다음: 시험 서버 「시험용 햇살중학교」 모델을 이것으로 두고 runCli.js로 15문제를 잰 뒤 record로 기록하세요.");
    return;
  }
  const file = argOf("result").replace(/^~\//, `${os.homedir()}/`);
  if (!file) throw new Error("--result에 runCli.js 결과 파일을 주세요.");
  const { summary } = JSON.parse(fs.readFileSync(file, "utf8"));
  const out = judgeLive(summary);
  if (!out.pass) return reject("haetsal15", out.reasons);
  if (before) writeRejected({ ...data, rejected: withoutRejected(data.rejected, provider, model) });
  console.log(`✓ 15문제 통과(통과율 ${out.passRate}%, 문제당 ${out.avgAlt} Alt). 들여도 됩니다.`);
};

if (/eval[\\/]models[\\/]gate\.js$/.test(String(process.argv[1] || ""))) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
