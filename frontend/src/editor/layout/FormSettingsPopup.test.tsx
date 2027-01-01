import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import useEditorStore from "../store/useEditorStore";
import FormSettingsPopup from "./FormSettingsPopup";

const mockNavigate = jest.fn();
const mockForms = { RForm: jest.fn(), CCopyForm: jest.fn() };
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => mockNavigate }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: { school: "s" } }) }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ FormAPI: mockForms, UserAPI: {} }), ALERT_ERROR: jest.fn() }));

test("복사하면 아직 저장하지 않은 글도 사본에 담는다", async () => {
  mockForms.RForm.mockResolvedValue({ form: {} });
  mockForms.CCopyForm.mockResolvedValue({ form: { _id: "copy" } });
  jest.spyOn(window, "alert").mockImplementation(() => {});
  const blocks = [{ id: "p", type: "paragraph" as const, data: { text: "저장 안 한 글" } }];
  useEditorStore.setState({ formId: "f", title: " 성적표 ", formType: "other", blocks, isDirty: true });
  render(<FormSettingsPopup setState={() => {}} />);
  fireEvent.click(screen.getByText("복사"));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/admin/forms#전체"));
  expect(mockForms.CCopyForm).toHaveBeenCalledWith({ params: { _id: "f" }, data: { title: "성적표", data: blocks } });
});

test("출력 양식을 복사하면 출력 탭으로 돌아간다", async () => {
  mockNavigate.mockClear();
  mockForms.RForm.mockResolvedValue({ form: {} });
  mockForms.CCopyForm.mockResolvedValue({ form: { _id: "copy" } });
  jest.spyOn(window, "alert").mockImplementation(() => {});
  useEditorStore.setState({ formId: "f", title: "성적표", formType: "print", blocks: [], isDirty: false });
  render(<FormSettingsPopup setState={() => {}} />);
  fireEvent.click(screen.getByText("복사"));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/admin/forms#출력"));
});
