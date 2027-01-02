import { toCourseCard } from "./courseCard";

const slot = (key: string, type: any = "text") => toCourseCard({ text: key, key, type });

it("수업 카드: 이름·고를 때 보는 것·단추만 놓인다", () => {
  expect(slot("classTitle").card).toBe("title");
  ["교과", "timeText", "classroom", "point", "count_limit", "mentorText"].forEach((key) => expect(slot(key).card).toBe("sub"));
  ["tableRowIndex", "userName", "evaluationTodo"].forEach((key) => expect(slot(key).card).toBeUndefined());
  expect(slot("enrollType", "status").card).toBe("badge");
  expect(slot("cancel", "button").card).toBe("action");
});

it("머리글이 없는 카드에서도 학점과 수강 인원을 알아본다. 빈 값은 적지 않는다", () => {
  expect(slot("point").cardText?.({ point: 0 })).toBe("0학점");
  expect(slot("point").cardText?.({})).toBe("");
  expect(slot("count_limit").cardText?.({ count_limit: "3/20" })).toBe("수강 3/20");
});
