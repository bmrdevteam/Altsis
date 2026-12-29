/** 비밀번호를 바꾸는 두 길(본인·관리자가 바꾸기, 메일로 다시 정하기)이 함께 쓰는 계정 읽기와 연결 끊기. */
import { User } from "../models/index.js";
import { endAiAppConnections } from "./aiAlterPublic.js";

export const passwordAccount = (academyId) => ({
  findUserWithPassword: (id) => User(academyId).findById(id).select("+password"),
  endConnections: (user) => endAiAppConnections(academyId, user),
});
