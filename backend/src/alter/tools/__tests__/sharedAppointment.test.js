import { isSharedAppointment, notifyFollowUp } from "../lib/sharedAppointment.js";

describe("상대가 있는 약속", () => {
  test("상담·면담·사람이 적힌 일정은 상대가 있다", () => {
    expect(isSharedAppointment("학부모 상담(홍길동03 학부모)")).toBe(true);
    expect(isSharedAppointment("치과 예약")).toBe(true);
    expect(isSharedAppointment("교무부장님 면담")).toBe(true);
  });

  test("혼자 하는 일정은 아니다", () => {
    expect(isSharedAppointment("수업 준비")).toBe(false);
    expect(isSharedAppointment("운동")).toBe(false);
    expect(notifyFollowUp("수업 준비")).toBe("");
  });

  test("옮길 때와 취소할 때 다르게 묻는다", () => {
    expect(notifyFollowUp("학부모 상담", "move")).toContain("바뀐 시간을");
    expect(notifyFollowUp("학부모 상담", "cancel")).toContain("취소된다는 것을");
    expect(notifyFollowUp("학부모 상담")).toContain("직접 보내지 않습니다");
  });
});
