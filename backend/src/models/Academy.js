/**
 * Academy namespace
 * @namespace Models.Academy
 * @version 2.0.0
 *
 * @description 아카데미; academy document는 루트 DB에 저장되며 academy 관련 도큐먼트는 아카데미 DB에 저장된다.
 * | Indexes      | Properties  |
 * | :-----       | ----------  |
 * | _id          | UNIQUE      |
 * | academyId_1  | UNIQUE      |
 */

import mongoose from "mongoose";
import { root as conn } from "../_database/mongodb/root.js";

import { validate } from "../utils/validate.js";
import { installAcademySecretHooks } from "./academySecrets.js";

/**
 * @memberof Models.Academy
 * @typedef TAcademy
 *
 * @prop {string} academyId - 아카데미 ID; validate
 * @prop {string} academyName - 아카데미 이름; validate
 * @prop {string} email - validate
 * @prop {string} tel - validate
 * @prop {string} adminId - validate
 * @prop {string} adminName - validate
 * @prop {string} dbName - 아카데미 DB명; 아카데미 생성 시 자동 설정되며 API를 통해 조회할 수 없다
 * @prop {boolean} isActivated=true - 아카데미 활성화 상태; false인 경우 해당 아카데미에 로그인할 수 없다
 * @prop {boolean} chatEnabled=false - 채팅 기능 활성화 상태
 * @prop {boolean} boardEnabled=true - 보드 기능 활성화 상태
 * @prop {boolean} aiEnabled=false - AI 기능 활성화 상태
 * @prop {boolean} alterSchedulesEnabled=false - Alter 예약 실행(시간·이벤트). 기본은 꺼짐. owner만 켠다
 * @prop {boolean} alterAgentEnabled=true - Alter 에이전트 모드. 끄면 챗봇과 화면 스킬만 쓴다. 아카데미 관리자도 바꾼다
 * @prop {boolean} webSearchEnabled=false - Alter 웹 검색. 기본은 꺼짐. owner만 켠다
 * @prop {boolean} imageGenEnabled=false - Alter 이미지 생성. 기본은 꺼짐. owner만 켜고 채팅만 쓴다
 * @prop {boolean} driveEnabled=false - 자료 드라이브(내 자료·보드 자료) 허용 (owner)
 * @prop {boolean} sitePublishEnabled=false - 없앤 「공개 웹사이트」의 스위치. plans가 없는 옛 학원의 SHIFT를 짐작할 때만 읽는다(services/entitlement.js)
 * @prop {boolean} emailNotifyEnabled=false - 이메일 알림 기능 허용 (owner)
 * @prop {Object} [emailSmtp] - 아카데미 SMTP; API에서 비밀번호를 조회할 수 없다
 * @prop {"platform"|"academy"} [emailSmtpSource] - 메일 발송 서버. 없으면 자체 SMTP가 있으면 academy, 아니면 platform
 * @prop {Object} [emailNotifyTypes] - 메일로 보낼 알림 유형 (admin 화이트리스트)
 * @prop {string} aiApiKey - AI API 키; API를 통해 조회할 수 없다
 * @prop {string} aiProvider="gemini" - AI 제공자; openai | anthropic | gemini(테스트용)
 * @prop {string} [aiImageProvider] - 자체 키 학원의 그림 AI(gemini | openai | none). 없으면 글 AI를 따른다
 * @prop {string} [aiImageApiKey] - 그림용 키. API로 조회할 수 없다
 * @prop {"platform"|"academy"} [aiKeySource] - AI 키 출처. 없으면 자체 키가 있으면 academy, 아니면 platform
 * @prop {Object} [aiUsageLimits] - 사용자별 AI 일일 Alt 한도 (역할별, 필요한 사람은 따로)
 * @prop {Object} [plans] - ALT/SHIFT/CTRL 플랜 한도
 *
 */
const academyPlanAltSchema = mongoose.Schema(
  {
    enabled: { type: Boolean, default: true },
    /** 활성 사용자 계정 한도. null = 미강제. 1명 단위 (필드명은 하위 호환으로 유지) */
    seasonSeatLimit: { type: Number, default: null },
    /** 100명당 요금(원). 기본 30,000 */
    unitPrice: { type: Number, default: 30_000 },
  },
  { _id: false }
);

const academyPlanShiftSchema = mongoose.Schema(
  {
    enabled: { type: Boolean, default: true },
    /** null = 미강제. 바이트 */
    storageLimitBytes: { type: Number, default: null },
    usedBytes: { type: Number, default: 0 },
    usageSyncedAt: { type: Date, default: null },
    /** 100GiB당 요금(원). 기본 10,000 */
    unitPrice: { type: Number, default: 10_000 },
  },
  { _id: false }
);

const academyPlanCtrlSchema = mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    /** null = 미강제. 1토큰 단위 */
    tokenLimit: { type: Number, default: null },
    usedTokens: { type: Number, default: 0 },
    /** Asia/Seoul YYYY-MM. 없으면 다음 저장 때 이번 달로 기록 */
    usageMonth: { type: String, default: null },
    /** 월 1억 토큰(10,000 Alt)당 요금(원). 값이 없는 기존 아카데미는 10,000, 새 아카데미는 만들 때 15,000(constants/newAcademyPlans.js) */
    unitPrice: { type: Number, default: 10_000 },
  },
  { _id: false }
);

const academyPlansSchema = mongoose.Schema(
  {
    alt: { type: academyPlanAltSchema, default: () => ({}) },
    shift: { type: academyPlanShiftSchema, default: () => ({}) },
    ctrl: { type: academyPlanCtrlSchema, default: () => ({}) },
  },
  { _id: false }
);

const emailSmtpSchema = mongoose.Schema(
  {
    host: { type: String, default: "" },
    port: { type: Number, default: 587 },
    secure: { type: Boolean, default: false },
    user: { type: String, default: "" },
    pass: { type: String, default: "" },
    from: { type: String, default: "" },
  },
  { _id: false }
);

const emailNotifyTypesSchema = mongoose.Schema(
  {
    classInvitation: { type: Boolean, default: true },
    classCancellation: { type: Boolean, default: true },
    classApproval: { type: Boolean, default: true },
    classApprovalCancel: { type: Boolean, default: true },
    boardInvitation: { type: Boolean, default: true },
    altFormApprovalRequest: { type: Boolean, default: true },
    altFormApprovalResult: { type: Boolean, default: true },
    reminder: { type: Boolean, default: true },
  },
  { _id: false }
);

const aiUsageLimitsSchema = mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    /** 역할별 값을 두기 전의 1인당 하루 Alt. 지금은 역할별 값 가운데 가장 큰 것 */
    dailyUserAlts: { type: Number, default: 0 },
    /** @deprecated use dailyUserAlts */
    monthlyUserTokens: { type: Number, default: 0 },
    /** 역할별 1인당 하루 Alt. 없으면 dailyUserAlts를 모든 역할에 쓴다 */
    roles: {
      type: mongoose.Schema({ manager: Number, teacher: Number, student: Number }, { _id: false }),
      default: undefined,
    },
    /** 역할과 다르게 정한 사람 */
    users: {
      type: [
        mongoose.Schema(
          { user: mongoose.Types.ObjectId, userId: String, userName: String, dailyAlts: Number },
          { _id: false }
        ),
      ],
      default: undefined,
    },
  },
  { _id: false }
);

const academySchema = mongoose.Schema(
  {
    academyId: {
      type: String,
      unique: true,
      validate: (val) => validate("academyId", val),
    },
    academyName: {
      type: String,
      validate: (val) => validate("academyName", val),
    },
    email: {
      type: String,
      validate: (val) => validate("email", val),
    },
    tel: {
      type: String,
      validate: (val) => validate("tel", val),
    },
    adminId: {
      type: String,
      validate: (val) => validate("userId", val),
    },
    adminName: {
      type: String,
      validate: (val) => validate("userName", val),
    },
    dbName: {
      type: String,
      select: false,
    },
    isActivated: { type: Boolean, default: true },
    chatEnabled: { type: Boolean, default: false },
    boardEnabled: { type: Boolean, default: true },
    aiEnabled: { type: Boolean, default: false },
    alterAgentEnabled: { type: Boolean, default: true },
    alterSchedulesEnabled: { type: Boolean, default: false },
    alterEventTriggersEnabled: { type: Boolean, default: false },
    /** 외부 AI 클라이언트가 개인 접근 토큰으로 읽기 도구를 부르는 MCP 서버. 기본 꺼짐, 소유자만 켠다. */
    alterMcpEnabled: { type: Boolean, default: false },
    // 학생 계정의 Alter. 켜도 학기·학교 AI 권한에서 학생을 허용해야 쓴다.
    alterStudentModeEnabled: { type: Boolean, default: false },
    // Alter가 확인 카드를 거쳐 사용자 이름으로 1:1 메시지를 보낸다. 다른 사람에게 가므로 소유자만 켠다.
    alterDmEnabled: { type: Boolean, default: false },
    // Alter가 부탁한 사람 본인의 1:1 메시지 내용을 읽는다. 상대가 쓴 글이 AI 제공자에게 전달되므로 보내기와 따로 켠다.
    alterDmReadEnabled: { type: Boolean, default: false },
    // 사용자가 본인 구글 캘린더를 연결해 Alter가 읽고 확인 카드 뒤 일정을 넣는다. 소유자만 켠다.
    alterGoogleCalendarEnabled: { type: Boolean, default: false },
    // 소유자가 허용한 외부 MCP 서버의 허용 도구를 Alter가 부른다. 소유자만 켠다.
    alterExternalMcpEnabled: { type: Boolean, default: false },
    // 모델 라우터 그림자 호출(#871). 기본 꺼짐. 켜도 응답은 규칙 라우터 그대로이고, 비교만 감사 로그에 남는다.
    // { enabled, sampleRate(0~1), perSchoolDaily, academyDailyTokens, model } 읽기는 alter/routing/shadowBudget.js
    alterRouterShadow: { type: mongoose.Schema.Types.Mixed, default: undefined },
    // 사용자가 본인 구글 드라이브에서 고른 파일만 Alter가 읽는다. 소유자만 켠다.
    alterGoogleDriveEnabled: { type: Boolean, default: false },
    webSearchEnabled: { type: Boolean, default: false },
    imageGenEnabled: { type: Boolean, default: false },
    sitePublishEnabled: { type: Boolean, default: false },
    /* 자료 드라이브. 꺼져 있으면 /api/drive가 404이고 화면도 숨는다 */
    driveEnabled: { type: Boolean, default: false },
    // 게시글·양식 안내문을 예전 보기(react-markdown)로 그린다. 새 보기에 문제가 있을 때 되돌리는 스위치 (owner)
    legacyDocumentViewer: { type: Boolean, default: false },
    /** 언어 전환 스위치. 꺼져 있으면 화면은 한국어로만 나온다 (utils/locale.js) */
    i18nEnabled: { type: Boolean, default: false },
    /** 사용자가 언어를 고르지 않았을 때 쓰는 학원 기본 언어 */
    defaultLocale: { type: String, enum: ["ko", "en"], default: "ko" },
    /** 학교 시간대(IANA 이름). 기본값이 없다 — 저장하지 않은 학원은 서버가 서울로 풀고 화면은 브라우저 시각이다 (utils/schoolTime.js) */
    timezone: { type: String },
    emailNotifyEnabled: { type: Boolean, default: false },
    emailSmtp: {
      type: emailSmtpSchema,
      select: false,
    },
    emailSmtpSource: {
      type: String,
      enum: ["platform", "academy"],
    },
    emailNotifyTypes: {
      type: emailNotifyTypesSchema,
      default: () => ({
        classInvitation: true,
        classCancellation: true,
        classApproval: true,
        classApprovalCancel: true,
        boardInvitation: true,
        altFormApprovalRequest: true,
        altFormApprovalResult: true,
        reminder: true,
      }),
    },
    aiApiKey: { type: String, select: false },
    aiProvider: {
      type: String,
      enum: ["openai", "anthropic", "gemini"],
      default: "gemini",
    },
    aiModel: { type: String, default: "gemini-3.6-flash" },
    aiImageProvider: { type: String, enum: ["gemini", "openai", "none"] },
    aiImageApiKey: { type: String, select: false },
    aiKeySource: {
      type: String,
      enum: ["platform", "academy"],
    },
    aiUsageLimits: {
      type: aiUsageLimitsSchema,
      default: () => ({ enabled: false, dailyUserAlts: 0 }),
    },
    plans: {
      type: academyPlansSchema,
      default: () => ({}),
    },
  },
  { timestamps: true }
);

academySchema.pre("save", function (next) {
  var academy = this;
  if (academy.isModified("academyId")) {
    academy.dbName = academy.academyId + "-db";
  }
  next();
});

// AI 키와 SMTP 비밀번호는 DB에 감싸서 둔다(ENCKEY_S). 읽은 문서에서는 평문이다.
installAcademySecretHooks(academySchema);

export { academySchema };

export const Academy =
  process.env.NODE_ENV?.trim() !== "test"
    ? conn?.model("Academy", academySchema)
    : {};
