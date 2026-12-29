import {
  applyEvaluationCsvToEnrollments,
  buildEvaluationCsv,
  isEmptyEval,
  parseEvaluationCsv,
  parseCsvLine,
} from "./evaluationCsv";
import { decodeText } from "./decodeText";

describe("evaluationCsv", () => {
  test("parseCsvLine handles quoted commas", () => {
    expect(parseCsvLine('a,"b,c",d')).toEqual(["a", "b,c", "d"]);
    expect(parseCsvLine('"he said ""hi"""')).toEqual(['he said "hi"']);
  });

  test("isEmptyEval", () => {
    expect(isEmptyEval("")).toBe(true);
    expect(isEmptyEval("  ")).toBe(true);
    expect(isEmptyEval(null)).toBe(true);
    expect(isEmptyEval("ok")).toBe(false);
  });

  test("parseEvaluationCsv matches ID and editable labels", () => {
    const csv = [
      "학년,이름,ID,자기평가,멘토평가",
      "11학년,김아찬,1140,성찰입니다,",
      '11학년,임하율,1153,"참고,값",기존',
    ].join("\n");
    const { rows, evalHeaders } = parseEvaluationCsv(
      csv,
      new Set(["자기평가", "멘토평가"])
    );
    expect(evalHeaders).toEqual(["자기평가", "멘토평가"]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      studentId: "1140",
      studentName: "김아찬",
      evaluation: { 자기평가: "성찰입니다", 멘토평가: "" },
    });
    expect(rows[1].evaluation.자기평가).toBe("참고,값");
  });

  test("buildEvaluationCsv roundtrips labels", () => {
    const csv = buildEvaluationCsv(
      [
        {
          studentGrade: "11학년",
          studentName: "김아찬",
          studentId: "1140",
          evaluation: { 멘토평가: "좋아요" },
        },
      ],
      ["멘토평가"]
    );
    expect(csv.split("\r\n")[0]).toBe("학년,이름,ID,멘토평가");
    const { rows } = parseEvaluationCsv(csv, new Set(["멘토평가"]));
    expect(rows[0].evaluation.멘토평가).toBe("좋아요");
  });

  test("칸 안에서 줄을 바꾼 평가도 한 칸으로 읽는다", () => {
    const text = '발표를 잘한다.\n"질문"도 많다.\n\n모둠을 이끈다.';
    const csv = buildEvaluationCsv(
      [
        { studentId: "1140", evaluation: { 멘토평가: text } },
        { studentId: "1141", evaluation: { 멘토평가: "좋아요" } },
      ],
      ["멘토평가"]
    );
    const { rows } = parseEvaluationCsv(csv, new Set(["멘토평가"]));
    expect(rows.map((row) => [row.studentId, row.evaluation.멘토평가])).toEqual([
      ["1140", text],
      ["1141", "좋아요"],
    ]);
  });

  test("짝이 없는 따옴표가 뒤의 학생까지 삼키지 않는다", () => {
    const { rows } = parseEvaluationCsv('ID,평가\n1140,"좋음\n1141,잘함', new Set(["평가"]));
    expect(rows.map((row) => row.studentId)).toEqual(["1140", "1141"]);
  });

  test("엑셀이 예전 한글로 저장한 CSV도 읽는다", () => {
    // 「아이디,평가」 + 「1140,좋음」을 EUC-KR로 저장한 바이트
    const head = [0xbe, 0xc6, 0xc0, 0xcc, 0xb5, 0xf0, 0x2c, 0xc6, 0xf2, 0xb0, 0xa1, 0x0d, 0x0a];
    const row = [0x31, 0x31, 0x34, 0x30, 0x2c, 0xc1, 0xc1, 0xc0, 0xbd];
    const { rows } = parseEvaluationCsv(decodeText(new Uint8Array([...head, ...row]).buffer), new Set(["평가"]));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ studentId: "1140", evaluation: { 평가: "좋음" } });
  });

  test("applyEvaluationCsvToEnrollments fills empty only", () => {
    const enrollments = [
      {
        _id: "e1",
        studentId: "1140",
        evaluation: { 멘토평가: "", 자기평가: "있음" },
        isModified: false,
      },
      {
        _id: "e2",
        studentId: "1153",
        evaluation: { 멘토평가: "기존", 자기평가: "" },
        isModified: false,
      },
    ];
    const csv = buildEvaluationCsv(
      [
        {
          studentId: "1140",
          evaluation: { 멘토평가: "초안A" },
        },
        {
          studentId: "1153",
          evaluation: { 멘토평가: "초안B" },
        },
        {
          studentId: "9999",
          evaluation: { 멘토평가: "무시" },
        },
      ],
      ["멘토평가"]
    );

    const result = applyEvaluationCsvToEnrollments(enrollments, csv, {
      fillEmptyOnly: true,
      editableLabels: ["멘토평가"],
    });

    expect(result.applied).toBe(1);
    expect(result.unknownIds).toEqual(["9999"]);
    expect(result.enrollments[0].evaluation.멘토평가).toBe("초안A");
    expect(result.enrollments[0]["evaluation.멘토평가"]).toBe("초안A");
    expect(result.enrollments[0].isModified).toBe(true);
    expect(result.enrollments[1].evaluation.멘토평가).toBe("기존");
    expect(result.enrollments[1].isModified).toBe(false);
  });
});
