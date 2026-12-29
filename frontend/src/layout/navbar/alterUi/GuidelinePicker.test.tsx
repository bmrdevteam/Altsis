import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import GuidelinePicker from "./GuidelinePicker";
import PrepSection, { PrepRows } from "./PrepSection";

const ITEMS = [
  { _id: "a", title: "가정통신문 쓰기", content: "인사말은 두 줄 안으로" },
  { _id: "b", title: "학습 자료", content: "" },
];

const Pick = ({ items = ITEMS, loading = false }) => {
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <GuidelinePicker
      items={items as never}
      selectedIds={picked}
      expandedId={open}
      loading={loading}
      emptyText="고를 지침이 없습니다."
      expandKeyPrefix="g-"
      onToggleChecked={(id) => setPicked((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id]))}
      onToggleExpanded={(key) => setOpen((now) => (now === key ? null : key))}
    />
  );
};

describe("지침 고르기", () => {
  it("이름을 누르면 고르고, 화살표를 누르면 내용만 열린다", () => {
    render(<Pick />);
    fireEvent.click(screen.getByText("가정통신문 쓰기"));
    expect(screen.getByRole("checkbox", { name: "가정통신문 쓰기" })).toBeChecked();
    expect(screen.queryByText("인사말은 두 줄 안으로")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "가정통신문 쓰기 내용" }));
    expect(screen.getByRole("region", { name: "가정통신문 쓰기" })).toHaveTextContent("인사말은 두 줄 안으로");
    expect(screen.getByRole("checkbox", { name: "가정통신문 쓰기" })).toBeChecked();
    // 내용이 없는 지침에는 화살표가 없다
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("고를 것이 없으면 그 까닭을 적는다", () => {
    render(<Pick items={[]} />);
    expect(screen.getByText("고를 지침이 없습니다.")).toBeInTheDocument();
  });
});

describe("설정 줄의 설명", () => {
  it("설명은 단추를 눌렀을 때만 줄 안에 보인다", () => {
    render(
      <PrepRows>
        <PrepSection label="지침" hint="이번 문서에 쓸 지침">
          <Pick />
        </PrepSection>
      </PrepRows>
    );
    fireEvent.click(screen.getByRole("button", { name: /^지침/ }));
    expect(screen.queryByText("이번 문서에 쓸 지침")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "설명 보기" }));
    expect(screen.getByText("이번 문서에 쓸 지침")).toBeInTheDocument();
  });
});
