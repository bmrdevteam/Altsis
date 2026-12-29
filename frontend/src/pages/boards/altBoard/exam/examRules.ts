import { TAltForm, TAltFormField } from "types/altForm";
import { TQuizExamSettings } from "types/quizExam";

export const EXAM_MAX_MINUTES = 600;

export const defaultExamSettings = (): TQuizExamSettings => ({
  enabled: false,
  minutes: 40,
  shuffleQuestions: false,
  shuffleOptions: false,
  oneByOne: true,
  logLeave: true,
  blockCopy: true,
  alterOff: true,
});

/** 켜진 시험 설정. 시험이 아니면 null(서버 services/quizExamRules.js examOf와 같은 뜻) */
export const examOf = (form?: Pick<TAltForm, "settings"> | null): TQuizExamSettings | null => {
  const exam = form?.settings.quizMode ? form.settings.quizSettings?.exam : undefined;
  return exam?.enabled ? exam : null;
};

/** 남은 시간이 이만큼이면 시계를 붉게: 5분. 짧은 시험은 시험 시간의 5분의 1(5분짜리가 처음부터 붉지 않게) */
export const examHurryMs = (minutes: number) => Math.min(5, minutes ? minutes / 5 : 5) * 60 * 1000;

/** 씨앗이 같으면 언제나 같은 수를 차례로 내는 난수(mulberry32) */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffled = <T,>(list: T[], next: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const textSeed = (text: string) => Array.from(text).reduce((sum, ch) => (Math.imul(sum, 31) + (ch.codePointAt(0) || 0)) | 0, 7);

/**
 * 이 사람에게 보일 문항 순서. 씨앗은 서버가 응시마다 정해 새로고침하거나 다른 기기로 열어도 같다.
 * - 안내 글은 제자리에 두고 그 사이의 문항끼리만 섞는다(「다음 글을 읽고 답하세요」가 딴 문항에 붙지 않게).
 * - 조건으로 나오는 문항은 바로 앞 문항에 붙어 다닌다.
 */
export const examFields = (fields: TAltFormField[], exam: Pick<TQuizExamSettings, "shuffleQuestions" | "shuffleOptions">, seed: number) => {
  const next = seeded(seed);
  const out: TAltFormField[] = [];
  let groups: TAltFormField[][] = [];
  const flush = () => {
    out.push(...(exam.shuffleQuestions ? shuffled(groups, next) : groups).flat());
    groups = [];
  };
  for (const field of fields) {
    if (field.type === "content") {
      flush();
      out.push(field);
    } else if (field.displayCondition?.enabled && groups.length) groups[groups.length - 1].push(field);
    else groups.push([field]);
  }
  flush();
  if (!exam.shuffleOptions) return out;
  return out.map((field) => (field.options && field.options.length > 1 ? { ...field, options: shuffled(field.options, seeded(seed ^ textSeed(field._id))) } : field));
};

export type TExamPage = {
  question: TAltFormField;
  /** 이 문항 바로 앞의 안내 글 */
  intro: TAltFormField[];
  /** 앞 문항에서 이미 보인 안내 글. 다음 안내 글이 나올 때까지는 이 문항도 그 글의 것이다 */
  above: TAltFormField[];
  /** 마지막 문항 뒤의 안내 글 */
  after: TAltFormField[];
};

/** 한 문항씩 풀 때의 쪽: 문항 하나와 그 문항이 딸린 안내 글 */
export const examPages = (fields: TAltFormField[]): TExamPage[] => {
  const pages: TExamPage[] = [];
  let intro: TAltFormField[] = [];
  let above: TAltFormField[] = [];
  for (const field of fields) {
    if (field.type === "content") intro.push(field);
    else {
      pages.push({ question: field, intro, above: intro.length ? [] : above, after: [] });
      if (intro.length) above = intro;
      intro = [];
    }
  }
  if (pages.length) pages[pages.length - 1].after = intro;
  return pages;
};

/** 남은 시간. 1시간이 넘으면 1:02:03, 아니면 23:41 */
export const clockText = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(total % 60)}` : `${two(m)}:${two(total % 60)}`;
};
