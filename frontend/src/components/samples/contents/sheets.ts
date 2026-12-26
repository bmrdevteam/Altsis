import type { TSample, TSampleContext, TSheetCell } from "../types";

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const round = (value: number, digits = 0) => Math.round(value * 10 ** digits) / 10 ** digits;
const student = (i: number) => `학생 ${i + 1}`;

/* 출석: ○ 출석, △ 지각, / 결석 */
const DAYS = 10;
const attendance = Array.from({ length: 20 }, (_, i) =>
  Array.from({ length: DAYS }, (__, d) => ((i * 7 + d * 3) % 37 === 0 ? "/" : (i * 5 + d * 11) % 29 === 0 ? "△" : "○")),
);
/** 오늘부터 이어지는 수업일. 주말은 건너뛴다 */
const schoolDays = (day: TSampleContext["day"]): string[] =>
  Array.from(new Set(Array.from({ length: DAYS * 2 }, (_, after) => day(after).brief.replace("(", "\n(")))).slice(0, DAYS);
const count = (marks: string[], mark: string) => marks.filter((one) => one === mark).length;

const SCORES = [
  [27, 25, 36], [24, 28, 33], [29, 30, 39], [18, 20, 24], [26, 22, 31], [22, 26, 28], [30, 27, 37], [15, 19, 21], [25, 24, 34], [28, 29, 35],
  [20, 23, 27], [23, 21, 30], [29, 26, 38], [17, 22, 25], [26, 28, 36], [21, 20, 26], [27, 29, 32], [24, 25, 29], [19, 18, 22], [28, 27, 34],
];
const totals = SCORES.map(sum);
const mean = sum(totals) / totals.length;
const gradeOf = (score: number) => (score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "E");

const BUDGET: [string, string, number, number, number][] = [
  ["장소", "강당 음향·조명 빌리기", 350000, 1, 330000],
  ["장소", "천막과 탁자", 45000, 8, 360000],
  ["홍보", "포스터 인쇄", 1200, 100, 96000],
  ["홍보", "초대장", 500, 300, 0],
  ["운영", "체험 부스 재료비", 60000, 12, 512000],
  ["운영", "이름표와 안내판", 2500, 60, 143000],
  ["먹거리", "먹거리 장터 재료", 250000, 2, 0],
  ["안전", "구급 물품과 보험", 180000, 1, 180000],
];
const planned = BUDGET.map(([, , price, amount]) => price * amount);
const spent = BUDGET.map((row) => row[4]);

const TIMETABLE = [
  ["1교시\n09:00", "국어", "수학", "영어", "사회", "과학"],
  ["2교시\n09:55", "수학", "영어", "국어", "과학", "사회"],
  ["3교시\n10:50", "프로젝트", "체육", "수학", "국어", "영어"],
  ["4교시\n11:45", "프로젝트", "과학", "체육", "수학", "국어"],
  ["점심\n12:30", ...Array(5).fill("점심시간")],
  ["5교시\n13:30", "사회", "미술", "음악", "프로젝트", "진로"],
  ["6교시\n14:25", "학급회의", "미술", "동아리", "프로젝트", "자율"],
];

const YEAR: [string, string, string, string][] = [
  ["3월", "입학식 · 개학, 학부모 총회, 상담 주간", "교무부", "교실 배치, 안내문"],
  ["4월", "과학의 날, 현장체험학습, 1차 프로젝트 시작", "교육과정부", "버스 계약, 사전 답사"],
  ["5월", "체육대회, 스승의 날, 1학기 중간 돌아보기", "학생회", "운동장 정비, 보험"],
  ["6월", "프로젝트 발표회, 수업 나눔 주간", "교육과정부", "전시대, 초대장"],
  ["7월", "1학기 평가, 방학식", "교무부", "통지표 점검"],
  ["8월", "개학, 2학기 계획 나누기", "교무부", "시간표 확정"],
  ["9월", "독서 주간, 상담 주간", "도서관", "추천 책 목록"],
  ["10월", "학교 축제, 2차 프로젝트 시작", "학생회", "예산, 무대 신청"],
  ["11월", "신입생 설명회, 원서 접수", "입학부", "안내 책자, 면접 질문"],
  ["12월", "2학기 평가, 졸업 전시", "교육과정부", "전시 공간, 도록"],
  ["1월", "겨울방학, 교사 연수", "연수부", "강사 섭외"],
  ["2월", "졸업식, 새 학년 준비", "교무부", "졸업장, 반 편성"],
];

const COUNSEL_TIMES = ["14:30", "15:00", "15:30", "16:00", "16:30"];
const WAYS = ["만남", "전화", "만남", "화상"];

export const SHEETS: TSample[] = [
  {
    id: "sheet-scores",
    mode: "sheet",
    group: "lesson",
    make: ({ school, year }) => ({
      pages: [
        {
          name: "성적",
          title: "학기 성적 정리",
          sub: `${school} · ${year}학년도 · 과목 ○○ · 점수를 고치면 합계와 성취도가 따라 바뀝니다`,
          figures: [
            { label: "평균", value: { f: "=ROUND(AVERAGE(G{first}:G{last}),1)", v: round(mean, 1) } },
            { label: "가장 높은 점수", value: { f: "=MAX(G{first}:G{last})", v: Math.max(...totals) } },
            { label: "가장 낮은 점수", value: { f: "=MIN(G{first}:G{last})", v: Math.min(...totals) } },
            { label: "A 받은 학생", value: { f: '=COUNTIF(J{first}:J{last},"A")', v: totals.filter((score) => gradeOf(score) === "A").length } },
          ],
          columns: [
            { label: "번호", width: 60, kind: "center" },
            { label: "이름", width: 110, kind: "center" },
            { label: "수행 1\n(30점)", width: 84, kind: "number" },
            { label: "수행 2\n(30점)", width: 84, kind: "number" },
            { label: "지필\n(40점)", width: 84, kind: "number" },
            { label: "합계", width: 84, kind: "number" },
            { label: "평균과 차이", width: 100, kind: "number" },
            { label: "등수", width: 70, kind: "center" },
            { label: "성취도", width: 80, kind: "center" },
          ],
          rows: SCORES.map((marks, i) => [
            i + 1,
            student(i),
            ...marks,
            { f: "=SUM(D{row}:F{row})", v: totals[i] },
            { f: "=ROUND(G{row}-AVERAGE(G${first}:G${last}),1)", v: round(totals[i] - mean, 1) },
            { f: "=RANK(G{row},G${first}:G${last})", v: totals.filter((score) => score > totals[i]).length + 1 },
            { f: '=IF(G{row}>=90,"A",IF(G{row}>=80,"B",IF(G{row}>=70,"C",IF(G{row}>=60,"D","E"))))', v: gradeOf(totals[i]) },
          ]),
          total: ["평균", null, ...[0, 1, 2].map((c): TSheetCell => ({ f: `=ROUND(AVERAGE(${"DEF"[c]}{first}:${"DEF"[c]}{last}),1)`, v: round(sum(SCORES.map((row) => row[c])) / SCORES.length, 1) })), { f: "=ROUND(AVERAGE(G{first}:G{last}),1)", v: round(mean, 1) }],
        },
      ],
    }),
  },
  {
    id: "sheet-attendance",
    mode: "sheet",
    group: "class",
    make: ({ school, day }) => ({
      pages: [
        {
          name: "출석",
          title: "출석부",
          sub: `${school} · ○학년 ○반 · ○ 출석   △ 지각   / 결석`,
          figures: [
            { label: "학생 수", value: { f: "=COUNTA(C{first}:C{last})", v: attendance.length } },
            { label: "출석률", kind: "percent", value: { f: "=1-SUM(O{first}:O{last})/COUNTA(D{first}:M{last})", v: 1 - sum(attendance.map((marks) => count(marks, "/"))) / (attendance.length * DAYS) } },
            { label: "지각 모두", value: { f: "=SUM(P{first}:P{last})", v: sum(attendance.map((marks) => count(marks, "△"))) } },
          ],
          columns: [
            { label: "번호", width: 50, kind: "center" },
            { label: "이름", width: 90, kind: "center" },
            ...schoolDays(day).map((label) => ({ label, width: 58, kind: "center" as const })),
            { label: "출석", width: 56, kind: "center" },
            { label: "결석", width: 56, kind: "center" },
            { label: "지각", width: 56, kind: "center" },
          ],
          rows: attendance.map((marks, i) => [
            i + 1,
            student(i),
            ...marks,
            { f: '=COUNTIF(D{row}:M{row},"○")', v: count(marks, "○") },
            { f: '=COUNTIF(D{row}:M{row},"/")', v: count(marks, "/") },
            { f: '=COUNTIF(D{row}:M{row},"△")', v: count(marks, "△") },
          ]),
        },
      ],
    }),
  },
  {
    id: "sheet-budget",
    mode: "sheet",
    group: "work",
    make: ({ school, day }) => ({
      pages: [
        {
          name: "예산",
          title: "학교 축제 예산",
          sub: `${school} · 행사일 ${day(28).full} · 단가와 수량, 쓴 돈만 적으면 나머지는 셈합니다`,
          figures: [
            { label: "예산 (원)", kind: "money", value: { f: "=SUM(F{first}:F{last})", v: sum(planned) } },
            { label: "쓴 돈 (원)", kind: "money", value: { f: "=SUM(G{first}:G{last})", v: sum(spent) } },
            { label: "남은 돈 (원)", kind: "money", value: { f: "=SUM(H{first}:H{last})", v: sum(planned) - sum(spent) } },
            { label: "쓴 비율", kind: "percent", value: { f: "=SUM(G{first}:G{last})/SUM(F{first}:F{last})", v: sum(spent) / sum(planned) } },
          ],
          columns: [
            { label: "갈래", width: 80, kind: "center" },
            { label: "내용", width: 200 },
            { label: "단가", width: 90, kind: "money" },
            { label: "수량", width: 64, kind: "number" },
            { label: "예산", width: 104, kind: "money" },
            { label: "쓴 돈", width: 104, kind: "money" },
            { label: "남은 돈", width: 104, kind: "money" },
            { label: "쓴 비율", width: 76, kind: "percent" },
          ],
          rowHead: true,
          rows: BUDGET.map(([group, name, price, amount, used], i) => [
            group,
            name,
            price,
            amount,
            { f: "=D{row}*E{row}", v: planned[i] },
            used,
            { f: "=F{row}-G{row}", v: planned[i] - used },
            { f: "=IF(F{row}=0,0,G{row}/F{row})", v: used / planned[i] },
          ]),
          total: ["합계", null, null, null, { f: "=SUM(F{first}:F{last})", v: sum(planned) }, { f: "=SUM(G{first}:G{last})", v: sum(spent) }, { f: "=SUM(H{first}:H{last})", v: sum(planned) - sum(spent) }, { f: "=SUM(G{first}:G{last})/SUM(F{first}:F{last})", v: sum(spent) / sum(planned) }],
        },
      ],
    }),
  },
  {
    id: "sheet-timetable",
    mode: "sheet",
    group: "class",
    make: ({ school, year }) => ({
      pages: [
        {
          name: "시간표",
          title: "주간 시간표",
          sub: `${school} · ${year}학년도 ○학기 · ○학년 ○반`,
          columns: [{ label: "", width: 86, kind: "center" }, ...["월", "화", "수", "목", "금"].map((label) => ({ label, width: 124, kind: "center" as const }))],
          rowHead: true,
          tall: 52,
          rows: TIMETABLE,
        },
      ],
    }),
  },
  {
    id: "sheet-year",
    mode: "sheet",
    group: "school",
    make: ({ school, year }) => ({
      pages: [
        {
          name: "연간 일정",
          title: `${year}학년도 한 해 일정`,
          sub: `${school} · 달마다 큰 행사와 준비할 것`,
          columns: [
            { label: "달", width: 70, kind: "center" },
            { label: "큰 행사", width: 320 },
            { label: "맡은 곳", width: 110, kind: "center" },
            { label: "준비", width: 190 },
            { label: "확인", width: 70, kind: "center" },
          ],
          rowHead: true,
          tall: 34,
          rows: YEAR.map((row) => [...row, "☐"]),
        },
      ],
    }),
  },
  {
    id: "sheet-counsel",
    mode: "sheet",
    group: "work",
    make: ({ school, day }) => ({
      pages: [
        {
          name: "상담 일정",
          title: "학부모 상담 일정",
          sub: `${school} · ○학년 ○반 · 한 분에 20분, 사이에 10분`,
          columns: [
            { label: "날짜", width: 110, kind: "center" },
            { label: "시간", width: 80, kind: "center" },
            { label: "학생", width: 90, kind: "center" },
            { label: "방법", width: 80, kind: "center" },
            { label: "확인", width: 80, kind: "center" },
            { label: "나눌 이야기", width: 320 },
          ],
          rowHead: true,
          rows: [14, 15, 18, 19].flatMap((after, d) =>
            COUNSEL_TIMES.map((time, i) => [day(after).brief, time, student(d * COUNSEL_TIMES.length + i), WAYS[(d + i) % WAYS.length], d ? "기다림" : "확정", i || d ? "" : "수업 참여, 친구 관계"]),
          ),
        },
      ],
    }),
  },
];
