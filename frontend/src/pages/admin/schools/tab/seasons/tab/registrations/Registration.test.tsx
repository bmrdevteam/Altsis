/** 저장 뒤 목록을 다시 읽어도 찾은 말과 정렬이 그대로이고, 읽는 동안 줄이 사라지지 않는다. */
import "i18n";
import { act, fireEvent, render, screen } from "@testing-library/react";
import Registration from "./Registration";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ RegistrationAPI: {} }), ALERT_ERROR: jest.fn() }));
jest.mock("./tab/Register2", () => () => null);
jest.mock("./tab/EditBulk", () => () => null);
jest.mock("./tab/RegisterCopy", () => () => null);
jest.mock("./tab/Edit", () => ({ setIsLoading }: any) => <button onClick={() => setIsLoading(true)}>저장</button>);

const person = (n: number, userName: string) => ({ _id: `r${n}`, user: `u${n}`, userId: `id${n}`, userName, role: "student", grade: "10" });
const names = () => screen.queryAllByText(/^(김하나|김두리|이세나|김다솜)$/).map((one) => one.textContent);

test("찾고 정렬한 채로 저장하면 읽는 동안에도, 줄이 늘어난 뒤에도 그대로다", async () => {
  const seasonData: any = { _id: "s1", registrations: [person(1, "김하나"), person(2, "김두리"), person(3, "이세나")] };
  let finish = () => {};
  const reload = () =>
    new Promise<void>((resolve) => {
      finish = () => {
        seasonData.registrations = [...seasonData.registrations, person(4, "김다솜")];
        resolve();
      };
    });
  render(<Registration seasonData={seasonData} updateSeasonDataRegistrations={reload} />);
  fireEvent.change(screen.getByPlaceholderText("검색"), { target: { value: "김" } });
  fireEvent.click(screen.getByRole("button", { name: "이름" }));
  expect(names()).toEqual(["김두리", "김하나"]);

  fireEvent.click(screen.getAllByRole("button", { name: /수정/ }).slice(-1)[0]);
  fireEvent.click(screen.getByText("저장"));
  expect(names()).toEqual(["김두리", "김하나"]);

  await act(async () => finish());
  expect(screen.getByPlaceholderText("검색")).toHaveValue("김");
  expect(names()).toEqual(["김다솜", "김두리", "김하나"]);
});
