import { holdsBack, writeAskRefusal } from "../rules/writeAsk.js";
import { wrongTripCosts } from "../../core/askedCounts.js";

const schedule = "지난해 중학교 1학기 일정이야. 날짜는 그대로 두고 2027년 표로 바꿔 줘. 요일을 맞추고, 주말이 되는 게 있으면 알려 줘.\n개학 2026년 3월 2일(월)\n학부모 총회 3월 18일(수)\n체육대회 5월 15일(금)";
const setting = { setting: "calendar.visibleDays", value: "월~금" };

test("준 일정을 고쳐 달라는 말에는 화면 설정 카드를 만들지 않는다", () => {
  expect(writeAskRefusal({ name: "change_setting", notFor: [] }, schedule, setting)?.error).toBe("NOT_ASKED");
  expect(writeAskRefusal({ name: "change_setting", notFor: [] }, "설정 세 가지 바꿔 줘\n1. 채팅 끄기\n2. 댓글 끄기\n3. 주말 숨기기", setting)).toBeNull();
  expect(writeAskRefusal({ name: "create_calendar_event", notFor: [] }, schedule, {})).toBeNull();
});

test("하지 말라는 말이 함께 있을 때만 서로 맞지 않는 요청이다", () => {
  expect(holdsBack(schedule)).toBe(false);
  expect(holdsBack("내일 3시에 협의회 일정 잡아줘. 아무것도 바꾸지 마.")).toBe(true);
  expect(holdsBack("Book it for 3pm. Do not change anything.")).toBe(true);
});

test("왕복 열차비와 여러 밤 숙박비를 한 번 값으로 적으면 알린다", () => {
  const request = "2박 3일, 열차 편도 38,600원 왕복, 숙박 하룻밤 70,000원, 밥값 하루 25,000원씩 사흘.";
  expect(wrongTripCosts({ request, after: "| 열차 왕복 | 38,600원 |\n| 숙박(1박) | 70,000원 |" })).toHaveLength(2);
  expect(wrongTripCosts({ request, after: "| 열차 왕복 | 38,600원 × 2 | 77,200원 |\n| 숙박(2박) | 70,000원 | 140,000 |" })).toEqual([]);
});
