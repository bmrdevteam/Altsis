import { fireEvent, render, screen } from "@testing-library/react";
import ParsedDataText from "./ParsedDataText";

const mockUrl = jest.fn();
jest.mock("hooks/useDocIssueAPI", () => ({ __esModule: true, default: () => ({ RDocIssueFileUrl: mockUrl }) }));
beforeEach(() => mockUrl.mockReset().mockResolvedValue("https://files/sign.png"));

const data = (path: string) => ({ tag: "DATA", location: `s//${path}` });

it("기록과 발급 정보를 글과 함께 그린다", () => {
  const dbData = { s: { archive: { 인적사항: { 이름: "김별" } }, issue: { no: "2024-206" } } };
  const { container } = render(<ParsedDataText dataText={["제 ", data("issue//no"), " 호 ", data("archive//인적사항//이름")]} dbData={dbData} />);
  expect(container.textContent).toBe("제 2024-206 호 김별");
});

it("반복하는 줄 안에서도 발급 정보는 문서의 값이다", () => {
  const { container } = render(
    <ParsedDataText dataText={[data("archive//성적//과목"), "/", data("issue//no")]} dbData={{ s: { issue: { no: "7" } } }} repeatRow={{ 과목: "국어", no: "줄" }} />
  );
  expect(container.textContent).toBe("국어/7");
});

it("학생 정보도 반복하는 줄 안에서 문서의 값이다", () => {
  const { container } = render(
    <ParsedDataText dataText={[data("student//name"), "/", data("evaluation//과목")]} dbData={{ s: { student: { name: "김별" } } }} repeatRow={{ 과목: "국어", name: "줄" }} />
  );
  expect(container.textContent).toBe("김별/국어");
});

it("서명은 발급본의 사본을 읽고, 못 읽으면 글로 알린다", async () => {
  const dbData = { s: { issueId: "i1", issue: { sign: { 직인: { key: "k1", originalName: "직인", height: 27 } } } } };
  render(<ParsedDataText dataText={["학교장", data("issue//sign//직인")]} dbData={dbData} />);
  const image = await screen.findByRole("img", { name: "서명: 직인" });
  expect(mockUrl).toHaveBeenCalledWith("i1", "k1");
  expect(image).toHaveStyle({ height: "27mm" });
  // 좁은 칸에서 서명만 다음 줄로 밀리지 않게 앞 글자와 묶는다
  expect(document.body.textContent).toBe("학교장");
  expect(image.closest(".keep")).toHaveTextContent(/^장$/);
  fireEvent.error(image);
  expect(screen.getByRole("alert")).toHaveTextContent("서명을 불러오지 못했습니다: 직인");
});
