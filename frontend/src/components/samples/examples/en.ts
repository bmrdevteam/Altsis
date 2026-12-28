/** 템플릿 미리 보기에 채우는 예시(영어 템플릿). 모두 지어낸 내용이다. */
import type { TExamples } from "./types";

export const EN: TExamples = {
  people: ["Riley Kim", "Jordan Lee", "Casey Park", "Morgan Choi"],
  fields: {
    Title: ["Spring festival supplies", "Library chairs", "Safety training"],
    Reason: ["Doctor's appointment", "Family event", "Not feeling well"],
    "Legal Name": ["Riley Kim"],
    "Student ID": ["270018"],
    "Date of Birth": ["05/14/2010"],
    "Entry Date": ["08/20/2026"],
    "Graduation Date": ["06/12/2030"],
    "Diploma Type": ["Standard"],
    "Unweighted GPA": ["3.72"],
    "Weighted GPA": ["4.05"],
    "Cumulative Credits": ["12.0"],
    "As of": ["12/18/2027"],
    학년도: ["2027-28"],
    학년: ["10"],
    Subject: ["English"],
    Course: ["English 10"],
    School: ["Moonlight High School"],
    "School Year": ["2027-28"],
    "Final Grade": ["A-"],
    Credits: ["1.0"],
  },
  patterns: [
    ["", "Course Level", () => "Regular"],
    ["", "Final Grade", () => "A-"],
    ["", "단위수", () => "0.5"],
  ],
  columns: {},
  facts: {},
  texts: {},
};
