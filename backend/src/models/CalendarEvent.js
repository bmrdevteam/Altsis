/**
 * CalendarEvent namespace
 * @namespace Models.CalendarEvent
 * @version 1.0.0
 *
 * @description 캘린더 일정
 * | Indexes      | Properties  |
 * | :-----       | ----------  |
 * | _id          | UNIQUE      |
 * | school_1_scope_1 | COMPOUND |
 * | user_1_scope_1   | COMPOUND |
 */

import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

/**
 * @memberof Models.CalendarEvent
 * @typedef TCalendarEvent
 *
 * @prop {ObjectId} _id
 * @prop {string} title - 일정 제목
 * @prop {string} description - 일정 설명
 * @prop {Date} start - 시작 일시
 * @prop {Date} end - 종료 일시
 * @prop {boolean} isAllDay - 종일 일정 여부
 * @prop {string} scope - "school" | "personal"
 * @prop {ObjectId} school - school._id (scope=school일 때)
 * @prop {ObjectId} user - 생성자 user._id
 * @prop {Object} recurrence - 반복 설정
 * @prop {string} recurrence.type - "none" | "daily" | "weekly" | "monthly"
 * @prop {Date} recurrence.endDate - 반복 종료일
 * @prop {string[]} recurrence.exdates - 빼낸 회차의 한국 날짜("YYYY-MM-DD")
 * @prop {string} color - 일정 색상
 * @prop {Object} reminder - 리마인더 설정 {enabled, minutesBefore, useDefault}
 * @prop {Object} scheduleStart - 일정 시작 알림 {enabled} (기본 OFF)
 * @prop {boolean} notifySchool - 학교 전체 알림 (기본 false, scope=school일 때만)
 * @prop {string} sourceType - 일정 출처 유형 ("manual" | "enrollment" | "syllabus")
 * @prop {string} sourceId - 출처 ID (enrollment._id + timeIndex)
 */
const calendarEventSchema = mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, default: "" },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    isAllDay: { type: Boolean, default: false },
    scope: {
      type: String,
      enum: ["school", "personal"],
      required: true,
    },
    school: { type: mongoose.Types.ObjectId },
    user: { type: mongoose.Types.ObjectId, required: true },
    recurrence: {
      type: mongoose.Schema(
        {
          type: {
            type: String,
            enum: ["none", "daily", "weekly", "monthly"],
            default: "none",
          },
          endDate: { type: Date },
          days: { type: [Number] },
          // 빼낸 회차의 한국 날짜("YYYY-MM-DD"). 하루만 옮기거나 지운 회차(#762).
          exdates: { type: [String], default: undefined },
        },
        { _id: false }
      ),
      default: { type: "none" },
    },
    color: { type: String, default: "#4285f4" },
    reminder: {
      type: mongoose.Schema(
        {
          enabled: { type: Boolean, default: false },
          minutesBefore: { type: Number },
          useDefault: { type: Boolean, default: true },
        },
        { _id: false }
      ),
      default: { enabled: false, useDefault: true },
    },
    /** 일정 시작 알림 (옵트인, 기본 OFF) */
    scheduleStart: {
      type: mongoose.Schema(
        {
          enabled: { type: Boolean, default: false },
        },
        { _id: false }
      ),
      default: { enabled: false },
    },
    /**
     * 학교 전체 알림 (기본 OFF).
     * scope=school 이고 true일 때만 학교 소속 전원에게 수신 후보 추가.
     */
    notifySchool: { type: Boolean, default: false },
    sourceType: {
      type: String,
      enum: ["manual", "enrollment", "syllabus", "memo", "altForm"],
      default: "manual",
    },
    sourceId: { type: String },
    syllabusId: { type: mongoose.Types.ObjectId },
    calendarId: { type: mongoose.Types.ObjectId },
    dismissed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

calendarEventSchema.index({
  school: 1,
  scope: 1,
});

calendarEventSchema.index({
  user: 1,
  scope: 1,
});

calendarEventSchema.index({
  user: 1,
  sourceType: 1,
  sourceId: 1,
});

calendarEventSchema.index({
  user: 1,
  "recurrence.type": 1,
  start: 1,
  end: 1,
});

calendarEventSchema.index({
  school: 1,
  "recurrence.type": 1,
  start: 1,
  end: 1,
});

// 스케줄러: 비반복/반복 이벤트 조회 최적화
calendarEventSchema.index({
  sourceType: 1,
  isAllDay: 1,
  "recurrence.type": 1,
  start: 1,
});

// 스케줄러: 리마인더 활성 이벤트 조회 최적화
calendarEventSchema.index({
  "reminder.enabled": 1,
  isAllDay: 1,
  sourceType: 1,
  "recurrence.type": 1,
  start: 1,
});

// 스케줄러: 일정 시작 알림 활성 이벤트 조회 최적화
calendarEventSchema.index({
  "scheduleStart.enabled": 1,
  isAllDay: 1,
  sourceType: 1,
  "recurrence.type": 1,
  start: 1,
});

export const EVENT_END_BEFORE_START = "끝 시각이 시작 시각보다 늦어야 합니다.";

/**
 * 끝이 시작보다 앞서면 저장하지 않는다(#2533). 화면은 시작일부터 끝날까지 날을 세어 그려,
 * 그런 일정은 어디에도 보이지 않아 고치거나 지울 수 없었다. 시작·끝을 바꿀 때만 본다(이미 그렇게 저장된
 * 일정의 다른 칸을 고치는 것은 막지 않는다). 컨트롤러·Alter 쓰기·동기화가 모두 이 모델을 지난다.
 */
calendarEventSchema.pre("validate", function checkSpan(next) {
  if ((this.isModified("start") || this.isModified("end")) && this.start && this.end && this.end < this.start) {
    this.invalidate("end", EVENT_END_BEFORE_START);
  }
  next();
});

export const CalendarEvent = (dbName) => {
  return conn[dbName].model("CalendarEvent", calendarEventSchema);
};
