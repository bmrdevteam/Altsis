/**
 * 학원 데이터의 이름(백업·복구·데이터 조회가 쓴다)으로 모델을 찾는다.
 * 채팅방과 채팅 메시지는 여기에 두지 않는다. 1:1 대화는 학교 관리자도 볼 수 없는 글이라, 학원 관리자가 파일로 받는 길을 열지 않는다.
 */
import {
  User,
  School,
  Season,
  Form,
  Registration,
  Notification,
  Enrollment,
  Syllabus,
  Archive,
} from "../models/index.js";

/** @returns {import("mongoose").Model|undefined} 모르는 이름이면 undefined */
export const academyModel = (title, academyId) => {
  switch (title) {
    case "schools":
      return School(academyId);
    case "users":
      return User(academyId);
    case "archives":
      return Archive(academyId);
    case "seasons":
      return Season(academyId);
    case "registrations":
      return Registration(academyId);
    case "syllabuses":
      return Syllabus(academyId);
    case "enrollments":
      return Enrollment(academyId);
    case "forms":
      return Form(academyId);
    case "notifications":
      return Notification(academyId);
    default:
      return undefined;
  }
};

/** 백업하고 복구하는 데이터의 종류 */
export const BACKUP_KINDS = Object.freeze(["schools", "users", "archives", "seasons", "registrations", "syllabuses", "enrollments", "forms", "notifications"]);

/** 처음에는 읽지 않게 둔 칸(select: false) 가운데 백업에는 담는 것 */
const BACKUP_ALSO = Object.freeze({ schools: "+subjectItems" });

/** 백업할 문서를 읽는 질의. 모르는 이름이면 undefined */
export const backupQuery = (title, academyId) => academyModel(title, academyId)?.find().select(BACKUP_ALSO[title] || "");
