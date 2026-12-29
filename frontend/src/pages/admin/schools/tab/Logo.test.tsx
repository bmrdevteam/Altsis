import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { TSchool } from "types/schools";
import { logoImage } from "utils/logoImage";
import Logo from "./Logo";

const mockUpload = jest.fn();
const mockRemove = jest.fn();
const mockPatch = jest.fn();
const mockSetUser = jest.fn();
const mockUser = { schools: [{ school: "s1" }, { school: "s2", logo: "other.png" }] };
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn() }));
jest.mock("hooks/useSchoolLogoAPI", () => ({
  __esModule: true,
  default: () => ({ USchoolLogo: mockUpload, DSchoolLogo: mockRemove }),
}));
jest.mock("utils/logoImage", () => ({ LOGO_TYPES: ["image/png"], logoImage: jest.fn() }));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentSchool: { _id: "s1" },
    patchCurrentSchool: mockPatch,
    currentUser: mockUser,
    setCurrentUser: mockSetUser,
  }),
}));

const Page = ({ logo }: { logo?: string }) => {
  const [data, setData] = useState({ _id: "s1", schoolId: "moon", schoolName: "달빛고등학교", logo } as TSchool);
  return <Logo schoolData={data} setSchoolData={setData as never} />;
};
const file = new File(["x"], "logo.png", { type: "image/png" });
const pick = () => fireEvent.change(document.querySelector("input[type=file]") as HTMLInputElement, { target: { files: [file] } });

beforeEach(() => {
  [mockUpload, mockRemove, mockPatch, mockSetUser].forEach((mock) => mock.mockReset());
  (logoImage as jest.Mock).mockReset().mockResolvedValue(new Blob(["small"]));
  window.alert = jest.fn();
});

test("올리면 이 화면과 왼쪽 메뉴, 학교 목록이 함께 바뀐다", async () => {
  mockUpload.mockResolvedValue("new.png");
  const { container } = render(<Page />);
  expect(screen.queryByRole("button", { name: "지우기" })).toBeNull();
  pick();
  await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe("new.png"));
  expect(mockPatch).toHaveBeenCalledWith({ logo: "new.png" });
  expect(mockSetUser).toHaveBeenCalledWith({
    schools: [{ school: "s1", logo: "new.png" }, { school: "s2", logo: "other.png" }],
  });
});

test("열 수 없는 그림이면 올리지 않고 알린다", async () => {
  (logoImage as jest.Mock).mockRejectedValue(new Error("LOGO_TYPE"));
  render(<Page />);
  pick();
  await waitFor(() => expect(window.alert).toHaveBeenCalled());
  expect(mockUpload).not.toHaveBeenCalled();
});

test("지우면 이름 두 글자로 돌아간다", async () => {
  mockRemove.mockResolvedValue(undefined);
  const { container } = render(<Page logo="old.png" />);
  fireEvent.click(screen.getByRole("button", { name: "지우기" }));
  await waitFor(() => expect(container.querySelector("img")).toBeNull());
  expect(mockRemove).toHaveBeenCalledWith({ params: { _id: "s1" } });
  expect(mockPatch).toHaveBeenCalledWith({ logo: undefined });
});
