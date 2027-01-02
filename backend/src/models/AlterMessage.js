/**
 * AlterMessage namespace
 * @namespace Models.AlterMessage
 * @description Navbar Alter 대화 메시지 (텍스트 + review/draft 페이로드)
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";
import { ALTER_MESSAGE_LINK_KINDS } from "./alterMessageLinks.js";

const tokenUsageSchema = mongoose.Schema(
  {
    promptTokens: { type: Number },
    candidatesTokens: { type: Number },
    totalTokens: { type: Number },
  },
  { _id: false }
);

const alterAttachmentSchema = mongoose.Schema(
  {
    kind: {
      type: String,
      enum: ["text", "image"],
      required: true,
    },
    name: { type: String, default: "" },
    key: { type: String, default: "" },
    mimeType: { type: String, default: "" },
  },
  { _id: false }
);

export const alterGuideLinkSchema = mongoose.Schema(
  {
    kind: { type: String, enum: ALTER_MESSAGE_LINK_KINDS },
    title: { type: String, default: "" },
    path: { type: String, default: "" },
    // 바로가기 화면에서 이어 갈 원래 요청(#808). 그 화면의 Alter 입력란에 미리 채운다.
    ask: { type: String, default: undefined },
    // 이름의 종류와 값(선택, alter/core/say.js): 서버 틀로 만든 이름(「○○ 열기」)을 다른 언어 화면이 그 언어로 그린다. 옮김 없음.
    i18n: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  { _id: false }
);

/** 설정 카드 옵션 한 줄 (표시 전용, 키는 services/alterSetup.js 허용 목록) */
const alterSetupOptionSchema = mongoose.Schema(
  {
    key: { type: String, default: "" },
    label: { type: String, default: "" },
    value: { type: String, default: "" },
  },
  { _id: false }
);

/** 설정 카드 요약. normalizeAlterSetup 결과만 저장한다 (학생 이름·id 없음) */
const alterSetupSchema = mongoose.Schema(
  {
    skill: { type: String, default: "" },
    prepKind: { type: String, default: "" },
    title: { type: String, default: "" },
    parts: { type: [String], default: [] },
    options: { type: [alterSetupOptionSchema], default: [] },
    /** 선택한 지침·학습정보 id (제목은 저장하지 않음) */
    guidelineIds: { type: [String], default: [] },
  },
  { _id: false }
);

const alterMessageSchema = mongoose.Schema(
  {
    conversation: { type: mongoose.Types.ObjectId, required: true },
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: { type: String, default: "" },
    /** 본문이 확인 카드 결과 글일 때 그 종류와 값(선택): [{ key, params }]. 다른 언어 화면이 줄마다 그 언어로 그린다. 없으면 본문 그대로. */
    contentI18n: { type: mongoose.Schema.Types.Mixed, default: undefined },
    skill: { type: String, default: "chat" },
    /** 유저 메시지 첨부 메타(이미지 S3 key 등). 미리보기는 조회 시 signed URL로 채움 */
    attachments: { type: [alterAttachmentSchema], default: [] },
    review: { type: mongoose.Schema.Types.Mixed, default: null },
    draft: { type: mongoose.Schema.Types.Mixed, default: null },
    /** 제안·반영 확인 카드. 요청 본문은 서버 확인 기록에만 둔다. */
    confirmation: { type: mongoose.Schema.Types.Mixed, default: null },
    /** 예약 제안 카드. id로 찾아 저장·취소하고, status(pending|saved|dismissed)로 새로고침 뒤에도 그대로 보인다. */
    scheduleProposal: { type: mongoose.Schema.Types.Mixed, default: null },
    /** 되묻기 카드(ask_user): { id, question, options[{label, description}], multiple, allowText } */
    ask: { type: mongoose.Schema.Types.Mixed, default: null },
    /** AI 작업 요청(services/alterAiTask.js): { code, kind, title, text, files[{name,text,role}], revise?, answeredAt? } */
    aiTask: { type: mongoose.Schema.Types.Mixed, default: undefined },
    // 끝이 잘려 온 웹 문서 답(이어 받은 답을 붙일 앞부분). 크니 기록 목록에는 싣지 않는다(select: false).
    aiTaskPartial: { type: mongoose.Schema.Types.Mixed, default: undefined, select: false },
    // 넓힌 일(응답·양식 등)의 답을 같은 스킬로 다시 읽을 재료와 이름 별칭 표. 기록 목록에 싣지 않는다.
    aiTaskReplay: { type: mongoose.Schema.Types.Mixed, default: undefined, select: false },
    /** 고른 사용자 정의 스킬로 만든 답이면 실행 당시 스킬 id와 이름 */
    customSkill: {
      type: mongoose.Schema({ id: String, name: String }, { _id: false }),
      default: null,
    },
    /** 학교 관리자가 정한 학교 맥락을 실은 답이면 true(#878). 말풍선에 짧은 표시를 단다. */
    schoolContext: { type: Boolean, default: undefined },
    /** 턴 결과 상태(계획 2단계): { state: pending|asked|drafted|unsaved|read, card? }. 화면이 답 아래 상태 줄을 그린다. */
    outcome: { type: mongoose.Schema.Types.Mixed, default: undefined },
    /** 답과 함께 받은 추천 글(alter/core/nextAsk.js). 빈 입력 칸에 흐리게 보인다. 서버는 이 값으로 사용자 말 가운데 추천에서 온 부분을 안다. */
    nextAsk: { type: String, default: undefined },
    /** 제품 안내 답 아래 화면/가이드 바로가기 */
    links: { type: [alterGuideLinkSchema], default: [] },
    /** 생각 과정: 답을 만드는 동안 보인 단계 줄(alter/core/thinkingSteps.js). 다시 열어도 "생각 과정 n단계"를 보인다. */
    thinking: { type: [String], default: undefined },
    /** 생각 과정 줄의 화면용 정보(선택): [{ text, tool?, status?, summary?, summaryI18n?, i18n? }]. 다른 언어 화면이 줄을 그 언어로 그린다. 없으면(옛 답) 줄 글 그대로. */
    thinkingViews: { type: mongoose.Schema.Types.Mixed, default: undefined },
    tokenUsage: tokenUsageSchema,
    /** 이 답을 만드는 데 쓴 Alt(토큰 단위, services/turnAlts.js). 예전 답과 멈춘 답에는 없다. */
    altTokens: { type: Number, default: undefined },
    /**
     * 설정 카드로 시작한 요청의 설정 요약 (user 메시지에만).
     * 화면 표시·기록용이며 LLM history·프롬프트에 넣지 않는다.
     */
    setup: { type: alterSetupSchema, default: null },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

alterMessageSchema.index({ conversation: 1, createdAt: 1 });
alterMessageSchema.index({ "scheduleProposal.id": 1 }, { sparse: true });

export const AlterMessage = (dbName) => {
  return conn[dbName].model("AlterMessage", alterMessageSchema);
};
