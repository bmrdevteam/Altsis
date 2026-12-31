import { fireEvent, render, screen } from "@testing-library/react";
import LiveLine from "./LiveLine";
import ThinkingLine from "./ThinkingLine";

const DAY = "하루 정리: 오늘 수업 2개";
const TODO = "내 할 일: 결재 1건 · 수업 평가 6건";
const items = () => screen.queryAllByRole("listitem");

describe("한 일의 목록", () => {
  it("일하는 동안에는 지금 하는 일 한 줄이고, 누르면 이름과 결과가 나뉜 목록이 펼쳐진다", () => {
    render(<LiveLine steps={["요청을 살펴보는 중…", DAY, "빠진 확인 하는 중…"]} since={0} />);
    expect(items()).toHaveLength(0);
    const line = screen.getByRole("button", { name: "빠진 확인 하는 중…" });
    fireEvent.click(line);
    expect(line).toHaveAttribute("aria-expanded", "true");
    expect(items()).toHaveLength(3);
    // 끝난 단계에는 「…」이 남지 않는다
    expect(items()[0]).toHaveTextContent(/^요청을 살펴보는 중$/);
    expect(screen.getByText("하루 정리")).toBeInTheDocument();
    expect(screen.getByText("오늘 수업 2개")).toBeInTheDocument();
    expect(items()[2]).toHaveTextContent(/^빠진 확인 하는 중…$/);
  });

  it("끝난 답은 결과를 낸 단계의 이름 한 줄이고, 누르면 목록이 열린다", () => {
    render(<ThinkingLine steps={[DAY, TODO]} />);
    expect(items()).toHaveLength(0);
    const line = screen.getByRole("button");
    expect(line).toHaveTextContent("하루 정리, 내 할 일");
    fireEvent.click(line);
    expect(items()).toHaveLength(2);
    expect(screen.getByText("결재 1건 · 수업 평가 6건")).toBeInTheDocument();
  });

  it("실패한 단계는 체크가 아니라 가위표다", () => {
    render(<ThinkingLine steps={[DAY, "내 할 일 실패"]} />);
    fireEvent.click(screen.getByRole("button"));
    // eslint-disable-next-line testing-library/no-node-access -- 표시는 읽어 주지 않는 그림이다
    const marks = items().map((el) => el.querySelector("[aria-hidden]")?.className);
    expect(marks[0]).not.toContain("failed");
    expect(marks[1]).toContain("failed");
  });

  it("결과를 낸 단계가 없으면 몇 단계인지만 말한다", () => {
    render(<ThinkingLine steps={["문서를 쓰는 중...", "다듬는 중..."]} />);
    expect(screen.getByRole("button")).toHaveTextContent(/^생각 과정 2단계$/);
  });
});
