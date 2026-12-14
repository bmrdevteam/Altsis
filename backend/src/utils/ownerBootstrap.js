/**
 * 첫 소유자(owner) 계정 준비용 순수 함수 모음.
 * DB 연결 없이 입력 검증과 저장할 문서 모양만 정한다. 실제 저장은 scripts/createOwner.js가 한다.
 */
import { validate } from "./validate.js";

export const ROOT_ACADEMY_ID = "root";

/** 입력 규칙 안내 (검증 실패 시 그대로 보여 준다) */
export const OWNER_INPUT_RULES = {
  userId: "아이디는 영문·숫자 4~20자입니다.",
  userName: "이름은 한글·영문·숫자 2~20자입니다(공백 없음).",
  password:
    "비밀번호는 8~26자이고 특수문자 !@#$%^&*() 중 하나 이상을 넣어야 합니다.",
};

/**
 * 소유자 입력값을 검사한다. 앱의 회원 검증 규칙(validate.js)을 그대로 쓴다.
 *
 * @param {{ userId?: string, userName?: string, password?: string }} input
 * @param {{ requireUserName?: boolean }} [options] 비밀번호만 바꿀 때는 이름을 묻지 않는다
 * @returns {string[]} 실패한 규칙 안내 목록 (비어 있으면 통과)
 */
export const validateOwnerInput = (input, options = {}) => {
  const { requireUserName = true } = options;
  const errors = [];
  if (!validate("userId", input?.userId)) errors.push(OWNER_INPUT_RULES.userId);
  if (requireUserName && !validate("userName", input?.userName)) {
    errors.push(OWNER_INPUT_RULES.userName);
  }
  if (!validate("password", input?.password)) {
    errors.push(OWNER_INPUT_RULES.password);
  }
  return errors;
};

/**
 * root 아카데미 문서. root는 별도 DB가 아니라 root 연결을 그대로 쓰므로 dbName도 "root"다.
 * (Academy 모델의 pre-save는 dbName을 "<id>-db"로 바꾸므로 직접 저장할 때 이 모양을 쓴다.)
 */
export const buildRootAcademyDoc = (now = new Date()) => ({
  academyId: ROOT_ACADEMY_ID,
  academyName: ROOT_ACADEMY_ID,
  dbName: ROOT_ACADEMY_ID,
  isActivated: true,
  createdAt: now,
  updatedAt: now,
});

/**
 * root DB users 컬렉션에 넣을 소유자 문서.
 *
 * @param {{ userId: string, userName: string, passwordHash: string }} params
 */
export const buildOwnerDoc = ({ userId, userName, passwordHash }, now = new Date()) => ({
  auth: "owner",
  userId,
  userName,
  password: passwordHash,
  academyId: ROOT_ACADEMY_ID,
  academyName: ROOT_ACADEMY_ID,
  schools: [],
  isActive: true,
  createdAt: now,
  updatedAt: now,
});

/**
 * 기존 계정 상태와 옵션으로 할 일을 정한다.
 *
 * @param {{ existingUser: { auth?: string } | null, resetPassword: boolean }} params
 * @returns {{ action: "create" | "resetPassword" } | { action: "refuse", reason: string }}
 */
export const planOwnerAction = ({ existingUser, resetPassword }) => {
  if (!existingUser) {
    if (resetPassword) {
      return {
        action: "refuse",
        reason: "바꿀 계정이 없습니다. --reset-password 없이 실행해 새로 만드세요.",
      };
    }
    return { action: "create" };
  }
  if (existingUser.auth !== "owner") {
    return {
      action: "refuse",
      reason: "같은 아이디의 계정이 소유자가 아닙니다. 다른 아이디를 쓰세요.",
    };
  }
  if (!resetPassword) {
    return {
      action: "refuse",
      reason:
        "이미 있는 소유자 계정입니다. 비밀번호를 바꾸려면 --reset-password를 붙이세요.",
    };
  }
  return { action: "resetPassword" };
};

/**
 * 명령줄 인자를 읽는다. 비밀번호는 셸 기록에 남지 않게 인자로 받지 않는다.
 *
 * @param {string[]} argv process.argv.slice(2)
 */
export const parseOwnerArgs = (argv) => {
  const args = { userId: "", userName: "", resetPassword: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--reset-password") args.resetPassword = true;
    else if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--id") args.userId = argv[(i += 1)] ?? "";
    else if (arg === "--name") args.userName = argv[(i += 1)] ?? "";
    else if (arg.startsWith("--id=")) args.userId = arg.slice(5);
    else if (arg.startsWith("--name=")) args.userName = arg.slice(7);
    else throw new Error(`알 수 없는 옵션: ${arg}`);
  }
  return args;
};
