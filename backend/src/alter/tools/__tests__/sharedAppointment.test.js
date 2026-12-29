import { counterpartOf, isSharedAppointment, notifyFollowUp, studentOf } from "../lib/sharedAppointment.js";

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

  test("알릴 사람을 제목에서 찾아 높여 부른다(2026-12-11 하루 평가 6번: \"상대에게\")", () => {
    expect(counterpartOf("학부모 상담(홍길동03 학부모)")).toBe("홍길동03 학부모님");
    expect(counterpartOf("학부모 상담")).toBe("학부모님");
    expect(counterpartOf("김민수 어머니 면담")).toBe("김민수 어머님");
    expect(counterpartOf("교무부장님 면담")).toBe("교무부장님");
    expect(counterpartOf("치과 예약")).toBe("예약한 곳");
    expect(counterpartOf("미팅")).toBe("상대");
    expect(notifyFollowUp("학부모 상담(홍길동03 학부모)")).toContain("홍길동03 학부모님과 잡은 약속입니다. 답 끝에 홍길동03 학부모님께 바뀐 시간을");
    expect(notifyFollowUp("미팅")).toContain("상대와 잡은 약속입니다. 답 끝에 상대에게");
    expect(notifyFollowUp("치과 예약", "cancel")).toContain("예약한 곳에게 취소된다는 것을");
  });
});

test("상담 제목에서 학생 이름", () => {
  expect(studentOf("학부모 상담(홍길동03 학부모)")).toBe("홍길동03");
  expect(studentOf("김민수 어머니 면담")).toBe("김민수");
  expect(studentOf("학부모 상담")).toBe("");
  expect(studentOf("교무부장님 면담")).toBe("");
});
