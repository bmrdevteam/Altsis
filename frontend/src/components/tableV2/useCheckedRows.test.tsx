/** 표의 체크와 화면이 들고 있는 고른 사람이 늘 같은지, 진짜 표로 본다. */
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import Table from "./Table";
import useCheckedRows from "./useCheckedRows";

const PEOPLE = ["가온", "나래", "다솜"].map((userName) => ({ _id: userName, userName }));

const Screen = () => {
  const [people, setPeople] = useState(PEOPLE);
  const [, redraw] = useState(0);
  const { withChecks, onChange, pickedOf, clear } = useCheckedRows();
  return (
    <>
      <output>{pickedOf(people).map(({ userName }) => userName).join(",")}</output>
      <button onClick={() => redraw((n) => n + 1)}>창 여닫기</button>
      <button onClick={() => setPeople(people.slice(1))}>첫 사람 삭제</button>
      <button onClick={clear}>비우기</button>
      <Table
        type="object-array"
        data={withChecks(people).map((one) => ({ ...one }))}
        onChange={onChange}
        header={[
          { text: "", key: "checkbox", type: "checkbox" },
          { text: "이름", key: "userName", type: "text" },
        ]}
      />
    </>
  );
};
const cellOf = (name: string) => screen.getByRole("cell", { name }).closest("tr")!.querySelector("td") as HTMLElement;
const isChecked = (name: string) => cellOf(name).innerHTML !== cellOf("다솜").innerHTML;
const check = (name: string) => fireEvent.click(cellOf(name).firstElementChild ?? cellOf(name));
const picked = () => screen.getByRole("status").textContent;

test("다시 그려도 체크가 남고, 지우거나 비우면 고른 것도 함께 빠진다", () => {
  render(<Screen />);
  check("가온");
  check("나래");
  expect([picked(), isChecked("가온"), isChecked("나래")]).toEqual(["가온,나래", true, true]);
  fireEvent.click(screen.getByText("창 여닫기"));
  expect([picked(), isChecked("가온"), isChecked("나래")]).toEqual(["가온,나래", true, true]);
  fireEvent.click(screen.getByText("첫 사람 삭제"));
  expect([picked(), isChecked("나래")]).toEqual(["나래", true]);
  fireEvent.click(screen.getByText("비우기"));
  expect([picked(), isChecked("나래")]).toEqual(["", false]);
});
