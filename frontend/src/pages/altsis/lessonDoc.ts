/** 따라 하기 강좌: documentation/learn의 장마다 문서 하나, 강의마다 조각 하나 */
import type { TStep } from "components/screenDemo/lessonPlay";
import { readGuideDoc, readLinks, TDocLink, TPicture, TSection } from "./guideSections";
import { TKey } from "./guideKeys";

/** 장의 순서와 키. 이름은 문서 이름이다(learn/open.md) */
export const CHAPTERS: { id: string; key: TKey }[] = [
  { id: "first", key: "alt" },
  { id: "open", key: "alt" },
  { id: "forms", key: "alt" },
  { id: "season", key: "alt" },
  { id: "class", key: "alt" },
  { id: "grade", key: "alt" },
  { id: "share", key: "shift" },
  { id: "files", key: "shift" },
  { id: "alter", key: "ctrl" },
  { id: "people", key: "alt" },
  { id: "safe", key: "alt" },
];

export const ROLES = ["teacher", "admin", "student", "parent"] as const;
export type TRole = (typeof ROLES)[number];
/** 보는 사람. 「모두」를 고르면 가리지 않는다 */
export type TWho = "all" | TRole;

/** 빠르게 시작하기: 그 역할이 처음에 꼭 할 것만 차례로 */
export const QUICK: Record<TRole, string[]> = {
  teacher: ["login", "push", "syllabus", "attendance", "board", "draft"],
  admin: ["school", "users", "term", "subjects", "link", "register", "activate"],
  student: ["login", "push", "enroll", "homework", "myreport"],
  parent: ["parentlogin", "push", "notices", "consent", "childreport"],
};

const ROLE_NAMES: Record<string, TRole> = { 관리자: "admin", 교사: "teacher", 학생: "student", 학부모: "parent", Admin: "admin", Teacher: "teacher", Student: "student", Parent: "parent" };
const readWho = (text = ""): TRole[] => {
  const roles = text.split(/\s*,\s*/).map((name) => ROLE_NAMES[name]).filter(Boolean);
  return roles.length ? roles : [...ROLES];
};

export type TLesson = {
  id: string;
  chapter: string;
  key: TKey;
  title: string;
  goal: string;
  who: TRole[];
  /** 장 안에서 함께 보일 묶음의 이름 */
  group: string;
  path: string[];
  /** 관리자 연수의 몇 번째 시간인가(숫자만) */
  training: string;
  steps: string[];
  /** 화면을 눌러 보는 강의면 걸음마다의 화면 */
  play: TStep[] | null;
  phone: boolean;
  still: { screen: string; caption: string } | null;
  /** 눌러 보는 화면이 없는 강의의 그림 */
  picture: TPicture | null;
  check: string;
  notes: string[];
  feature: TDocLink | null;
  doc: TDocLink | null;
};
export type TChapter = { id: string; key: TKey; title: string; intro: string; lessons: TLesson[] };

const PATH = /\s*›\s*/;
const NAMES = {
  who: ["누가", "Who"],
  group: ["묶음", "Group"],
  path: ["가는 길", "Where"],
  training: ["연수", "Training"],
  check: ["되면 맞아요", "Done when"],
  notes: ["알아 두기", "Good to know"],
  more: ["더 보기", "See also"],
};
const pick = <T>(from: Record<string, T>, names: string[]): T | undefined => names.map((name) => from[name]).find((value) => value !== undefined);

const readStep = ({ marks }: TSection["steps"][number]): TStep | null => {
  if (!marks.length) return null;
  const [screen, ...rest] = marks;
  const via = rest.find((mark) => mark.startsWith("via:"))?.slice(4).split(",");
  return { screen, press: rest.find((mark) => !mark.startsWith("via:")), via };
};

const readLesson = (section: TSection, chapter: string, key: TKey): TLesson => {
  const steps = section.steps.map(readStep);
  const play = steps.length && steps.every(Boolean) ? (steps as TStep[]) : null;
  const still = section.notes.map((note) => /^\S+\s+([a-z]+-\d+):\s*(.*)$/.exec(note)).find(Boolean);
  const links = readLinks(pick(section.label, NAMES.more));
  const path = pick(section.label, NAMES.path);
  return {
    id: section.marks[0],
    chapter,
    key,
    title: section.title,
    goal: section.intro,
    who: readWho(pick(section.label, NAMES.who)),
    group: pick(section.label, NAMES.group) || "",
    path: path ? path.split(PATH) : [],
    training: (pick(section.label, NAMES.training) || "").replace(/\D+$/, ""),
    steps: section.steps.map(({ text }) => text),
    play,
    phone: Boolean(play?.[0].screen.startsWith("m-")),
    still: still ? { screen: still[1], caption: still[2] } : null,
    picture: section.picture,
    check: pick(section.label, NAMES.check) || "",
    notes: pick(section.lists, NAMES.notes) || [],
    feature: links.find(({ path: to }) => to.includes("features/")) || null,
    doc: links.find(({ path: to }) => !to.includes("features/")) || null,
  };
};

export const readChapters = (docs: Record<string, string>): TChapter[] =>
  CHAPTERS.map(({ id, key }) => {
    const { title, intro, sections } = readGuideDoc(docs[`learn/${id}.md`]);
    return { id, key, title, intro, lessons: sections.map((section) => readLesson(section, id, key)) };
  });

/** 그 사람이 볼 강의 */
export const seenBy = (who: TWho) => (lesson: TLesson) => who === "all" || lesson.who.includes(who);
export const lessonsFor = (chapters: TChapter[], who: TWho): TLesson[] => chapters.flatMap(({ lessons }) => lessons).filter(seenBy(who));

export type TGroup = { name: string; lessons: TLesson[] };
/** 이어진 강의를 묶음 이름대로 모은다 */
export const groupsOf = (lessons: TLesson[]): TGroup[] =>
  lessons.reduce<TGroup[]>((groups, lesson) => {
    const last = groups[groups.length - 1];
    if (last?.name === lesson.group) last.lessons.push(lesson);
    else groups.push({ name: lesson.group, lessons: [lesson] });
    return groups;
  }, []);

/** 제목, 소개, 가는 길, 걸음에서 찾는다 */
export const findLessons = (lessons: TLesson[], query: string): TLesson[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return lessons.filter(({ title, goal, path, steps }) => {
    const text = [title, goal, ...path, ...steps].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
};
