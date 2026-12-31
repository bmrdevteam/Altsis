import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "i18n";
import useEditorStore from "../store/useEditorStore";
import SaveConflictPopup from "./SaveConflictPopup";

const mockNavigate = jest.fn();
const mockForms = { UForm: jest.fn(), CCopyForm: jest.fn() };
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => mockNavigate }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ FormAPI: mockForms }), ALERT_ERROR: jest.fn() }));

const conflict = { contentTag: "남의 것", userName: "김하늘", savedAt: new Date().toISOString() };
const open = (more: object = {}) => {
  useEditorStore.setState({ formId: "f", title: "성적표", blocks: [], isSaving: false, isModalOpen: false, saveConflict: { ...conflict, ...more } });
  return render(<SaveConflictPopup />);
};
beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage("ko");
  });
});

test("겹치지 않았으면 아무것도 뜨지 않는다", () => {
  useEditorStore.setState({ saveConflict: null });
  expect(render(<SaveConflictPopup />).container).toBeEmptyDOMElement();
});

test("먼저 저장한 사람과 때를 보이고, 취소하면 닫힌다", () => {
  const { container } = open();
  expect(screen.getByText("김하늘 님이 먼저 저장했어요")).toBeInTheDocument();
  expect(container.textContent).toMatch(/\d\d:\d\d/);
  expect(useEditorStore.getState().isModalOpen).toBe(true);
  fireEvent.click(screen.getByText("취소"));
  expect(container).toBeEmptyDOMElement();
  expect(useEditorStore.getState().isModalOpen).toBe(false);
  expect(mockForms.UForm).not.toHaveBeenCalled();
});

test("덮어쓰기", async () => {
  mockForms.UForm.mockResolvedValue({ form: { contentTag: "새 것" } });
  const { container } = open();
  fireEvent.click(screen.getByText("덮어쓰기"));
  await waitFor(() => expect(mockForms.UForm).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(container).toBeEmptyDOMElement());
});

test("사본으로 저장하면 사본을 연다", async () => {
  mockForms.CCopyForm.mockResolvedValue({ form: { _id: "copy" } });
  open();
  fireEvent.click(screen.getByText("사본으로 저장"));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/admin/forms/copy"));
});

test("영어 화면에는 한글이 없다", async () => {
  await i18n.changeLanguage("en");
  const { container } = open({ userName: undefined });
  expect(container.textContent).toContain("Someone else saved first");
  expect(container.textContent).not.toMatch(/[가-힣]/);
});
