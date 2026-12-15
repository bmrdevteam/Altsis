import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import AlterCard from "./AlterCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

const mount = (ui: ReactElement) => {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- react-dom/client root.render (Testing Library 아님)
  act(() => {
    root.render(ui);
  });
  return container.querySelector("[data-tone]") as HTMLElement;
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("AlterCard", () => {
  it("section에 aria-label, data-tone, data-status를 단다", () => {
    const card = mount(
      <AlterCard tone="setup" title="평가 초안" ariaLabel="평가 초안 설정">
        <p>본문</p>
      </AlterCard>
    );
    expect(card.tagName).toBe("SECTION");
    expect(card.getAttribute("role")).toBeNull();
    expect(card.getAttribute("aria-label")).toBe("평가 초안 설정");
    expect(card.dataset.tone).toBe("setup");
    expect(card.dataset.status).toBe("live");
    expect(card.textContent).toContain("평가 초안");
    expect(card.textContent).toContain("본문");
  });

  it("live 이면 actions를 그린다", () => {
    const card = mount(
      <AlterCard
        tone="confirm"
        title="확인"
        ariaLabel="확인"
        actions={<button type="button">진행</button>}
      />
    );
    expect(card.querySelector("button")?.textContent).toBe("진행");
  });

  it.each(["done", "cancelled", "expired"] as const)(
    "status=%s 이면 actions가 없다",
    (status) => {
      const card = mount(
        <AlterCard
          tone="confirm"
          title="확인"
          ariaLabel="확인"
          status={status}
          actions={<button type="button">진행</button>}
        />
      );
      expect(card.dataset.status).toBe(status);
      expect(card.querySelector("button")).toBeNull();
      // 끝난 기록 카드는 영역(section)이 아니라 그룹
      expect(card.tagName).toBe("DIV");
      expect(card.getAttribute("role")).toBe("group");
      expect(card.getAttribute("aria-label")).toBe("확인");
    }
  );

  it("별은 스크린리더에서 숨긴다", () => {
    const card = mount(<AlterCard tone="progress" title="진행" ariaLabel="진행" />);
    expect(card.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});
