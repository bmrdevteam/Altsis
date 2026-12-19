/**
 * AlterInboxRequest namespace
 * @namespace Models.AlterInboxRequest
 * @description Alter 요청함(#2179 후속). Alter가 긴 초안을 직접 쓰지 않고 교사의 개인 에이전트(MCP)에 맡긴 요청 하나.
 * 요청 글은 alter/inbox/contract.js buildInboxRequest만 만든다(학생 정보·이름을 싣지 않는 계약).
 * 돌아온 결과는 늘 초안이다. 원래 Alter 대화에 문서 카드나 확인 카드로 놓이고, 저장은 교사가 누른다.
 *
 * 상태: waiting(대기) → taken(가져감) → returned(돌아옴). 실패는 failed, 교사가 거두면 cancelled.
 * 기한은 두지 않는다(2026-12-19 사용자 결정: 언제 쓸지는 개인 에이전트 몫). expiresAt은 끝난 요청을 지우는 정리용이다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterInboxRequestSchema = mongoose.Schema(
  {
    /** 밖에 보이는 id(무작위). */
    requestId: { type: String, required: true, unique: true },
    user: { type: mongoose.Types.ObjectId, required: true },
    school: { type: mongoose.Types.ObjectId },
    /** 요청의 학기. 가져가는 토큰도 같은 학기여야 한다. */
    season: { type: String, required: true },
    /** 결과를 놓을 원래 Alter 대화. */
    conversationId: { type: String, default: "" },
    /** document | activity (alter/inbox/contract.js INBOX_KINDS). */
    kind: { type: String, required: true },
    /** 코드가 정한 저장 위치(예: 활동의 보드 이름). 에이전트가 바꿀 수 없다. */
    target: { type: mongoose.Schema.Types.Mixed, default: {} },
    title: { type: String, default: "" },
    brief: { type: String, default: "" },
    /** 교사가 미리보기에서 본 글의 지문. 저장된 요청이 본 것과 같아야 한다. */
    fingerprint: { type: String, default: "" },
    /** 요청 페이지 주소의 비밀(utils/secretBox.js로 감쌈). 선생님 화면만 다시 열어 주소를 보인다. */
    pageToken: { type: String, default: "" },
    /** 요청 페이지 비밀의 sha256. 로그인 없는 페이지가 이 값으로 요청을 찾는다. */
    pageTokenHash: { type: String, default: undefined },
    status: { type: String, default: "waiting" },
    claim: {
      tokenId: { type: String, default: "" },
      clientName: { type: String, default: "" },
      takenAt: { type: Date, default: null },
      leaseUntil: { type: Date, default: null },
    },
    /** 가져간 횟수(임대가 끝나 다시 대기로 돌아오면 늘어난다). */
    attempts: { type: Number, default: 0 },
    /** 돌려준 결과가 검사에 걸린 횟수. */
    checkFailures: { type: Number, default: 0 },
    result: {
      submittedAt: { type: Date, default: null },
      clientName: { type: String, default: "" },
      idempotencyKey: { type: String, default: "" },
      cardId: { type: String, default: "" },
      summary: { type: String, default: "" },
    },
    /** failed·cancelled의 까닭(사람이 읽는 짧은 글). */
    reason: { type: String, default: "" },
    wakes: { type: [{ at: Date, status: String, _id: false }], default: [] },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

alterInboxRequestSchema.index({ user: 1, season: 1, status: 1, createdAt: -1 });
alterInboxRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
alterInboxRequestSchema.index({ pageTokenHash: 1 }, { unique: true, sparse: true });

/** 사람마다 요청함 설정 하나: 켜기, 그록봇 같은 에이전트를 깨울 웹훅, 바뀔 때마다 오르는 version. */
const alterInboxSettingSchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true, unique: true },
    enabled: { type: Boolean, default: false },
    webhookUrl: { type: String, default: "" },
    /** utils/secretBox.js로 감싼 웹훅 키. 화면에는 다시 보이지 않는다. */
    webhookKey: { type: String, default: "" },
    /** 요청함이 바뀔 때마다 1씩 오른다. 주기적으로 읽어 비교하는 에이전트가 변화를 싸게 안다. */
    version: { type: Number, default: 0 },
    /** 새 요청을 내 메일로 알린다(학원 메일 알림이 켜져 있을 때만 나간다). 제미나이처럼 메일을 지켜보는 앱이 깨어난다. */
    emailNotify: { type: Boolean, default: false },
    lastWake: {
      at: { type: Date, default: null },
      status: { type: String, default: "" },
    },
  },
  { timestamps: true }
);

export const AlterInboxRequest = (dbName) => conn[dbName].model("AlterInboxRequest", alterInboxRequestSchema);
export const AlterInboxSetting = (dbName) => conn[dbName].model("AlterInboxSetting", alterInboxSettingSchema);
