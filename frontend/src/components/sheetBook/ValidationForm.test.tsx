import { fireEvent, render, screen } from "@testing-library/react";
import PrintForm from "./PrintForm";
import ValidationForm, { fieldsOf, isTooLong, ruleOf } from "./ValidationForm";

test("적은 것을 엑셀의 제한으로 바꾸고, 다시 열면 적은 그대로다", () => {
  const cases = [
    [{ kind: "list", first: "축구\n 배구 \n축구", second: "" }, { type: "list", formula1: "축구,배구" }],
    [{ kind: "cells", first: "3학년 명단!A2:A30", second: "" }, { type: "list", formula1: "='3학년 명단'!$A$2:$A$30" }],
    [{ kind: "number", first: "1,000", second: "6" }, { type: "decimal", operator: "between", formula1: "6", formula2: "1000" }],
    [{ kind: "date", first: "2026-03-02", second: "" }, { type: "date", operator: "greaterThanOrEqual", formula1: "46083" }],
    [{ kind: "length", first: "", second: "20" }, { type: "textLength", operator: "lessThanOrEqual", formula1: "20" }],
  ] as const;
  for (const [fields, rule] of cases) {
    expect(ruleOf(fields)).toEqual(rule);
    expect(ruleOf(fieldsOf(rule))).toEqual(rule);
  }
  expect(fieldsOf(cases[1][1]).first).toBe("3학년 명단!A2:A30");
  expect(fieldsOf(cases[3][1]).first).toBe("2026-03-02");
});

test("모자라거나 엑셀이 받지 못하는 것은 걸지 않는다", () => {
  expect(ruleOf({ kind: "list", first: " \n", second: "" })).toBeNull();
  expect(ruleOf({ kind: "cells", first: "명단", second: "" })).toBeNull();
  expect(ruleOf({ kind: "number", first: "많이", second: "" })).toBeNull();
  const long = { kind: "list", first: Array.from({ length: 80 }, (_, n) => `학생${n}`).join("\n"), second: "" } as const;
  expect(isTooLong(long)).toBe(true);
  expect(ruleOf(long)).toBeNull();
});

test("걸린 제한을 보여 주고 고치거나 푼다", () => {
  const onPick = jest.fn();
  render(<ValidationForm rule={{ uid: "a", ranges: [], type: "list", formula1: "축구,배구" }} onPick={onPick} />);
  const list = screen.getByRole("textbox", { name: "목록에서 고르기" });
  expect(list).toHaveValue("축구\n배구");
  fireEvent.change(list, { target: { value: "축구\n농구" } });
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  expect(onPick).toHaveBeenLastCalledWith({ type: "list", formula1: "축구,농구" });
  fireEvent.click(screen.getByRole("button", { name: "제한 풀기" }));
  expect(onPick).toHaveBeenLastCalledWith(null);
});

test("인쇄 모양은 바꾼 것만 알리고, 칸 선은 정하기 전에는 눈금선을 따른다", () => {
  const onChange = jest.fn();
  render(<PrintForm print={{ head: 2 }} gridlines onChange={onChange} />);
  expect(screen.getByLabelText("쪽마다 되풀이")).toHaveValue("2");
  expect(screen.getByLabelText("칸 선")).toBeChecked();
  fireEvent.click(screen.getByLabelText("칸 선"));
  expect(onChange).toHaveBeenLastCalledWith({ lines: false });
  fireEvent.change(screen.getByLabelText("종이 방향"), { target: { value: "landscape" } });
  expect(onChange).toHaveBeenLastCalledWith({ landscape: true });
});
