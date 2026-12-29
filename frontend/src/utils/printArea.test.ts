import { TITLE_SETTLE_MS, printArea, printFileTitle, printPage } from "./printArea";

const flushPrintFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });

describe("printArea", () => {
  let printSpy: jest.SpyInstance;

  beforeEach(() => {
    printSpy = jest.spyOn(window, "print").mockImplementation(() => undefined);
  });

  afterEach(() => {
    printSpy.mockRestore();
    document.body.classList.remove("altsis-printing");
    document.body.replaceChildren();
  });

  it("hoists a nested overflow root to body, then restores it", async () => {
    const overflow = document.createElement("div");
    overflow.style.overflow = "auto";
    overflow.style.height = "80px";
    const before = document.createElement("p");
    before.textContent = "before";
    const root = document.createElement("div");
    root.textContent = "print me";
    const after = document.createElement("p");
    after.textContent = "after";
    overflow.append(before, root, after);
    document.body.appendChild(overflow);

    printArea(root);
    await flushPrintFrame();

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(root.parentElement).toBe(document.body);
    expect(root.getAttribute("data-print-root")).toBe("true");
    expect(document.body.classList.contains("altsis-printing")).toBe(true);

    window.dispatchEvent(new Event("afterprint"));

    expect(root.parentElement).toBe(overflow);
    expect(overflow.children[1]).toBe(root);
    expect(root.previousSibling).toBe(before);
    expect(root.nextSibling).toBe(after);
    expect(root.hasAttribute("data-print-root")).toBe(false);
    expect(document.body.classList.contains("altsis-printing")).toBe(false);
  });

  it("uses the document title as the PDF file name while printing (#712)", async () => {
    document.title = "Alt 학교";
    const root = document.createElement("div");
    document.body.appendChild(root);
    let printedTitle = "";
    printSpy.mockImplementation(() => {
      printedTitle = document.title;
    });

    printArea(root, { title: "다음 주 수업 준비안: 형사학/정보" });
    // 탭 제목이 따라올 틈을 둔 뒤에 인쇄한다(#712 재검증).
    await flushPrintFrame();
    expect(printSpy).not.toHaveBeenCalled();
    expect(document.title).toBe("다음 주 수업 준비안 형사학 정보");
    await new Promise((resolve) => setTimeout(resolve, TITLE_SETTLE_MS + 20));
    await flushPrintFrame();
    window.dispatchEvent(new Event("afterprint"));

    expect(printedTitle).toBe("다음 주 수업 준비안 형사학 정보");
    expect(document.title).toBe("Alt 학교");
    expect(printFileTitle("  ")).toBe("");
  });

  it("does not move a root that is already a body child", async () => {
    const root = document.createElement("div");
    root.textContent = "already on body";
    document.body.appendChild(root);

    printArea(root);
    await flushPrintFrame();

    expect(root.parentElement).toBe(document.body);
    window.dispatchEvent(new Event("afterprint"));
    expect(root.parentElement).toBe(document.body);
  });

  it("alerts and completes when root is missing", () => {
    const alertSpy = jest.spyOn(window, "alert").mockImplementation(() => undefined);
    const onComplete = jest.fn();

    printArea(null, { onComplete });

    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(printSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });
});

describe("printPage (#727)", () => {
  it("prints the whole page under the course title, then restores the tab title", async () => {
    document.title = "시험용 햇살중학교";
    let printedTitle = "";
    const printSpy = jest.spyOn(window, "print").mockImplementation(() => {
      printedTitle = document.title;
    });
    printPage("1학년 과학 계획서");
    expect(printSpy).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, TITLE_SETTLE_MS + 20));
    expect(printedTitle).toBe("1학년 과학 계획서");
    window.dispatchEvent(new Event("afterprint"));
    expect(document.title).toBe("시험용 햇살중학교");
    printSpy.mockRestore();
  });
});
