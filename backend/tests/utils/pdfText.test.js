/** PDF 글 꺼내기(utils/pdfText.js): 표의 칸은 탭으로, 같은 높이는 한 줄로. */
import { pageText, pdfText } from "../../src/utils/pdfText.js";

const at = (str, x, y, width, size = 10) => ({ str, width, transform: [size, 0, 0, size, x, y] });

describe("pageText", () => {
  test("같은 줄의 벌어진 조각은 칸으로 나누고, 붙은 조각은 잇는다", () => {
    const items = [at("이름", 50, 700, 20), at("점수", 150, 700, 20), at("가온", 50, 680, 20), at("8", 150, 680.4, 6), at("4", 156, 680, 6), at("안내", 50, 660, 20), at("글", 74, 660, 10)];
    expect(pageText({ items })).toBe("이름\t점수\n가온\t84\n안내 글");
  });
  test("칸이 순서 없이 와도 왼쪽부터 놓는다", () => {
    expect(pageText({ items: [at("나", 200, 500, 10), at("가", 50, 500, 10)] })).toBe("가\t나");
    expect(pageText({ items: [] })).toBe("");
  });
});

test("작은 Buffer로 온 PDF도 읽는다", async () => {
  const stream = "BT /F1 12 Tf 50 700 Td (Name) Tj 120 0 Td (Score) Tj -120 -20 Td (Kim) Tj 120 0 Td (84) Tj ET";
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  expect(await pdfText(Buffer.from(pdf))).toBe("Name\tScore\nKim\t84");
});
