/** 따라 하기 강좌: documentation/learn의 장마다 문서 하나, 강의마다 조각 하나 */
import type { TStep } from "components/screenDemo/lessonPlay";
import { readGuideDoc, readLinks, TDocLink, TSection } from "./guideSections";
import { TKey } from "./guideKeys";

/** 장의 순서와 키. 이름은 문서 이름이다(learn/open.md) */
export const CHAPTERS: { id: string; key: TKey }[] = [
  { id: "open", key: "alt" },
  { id: "forms", key: "alt" },
  { id: "season", key: "alt" },
  { id: "class", key: "alt" },
  { id: "share", key: "shift" },
  { id: "alter", key: "ctrl" },
];

export type TWho = "all" | "admin" | "teacher" | "student";
const WHO: Record<string, TWho> = { 모두: "all", 관리자: "admin", 교사: "teacher", 학생: "student", Everyone: "all", Admin: "admin", Teacher: "teacher", Student: "student" };

export type TLesson = {
  id: string;
  chapter: string;
  key: TKey;
  title: string;
  goal: string;
  who: TWho;
  path: string[];
  /** 관리자 연수의 몇 번째 시간인가(숫자만) */
  training: string;
  steps: string[];
  /** 화면을 눌러 보는 강의면 걸음마다의 화면 */
  play: TStep[] | null;
  phone: boolean;
  still: { screen: string; caption: string } | null;
  check: string;
  notes: string[];
  feature: TDocLink | null;
  doc: TDocLink | null;
};
export type TChapter = { id: string; key: TKey; title: string; intro: string; lessons: TLesson[] };

const PATH = /\s*›\s*/;
const NAMES = {
  who: ["누가", "Who"],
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
    who: WHO[pick(section.label, NAMES.who) || ""] || "all",
    path: path ? path.split(PATH) : [],
    training: (pick(section.label, NAMES.training) || "").replace(/\D+$/, ""),
    steps: section.steps.map(({ text }) => text),
    play,
    phone: Boolean(play?.[0].screen.startsWith("m-")),
    still: still ? { screen: still[1], caption: still[2] } : null,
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

/** 그 사람이 볼 강의. 「모두」의 강의는 누구에게나 보인다 */
export const lessonsFor = (chapters: TChapter[], who: TWho): TLesson[] =>
  chapters.flatMap(({ lessons }) => lessons).filter((lesson) => who === "all" || lesson.who === "all" || lesson.who === who);
