/** 학원 데이터의 이름(백업·복구·데이터 조회 화면이 쓴다)으로 모델을 찾는다. */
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
  ChatRoom,
  ChatMessage,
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
    case "chatRooms":
      return ChatRoom(academyId);
    case "chatMessages":
      return ChatMessage(academyId);
    default:
      return undefined;
  }
};
