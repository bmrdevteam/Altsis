/**
 * School namespace
 * @namespace Models.School
 * @version 2.0.0
 *
 * @description 학교
 * | Indexes     | Properties  |
 * | :-----      | ----------  |
 * | _id         | UNIQUE      |
 * | schoolId_1  | UNIQUE      |
 */

import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";
import _ from "lodash";
import { validate } from "../utils/validate.js";
import { RETENTION_MONTHS } from "../utils/aiChatRetention.js";
import { RECORD_DATA_TYPES, RECORD_FIELD_TYPES } from "../constants/schoolForms.js";
import {
  ARCHIVE_MANAGER_LEVELS,
  ARCHIVE_STUDENT_LEVELS,
  ARCHIVE_PARENT_LEVELS,
  ARCHIVE_TEACHER_LEVELS,
} from "../utils/archiveAccessLevels.js";

/**
 * @memberof Models.School
 * @typedef TLink
 *
 * @prop {string} url - ex) https://www.naver.com
 * @prop {string} title - ex) 네이버
 */
const LinkSchema = mongoose.Schema(
  {
    url: String,
    title: String,
  },
  { _id: false }
);

/**
 * @memberof Models.School
 * @typedef TFormArchiveField
 *
 * @prop {string} label
 * @prop {"select"|"input"|"input-number"|"file"|"file-image"} type="input"
 * @prop {string[]} options - ex) ["1학년","2학년"]
 * @prop {number} [maxBytes] - 글 칸에 쓸 수 있는 최대 바이트(services/archiveFieldLimit.js). 없으면 제한 없음
 * @prop {boolean} runningTotal=false
 * @prop {boolean} total=false
 */
const formArchiveFieldSchema = mongoose.Schema(
  {
    label: String,
    type: {
      type: String,
      enum: [...RECORD_FIELD_TYPES],
      default: "input",
    },
    options: [String],
    maxBytes: { type: Number, min: 1 },
    runningTotal: {
      type: Boolean,
      default: false,
    },
    total: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

/**
 * @memberof Models.School
 * @typedef TFormArchiveItem
 *
 * @prop {string} label
 * @prop {"array"|"object"} type="array"
 * @prop {TFormArchiveField[]} fields
 * @prop {"undefined"|"viewAndEditStudents"|"viewAndEditMyStudents"|"viewStudents"|"viewMyStudents"} authTeacher="undefined" - 뜻은 utils/archiveAccessLevels.js
 * @prop {"undefined"|"view"|"viewAndEdit"} authStudent="undefined"
 * @prop {"undefined"|"view"} authParent="undefined" - 학부모가 자녀의 이 기록을 볼 수 있는지
 * @prop {"undefined"|"viewAndEdit"} authManager="undefined"
 * @prop {boolean} keepFromAi=false - AI에 보내지 않는 항목(utils/archiveKeptFromAi.js)
 *
 */
const formArchiveItemSchema = mongoose.Schema(
  {
    label: String,
    dataType: { type: String, enum: [...RECORD_DATA_TYPES], default: "array" },
    fields: [formArchiveFieldSchema],
    authTeacher: {
      type: String,
      enum: [...ARCHIVE_TEACHER_LEVELS],
      default: "undefined",
    },
    authStudent: {
      type: String,
      enum: [...ARCHIVE_STUDENT_LEVELS],
      default: "undefined",
    },
    authParent: {
      type: String,
      enum: [...ARCHIVE_PARENT_LEVELS],
      default: "undefined",
    },
    authManager: {
      type: String,
      enum: [...ARCHIVE_MANAGER_LEVELS],
      default: "undefined",
    },
    keepFromAi: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * @memberof Models.School
 * @typedef TDeletedFormArchiveItem
 *
 * @prop {string} label
 * @prop {"array"|"object"} dataType="array"
 * @prop {TFormArchiveField[]} fields
 * @prop {"undefined"|"viewAndEditStudents"|"viewAndEditMyStudents"|"viewStudents"|"viewMyStudents"} authTeacher="undefined" - 뜻은 utils/archiveAccessLevels.js
 * @prop {"undefined"|"view"|"viewAndEdit"} authStudent="undefined"
 * @prop {"undefined"|"view"} authParent="undefined" - 학부모가 자녀의 이 기록을 볼 수 있는지
 * @prop {"undefined"|"viewAndEdit"} authManager="undefined"
 * @prop {boolean} keepFromAi=false - AI에 보내지 않는 항목(utils/archiveKeptFromAi.js)
 * @prop {Date} deletedAt - 삭제된 시점
 * @prop {Date} purgingAt - 완전 삭제를 시작한 시점(학생 값을 지우는 중이거나 지우다 멈춤). 있으면 복원하지 못한다
 *
 */
const deletedFormArchiveItemSchema = mongoose.Schema(
  {
    label: String,
    dataType: { type: String, enum: [...RECORD_DATA_TYPES], default: "array" },
    fields: [formArchiveFieldSchema],
    authTeacher: {
      type: String,
      enum: [...ARCHIVE_TEACHER_LEVELS],
      default: "undefined",
    },
    authStudent: {
      type: String,
      enum: [...ARCHIVE_STUDENT_LEVELS],
      default: "undefined",
    },
    authParent: {
      type: String,
      enum: [...ARCHIVE_PARENT_LEVELS],
      default: "undefined",
    },
    authManager: {
      type: String,
      enum: [...ARCHIVE_MANAGER_LEVELS],
      default: "undefined",
    },
    keepFromAi: { type: Boolean, default: false },
    deletedAt: { type: Date, default: Date.now },
    purgingAt: Date,
  },
  { _id: false }
);

/**
 * @memberof Models.School
 * @typedef TSchool
 *
 * @prop {ObjectId} _id
 * @prop {string} schoolId - 학교 ID; unique; validate
 * @prop {string} schoolName - 학교 이름; validate
 * @prop {Object} [subjectItems] - 교과목 항목(utils/subjectItems.js). 처음에는 읽지 않는다(select: false)
 * @prop {string} [logo] - 로고 주소(services/schoolLogos.js)
 * @prop {TFormArchiveItem[]} formArchive - 기록 양식
 * @prop {TDeletedFormArchiveItem[]} deletedFormArchive - 삭제된 기록 양식 (휴지통)
 * @prop {TLink[]} links - 링크 목록
 * @prop {boolean} chatEnabled=true - 채팅 기능 활성화 상태 (학교 수준)
 * @prop {boolean} boardEnabled=true - 보드 기능 활성화 상태 (학교 수준)
 * @prop {boolean} aiEnabled=true - AI 기능 스위치. 실제 켜짐은 services/schoolAi.js가 aiBySchool과 함께 판정한다
 * @prop {boolean} [aiBySchool] - AI를 학교 단위로 정한 학교. 없으면 예전 학기 스위치에서 켜짐을 읽는다(services/schoolAi.js)
 * @prop {boolean} goalsEnabled=true - 목표 기능 활성화 상태 (학교 수준)
 * @prop {boolean} shareEnabled=false - 보드 문서와 드라이브 파일의 외부 공유 링크(services/share). 기본은 꺼짐
 * @prop {boolean} guestSubmitEnabled=false - 활동을 계정 없이 내는 링크(services/guest). 기본은 꺼짐
 * @prop {{courses: boolean}} parentAccess - 학부모에게 여는 화면(수업 목록). 기본 열림
 * @prop {Object} [goalDisplay] - 목표 표시 블록 on/off (역할별)
 * @prop {Object} [aiConfig] - 학교 AI 스킬·권한 설정
 *
 */
const aiPermissionExceptionSchema = mongoose.Schema(
  {
    user: { type: String, default: "" },
    userId: { type: String, default: "" },
    userName: { type: String, default: "" },
    isAllowed: { type: Boolean, default: true },
  },
  { _id: false }
);

const aiPermissionSchema = mongoose.Schema(
  {
    teacher: { type: Boolean, default: false },
    student: { type: Boolean, default: false },
    // 학기에 등록되지 않은 구성원. 활성 학기가 없는 학교에서만 쓴다(services/schoolRole.js).
    member: { type: Boolean, default: false },
    // 학생이 활동 안의 AI 챗봇을 쓰는지. 값이 없는 학교는 쓴다(이 스위치가 생기기 전부터 쓰던 학교). 새 학교는 false로 시작한다(services/schoolAi.js).
    formChat: { type: Boolean },
    exceptions: { type: [aiPermissionExceptionSchema], default: [] },
  },
  { _id: false }
);

/** AI 대화 보관 기간 한 가지(utils/aiChatRetention.js) */
const aiRetentionRuleSchema = mongoose.Schema({ months: { type: Number, enum: [...RETENTION_MONTHS] }, since: Date }, { _id: false });

const aiConfigSchema = mongoose.Schema(
  {
    // 값이 없으면 대화를 기한 없이 둔다.
    retention: {
      type: mongoose.Schema({ alter: aiRetentionRuleSchema, formChat: aiRetentionRuleSchema }, { _id: false }),
      default: undefined,
    },
    permission: {
      type: aiPermissionSchema,
      default: () => ({ teacher: false, student: false }),
    },
    skills: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  { _id: false }
);

const goalDisplayRoleStudentSchema = mongoose.Schema(
  {
    enrolled: { type: Boolean, default: true },
    archive: { type: Boolean, default: true },
    board: { type: Boolean, default: true },
    items: { type: mongoose.Schema.Types.Mixed, default: {} },
    /** 사이드바·목표 표시 순서 (itemId[]) */
    itemOrder: { type: [String], default: [] },
  },
  { _id: false }
);

const goalDisplayRoleTeacherSchema = mongoose.Schema(
  {
    enrolled: { type: Boolean, default: true },
    created: { type: Boolean, default: true },
    mentoring: { type: Boolean, default: true },
    archive: { type: Boolean, default: false }, // 교사가 채울 수 없는 목표라 끈 채 시작한다(#2633, constants/defaultGoalDisplay.js)
    board: { type: Boolean, default: true },
    items: { type: mongoose.Schema.Types.Mixed, default: {} },
    /** 사이드바·목표 표시 순서 (itemId[]) */
    itemOrder: { type: [String], default: [] },
  },
  { _id: false }
);

const goalDisplaySchema = mongoose.Schema(
  {
    student: { type: goalDisplayRoleStudentSchema, default: () => ({}) },
    teacher: { type: goalDisplayRoleTeacherSchema, default: () => ({}) },
  },
  { _id: false }
);

/* 교과목 항목: 모양과 규칙은 utils/subjectItems.js */
const subjectItemsSchema = mongoose.Schema(
  {
    rev: { type: Number },
    labels: { type: [String], default: undefined },
    names: {
      type: [
        mongoose.Schema(
          {
            column: String,
            name: String,
            values: { type: [mongoose.Schema({ label: String, value: String }, { _id: false })] },
          },
          { _id: false }
        ),
      ],
      default: undefined,
    },
  },
  { _id: false }
);

const schoolSchema = mongoose.Schema(
  {
    schoolId: {
      type: String,
      unique: true,
      validate: (val) => validate("schoolId", val),
    },
    schoolName: {
      type: String,
      validate: (val) => validate("schoolName", val),
    },
    logo: { type: String },
    formArchive: { type: [formArchiveItemSchema] },
    deletedFormArchive: { type: [deletedFormArchiveItemSchema], default: [] },
    links: { type: [LinkSchema] },
    /* 교과목의 다국어 이름 같은 값. 쓰는 화면만 따로 읽는다(학교 정보에 실어 보내지 않는다) */
    subjectItems: { type: subjectItemsSchema, select: false },
    chatEnabled: { type: Boolean, default: true },
    boardEnabled: { type: Boolean, default: true },
    aiEnabled: { type: Boolean, default: true },
    aiBySchool: { type: Boolean },
    goalsEnabled: { type: Boolean, default: true },
    /* 보드 문서와 드라이브 파일을 학교 밖에 공유하는 링크 */
    shareEnabled: { type: Boolean, default: false },
    guestSubmitEnabled: { type: Boolean, default: false },
    /* 학부모에게 여는 화면. 값이 없으면 열림 */
    parentAccess: {
      courses: { type: Boolean, default: true },
    },
    /* 한 사람이 쓸 수 있는 내 자료의 크기(바이트). 값이 없으면 services/drive/limits.js의 처음 값 */
    driveLimits: {
      teacher: { type: Number },
      student: { type: Number },
    },
    boardCreationPermission: {
      type: {
        teacher: { type: Boolean, default: false },
        student: { type: Boolean, default: false },
      },
      default: {
        teacher: false,
        student: false,
      },
    },
    boardNotificationEvents: {
      type: {
        newPost: { type: Boolean, default: false },
        boardInvitation: { type: Boolean, default: false },
        altFormApprovalRequest: { type: Boolean, default: false },
        altFormApprovalResult: { type: Boolean, default: false },
        formDeadlineCalendar: { type: Boolean, default: false },
      },
      default: {
        newPost: false,
        boardInvitation: false,
        altFormApprovalRequest: false,
        altFormApprovalResult: false,
        formDeadlineCalendar: false,
      },
    },
    /* 보드가 아닌 학교 전체 알림(services/schoolNotifications.js). 값이 없으면 켜짐(formDeadline만 꺼짐) */
    notificationEvents: {
      classInvitation: { type: Boolean, default: true },
      classCancellation: { type: Boolean, default: true },
      classApproval: { type: Boolean, default: true },
      classApprovalCancel: { type: Boolean, default: true },
      docApproval: { type: Boolean, default: true },
      schoolEvent: { type: Boolean, default: true },
      formReminder: { type: Boolean, default: true },
      formDeadline: { type: Boolean, default: false },
    },
    goalDisplay: {
      type: goalDisplaySchema,
      default: () => ({ student: {}, teacher: {} }),
    },
    aiConfig: {
      type: aiConfigSchema,
      default: () => ({
        permission: { teacher: false, student: false },
        skills: {},
      }),
    },
  },
  { timestamps: true }
);

export const School = (dbName) => {
  return conn[dbName].model("School", schoolSchema);
};
