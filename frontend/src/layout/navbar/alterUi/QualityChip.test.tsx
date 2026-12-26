import { act } from "react";
import { createRoot } from "react-dom/client";
import { QualityChip, useAlterQuality } from "./QualityChip";

const mount = (upper: { name: string; baseName: string } | null = { name: "상위", baseName: "바탕" }) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const seen: { fields?: object } = {};
  const Host = () => {
    const quality = useAlterQuality("u1", upper);
    seen.fields = quality.requestFields();
    return <QualityChip quality={quality} chipClass="chip" />;
  };
  // eslint-disable-next-line testing-library/no-unnecessary-act -- react-dom/client root.render (Testing Library 아님)
  act(() => {
    createRoot(host).render(<Host />);
  });
  return { texts: () => Array.from(host.querySelectorAll("button")).map((b) => b.textContent), click: (n: number) => act(() => host.querySelectorAll("button")[n].click()), seen };
};

describe("모델 칩", () => {
  beforeEach(() => localStorage.clear());

  it("기본이 기본 모델이고, 고급 모델을 고르면 요청에 싣고 다음에도 남는다", () => {
    const chip = mount();
    expect(chip.texts()).toEqual(["기본 모델 ▾"]);
    expect(chip.seen.fields).toEqual({});
    chip.click(0);
    expect(chip.texts()).toEqual(["기본 모델 ▾", "기본 모델바탕", "고급 모델상위Alt를 더 많이 씁니다"]);
    chip.click(2);
    expect(chip.texts()).toEqual(["고급 모델 ▾"]);
    expect(chip.seen.fields).toEqual({ quality: "upper" });
    expect(mount().texts()).toEqual(["고급 모델 ▾"]);
  });

  it("고를 고급 모델이 없는 학교에서는 보이지 않고 싣지도 않는다", () => {
    localStorage.setItem("alterQuality:u1", "upper");
    const chip = mount(null);
    expect(chip.texts()).toEqual([]);
    expect(chip.seen.fields).toEqual({});
  });
});
