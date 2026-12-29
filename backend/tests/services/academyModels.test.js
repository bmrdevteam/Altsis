/** 학원 백업·복구·데이터 조회로 채팅이 나가지 않는다. */
import { academyModel, backupQuery } from "../../src/services/academyModels.js";

test.each(["chatRooms", "chatMessages", "모르는 이름"])("%s: 모델을 주지 않는다", (title) => {
  expect(academyModel(title, "academy")).toBeUndefined();
  expect(backupQuery(title, "academy")).toBeUndefined();
});
