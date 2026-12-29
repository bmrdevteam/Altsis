import { callController } from "../lib/controllerCall.js";

const user = { _id: "t1", academyId: "eval" };
const failWith = (status, message) => async (req, res) => res.status(status).send({ message });

describe("callController: 컨트롤러 실패 까닭을 사람 말로 (#781 #782)", () => {
  test("까닭 상수는 한국어로, 모르는 상수는 기본 문구로, 500은 내부 문구를 숨긴다", async () => {
    await expect(callController(failWith(409, "STUDENTS_FULL"), { user, label: "초대" })).rejects.toMatchObject({ status: 409, message: "수강정원이 다 찼습니다." });
    await expect(callController(failWith(409, "ENROLLMENT_IN_USE"), { user, label: "초대" })).rejects.toMatchObject({ message: "이미 이 수업을 듣고 있습니다." });
    await expect(callController(failWith(409, "SOMETHING_ELSE"), { user, label: "초대" })).rejects.toMatchObject({ message: "초대하지 못했습니다. 다시 요청해 주세요." });
    await expect(callController(failWith(403, "PERMISSION_DENIED"), { user, label: "초대", forbidden: "권한 없음" })).rejects.toMatchObject({ status: 403, message: "권한 없음" });
    await expect(callController(failWith(500, "TypeError: x"), { user, label: "초대" })).rejects.toMatchObject({ message: "초대하지 못했습니다. 다시 요청해 주세요." });
  });
});
