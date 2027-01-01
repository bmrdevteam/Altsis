/** 비밀번호를 바꾸는 두 길(본인·관리자가 바꾸기, 메일로 다시 정하기)이 함께 쓰는 계정 읽기와, 옛 비밀번호에 딸린 것 끝내기(AI 앱 연결, 틀린 횟수). */
import { User } from "../models/index.js";
import { loginAttempts } from "./loginAttemptStore.js";
import { endAiAppConnections } from "./aiAlterPublic.js";

export const passwordAccount = (academyId) => ({
  findUserWithPassword: (id) => User(academyId).findById(id).select("+password"),
  endConnections: async (user) => {
    await endAiAppConnections(academyId, user);
    await loginAttempts.clear({ academyId, userId: user.userId });
  },
});
