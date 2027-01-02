/** 부모가 거른 줄만 넘기면(찾기 칸 밖의 필터 칩) 표도 그 줄만 보인다. */
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import Table from "./Table";

const boards = [
  { _id: "b1", name: "교무보드", syllabus: undefined },
  { _id: "b2", name: "생활 수학", syllabus: "s1" },
  { _id: "b3", name: "가정통신문", syllabus: undefined },
];

const Page = ({ search }: { search?: boolean }) => {
  const [only, setOnly] = useState(false);
  const [keyword, setKeyword] = useState("");
  const rows = boards.filter((board) => !only || board.syllabus);
  return (
    <>
      <button onClick={() => setOnly((prev) => !prev)}>수업</button>
      <Table
        type="object-array"
        control
        {...(search ? { searchValue: keyword, onSearchChange: setKeyword } : {})}
        data={rows.map((row) => ({ ...row }))}
        header={[{ text: "이름", key: "name", type: "text" }]}
      />
    </>
  );
};
const names = () => screen.queryAllByText(/교무보드|생활 수학|가정통신문/).map((one) => one.textContent);

test.each([true, false])("필터를 켜고 끄면 줄이 따라 바뀐다 (찾기를 부모가 가짐: %s)", (search) => {
  render(<Page search={search} />);
  expect(names()).toHaveLength(3);
  fireEvent.click(screen.getByText("수업"));
  expect(names()).toEqual(["생활 수학"]);
  fireEvent.click(screen.getByText("수업"));
  expect(names()).toHaveLength(3);
});
