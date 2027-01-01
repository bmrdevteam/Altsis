/** 학생으로 등록된 학기의 학교 관리자: 내 기록과 관리하는 기록이 같은 이름으로 나란히 보이지 않는다. */
import { SidebarData } from "./SidebarData";

let mockManager: boolean;
let mockForms: object[];
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { auth: "member", schools: [{ school: "s1", schoolAuth: mockManager ? "manager" : "member" }] },
    currentSchool: { _id: "s1", formArchive: mockForms },
    currentRegistration: { role: "student" },
  }),
}));

const form = (label: string, authStudent: string, authManager: string) => ({ label, authStudent, authManager });
const records = () =>
  SidebarData("member")
    .filter((link: { title: string }) => /archive/i.test(link.title))
    .map((link: { name: string; path: string }) => [link.name, link.path]);

beforeEach(() => {
  mockManager = true;
  mockForms = [form("출결", "view", "viewAndEdit")];
});

test("둘이 함께 보이면 학생 쪽은 「내 기록」", () => {
  expect(records()).toEqual([["내 기록", "/myArchive"], ["기록", "/archive"]]);
});

test("하나만 보이면 그대로 「기록」", () => {
  mockManager = false;
  expect(records()).toEqual([["기록", "/myArchive"]]);
  mockManager = true;
  mockForms = [form("출결", "undefined", "viewAndEdit")];
  expect(records()).toEqual([["기록", "/archive"]]);
});
