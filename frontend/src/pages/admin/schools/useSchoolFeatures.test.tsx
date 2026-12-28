/** 학교의 기능 스위치: 누른 칸만 저장하고, 아카데미에서 끈 기능은 켤 수 없다. 주소 이름은 그대로다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import i18n from "i18n";
import FeatureSwitches from "components/featureSwitches/FeatureSwitches";
import { TSchool } from "types/schools";
import SchoolFeatureToggle from "./tab/FeatureSettings";
import { SCHOOL_TAB_HASH } from "./schoolTabs";
import useSchoolFeatures from "./useSchoolFeatures";

const mockSave = jest.fn();
const mockPatch = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ SchoolAPI: { USchoolFeatureFlags: mockSave } }),
  ALERT_ERROR: jest.fn(),
}));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentSchool: { _id: "s1" }, patchCurrentSchool: mockPatch }),
}));

const SCHOOL = { _id: "s1", chatEnabled: true, boardEnabled: true, aiEnabled: true, goalsEnabled: false, links: [] };
const useSchool = (more: object) => useState<TSchool | undefined>({ ...SCHOOL, ...more } as unknown as TSchool);
const Switches = ({ more = {} }: { more?: object }) => {
  const [schoolData, setSchoolData] = useSchool(more);
  const { chat, parents } = useSchoolFeatures({ schoolData: schoolData!, setSchoolData });
  return <FeatureSwitches features={[chat, parents]} />;
};
const Gate = ({ more = {} }: { more?: object }) => {
  const [schoolData, setSchoolData] = useSchool(more);
  return (
    <SchoolFeatureToggle feature="board" schoolData={schoolData!} setSchoolData={setSchoolData}>
      <p>board settings</p>
    </SchoolFeatureToggle>
  );
};

const flags = { chatEnabled: true, boardEnabled: true, aiEnabled: true, goalsEnabled: false, parentCoursesEnabled: true };
beforeEach(() => {
  mockSave.mockReset().mockImplementation(async ({ data }) => ({ features: { ...flags, ...data } }));
  mockPatch.mockReset();
});

test("누른 칸만 저장하고, 들고 있는 현재 학교도 바꾼다", async () => {
  render(<Switches />);
  const parents = screen.getByLabelText(i18n.t("admin:schools.parentCourses")) as HTMLInputElement;
  await act(async () => void fireEvent.click(parents));
  expect(mockSave).toHaveBeenCalledWith({ params: { _id: "s1" }, data: { parentCoursesEnabled: false } });
  expect(parents.checked).toBe(false);
  expect(mockPatch).toHaveBeenCalledWith(expect.objectContaining({ parentAccess: { courses: false }, chatEnabled: true }));
});

test("아카데미에서 끈 기능은 꺼져 보이고 켤 수 없다", () => {
  render(<Switches more={{ academyFeatures: { chatEnabled: false } }} />);
  const chat = screen.getByLabelText(i18n.t("admin:schools.tab.chat")) as HTMLInputElement;
  expect(chat.checked).toBe(false);
  expect(chat.disabled).toBe(true);
  expect(screen.getByText(i18n.t("admin:schools.feature.offByAcademy"))).toBeTruthy();
});

test("꺼진 기능의 설정은 감춘다", async () => {
  render(<Gate />);
  expect(screen.getByText("board settings")).toBeTruthy();
  await act(async () => void fireEvent.click(screen.getByLabelText(i18n.t("admin:schools.tab.boards"))));
  expect(screen.queryByText("board settings")).toBeNull();
});

test("서버(Alter)와 목표 화면이 링크에 쓰는 주소 이름은 바뀌지 않는다", () => {
  expect(SCHOOL_TAB_HASH).toMatchObject({
    seasons: "학기",
    records: "기록",
    users: "사용자",
    links: "링크",
    goals: "목표",
    dashboard: "대시보드",
    ai: "AI",
    boards: "보드",
  });
});
