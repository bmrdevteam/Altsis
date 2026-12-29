import { renderToStaticMarkup } from "react-dom/server";
import GeneratedImageCard, { imageFileName } from "./GeneratedImageCard";

describe("만든 그림 카드", () => {
  test("미리보기와 크게 보기·내려받기 버튼을 보인다", () => {
    const html = renderToStaticMarkup(<GeneratedImageCard url="https://files.example/a.png" alt="교육 과정 안내" />);
    expect(html).toContain("https://files.example/a.png");
    expect(html).toContain("크게 보기");
    expect(html).toContain("내려받기");
  });

  test("파일 이름은 그림 설명으로 짓고 쓸 수 없는 문자는 뺀다", () => {
    expect(imageFileName("교육/과정: 안내?", "https://x/a.webp?sig=1")).toBe("교육 과정 안내.webp");
    expect(imageFileName("", "https://x/a")).toBe("생성된 이미지.png");
  });
});
