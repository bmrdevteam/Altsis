/**
 * 첫 소유자(owner) 계정을 만든다. 처음 설치할 때와 소유자 비밀번호를 잊었을 때 쓴다.
 *
 *   yarn create-owner --id admin --name 관리자
 *   yarn create-owner --id admin --reset-password
 *
 * - root 아카데미 문서가 없으면 함께 만든다.
 * - 비밀번호는 인자로 받지 않는다(셸 기록 방지). OWNER_PASSWORD 환경변수가 없으면 화면에서 두 번 묻는다.
 * - 환경변수는 서버와 같은 규칙으로 읽는다(NODE_ENV=local이면 .env.local).
 */
import "../src/env.js";
import readline from "readline";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import {
  ROOT_ACADEMY_ID,
  OWNER_INPUT_RULES,
  buildOwnerDoc,
  buildRootAcademyDoc,
  parseOwnerArgs,
  planOwnerAction,
  validateOwnerInput,
} from "../src/utils/ownerBootstrap.js";

const USAGE = `사용법:
  yarn create-owner --id <아이디> --name <이름>      새 소유자 계정 만들기
  yarn create-owner --id <아이디> --reset-password   소유자 비밀번호 바꾸기

비밀번호는 OWNER_PASSWORD 환경변수로 주거나, 실행 중에 입력합니다.
${Object.values(OWNER_INPUT_RULES).join("\n")}`;

/** 입력을 화면에 보이지 않게 한 줄 읽는다. */
const promptHidden = (question) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    rl.stdoutMuted = true;
    rl._writeToOutput = (text) => {
      if (!rl.stdoutMuted || text.startsWith(question)) rl.output.write(text);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });

const readPassword = async () => {
  if (process.env.OWNER_PASSWORD) return process.env.OWNER_PASSWORD;
  if (!process.stdin.isTTY) {
    throw new Error("터미널이 아니면 OWNER_PASSWORD 환경변수로 비밀번호를 주세요.");
  }
  const first = await promptHidden("비밀번호: ");
  const second = await promptHidden("비밀번호 확인: ");
  if (first !== second) throw new Error("두 비밀번호가 다릅니다.");
  return first;
};

const main = async () => {
  const args = parseOwnerArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    return;
  }
  const dbUrl = process.env.DB_URL?.trim();
  if (!dbUrl) throw new Error("DB_URL 환경변수가 없습니다. backend/.env를 확인하세요.");

  const password = await readPassword();
  const errors = validateOwnerInput(
    { ...args, password },
    { requireUserName: !args.resetPassword }
  );
  if (errors.length) throw new Error(`${errors.join("\n")}\n\n${USAGE}`);

  const conn = await mongoose
    .createConnection(`${dbUrl}/${ROOT_ACADEMY_ID}?retryWrites=true&w=majority`)
    .asPromise();
  try {
    const academies = conn.collection("academies");
    const users = conn.collection("users");

    const academyResult = await academies.updateOne(
      { academyId: ROOT_ACADEMY_ID },
      { $setOnInsert: buildRootAcademyDoc() },
      { upsert: true }
    );
    if (academyResult.upsertedCount) console.log("root 아카데미를 만들었습니다.");

    const existingUser = await users.findOne(
      { userId: args.userId },
      { projection: { auth: 1 } }
    );
    const plan = planOwnerAction({ existingUser, resetPassword: args.resetPassword });
    if (plan.action === "refuse") throw new Error(plan.reason);

    const saltRounds = parseInt(process.env.saltRounds, 10) || 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    if (plan.action === "create") {
      await users.insertOne(
        buildOwnerDoc({ userId: args.userId, userName: args.userName, passwordHash })
      );
      console.log(`소유자 계정 '${args.userId}'을(를) 만들었습니다.`);
    } else {
      await users.updateOne(
        { userId: args.userId, auth: "owner" },
        { $set: { password: passwordHash, updatedAt: new Date() } }
      );
      console.log(`소유자 '${args.userId}'의 비밀번호를 바꿨습니다.`);
    }
    console.log("로그인: 아카데미 ID에 root를 입력한 뒤 이 아이디로 들어가세요.");
  } finally {
    await conn.close();
  }
};

main().catch((err) => {
  console.error(`실패: ${err.message}`);
  process.exitCode = 1;
});
