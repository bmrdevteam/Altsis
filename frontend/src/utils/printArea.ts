import i18n from "i18n";
import { pageSetupIn, printPageCss } from "./pageSetup";

/** body에 붙어 인쇄 시 이 영역만 보이도록 격리 */
const PRINT_BODY_CLASS = "altsis-printing";

/** 인쇄에서 항상 제외 (전역 클래스 — CSS modules 해시와 무관) */
export const NO_PRINT_CLASS = "altsis-no-print";

type PrintAreaOptions = {
  /** 인쇄 종료(또는 정리) 후 호출. 일괄 인쇄 DOM 언마운트 등에 사용 */
  onComplete?: () => void;
  /**
   * PDF로 저장할 때 브라우저가 파일 이름으로 쓰는 문서 제목. 없으면 탭 제목(학교 이름)이 파일 이름이 됐다(#712).
   * 인쇄하는 동안만 바꾸고 정리 때 되돌린다.
   */
  title?: string;
};

/** 문서 제목을 바꾼 뒤 브라우저 탭 제목이 따라오기를 기다리는 시간. */
export const TITLE_SETTLE_MS = 300;

/** 파일 이름에 못 쓰는 문자를 걷은 제목. 비면 "". */
export const printFileTitle = (title?: string) =>
  String(title || "")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

/**
 * 지정한 루트만 인쇄한다. 나머지는 body.altsis-printing 규칙으로 숨긴다.
 * overflow 조상에 가두면 body height:0 인쇄에서 빈 장이 되므로, 같은 노드를
 * 잠시 body로 옮겼다가 정리 때 되돌린다.
 * 루트는 body 직계가 되어야 한다. 인쇄 CSS가 그 형제만 display:none 한다.
 */
export function printArea(
  root: HTMLElement | null | undefined,
  options?: PrintAreaOptions
): void {
  if (!root) {
    window.alert(i18n.t("common:util.nothingToPrint"));
    options?.onComplete?.();
    return;
  }

  let cleaned = false;
  const homeParent = root.parentNode;
  const homeNext = root.nextSibling;
  const shouldHoist = homeParent != null && homeParent !== document.body;

  const fileTitle = printFileTitle(options?.title);
  const pageTitle = document.title;
  if (fileTitle) document.title = fileTitle;

  root.setAttribute("data-print-root", "true");
  document.body.classList.add(PRINT_BODY_CLASS);
  if (shouldHoist) {
    document.body.appendChild(root);
  }

  // 용지를 정한 문서는 어디서 인쇄하든 그 모양으로(보드 글, 양식 출력). 편집기는 제 규칙을 따로 넣는다.
  const setup = document.head.querySelector("[data-editor-print]") ? null : pageSetupIn(root);
  const pageRule = setup && document.createElement("style");
  if (pageRule) {
    pageRule.textContent = printPageCss(setup);
    document.head.appendChild(pageRule);
  }

  const restoreHome = () => {
    if (!shouldHoist || !homeParent?.isConnected) return;
    if (homeNext && homeNext.parentNode === homeParent) {
      homeParent.insertBefore(root, homeNext);
      return;
    }
    homeParent.appendChild(root);
  };

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    pageRule?.remove();
    restoreHome();
    document.body.classList.remove(PRINT_BODY_CLASS);
    root.removeAttribute("data-print-root");
    if (fileTitle) document.title = pageTitle;
    window.removeEventListener("afterprint", cleanup);
    options?.onComplete?.();
  };

  window.addEventListener("afterprint", cleanup);

  // 레이아웃 반영 후 인쇄. afterprint 미지원 브라우저 대비 타임아웃 정리
  const print = () =>
    requestAnimationFrame(() => {
      try {
        window.print();
      } finally {
        window.setTimeout(cleanup, 2000);
      }
    });
  // 제목을 바꾼 바로 그 틀에 인쇄하면 PDF 안의 제목은 바뀌어도, 브라우저가 파일 이름으로 쓰는 탭 제목은 아직 옛것(학교 이름)이었다
  // (#712 재검증: PDF Title은 문서 제목, 파일 이름은 「시험용 햇살중학교-8.pdf」). 탭 제목이 따라올 틈을 두고 인쇄한다.
  if (fileTitle && fileTitle !== pageTitle) window.setTimeout(print, TITLE_SETTLE_MS);
  else print();
}

/**
 * 화면 전체를 인쇄하되, PDF 파일 이름은 문서 제목으로(#727: 수업 인쇄가 「시험용 햇살중학교.pdf」로 저장됐다).
 * 인쇄하는 동안만 제목을 바꾸고 afterprint(또는 2초 뒤)에 되돌린다.
 */
export function printPage(title?: string): void {
  const fileTitle = printFileTitle(title);
  const pageTitle = document.title;
  if (!fileTitle || fileTitle === pageTitle) {
    window.print();
    return;
  }
  document.title = fileTitle;
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    document.title = pageTitle;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  window.setTimeout(() => {
    try {
      window.print();
    } finally {
      window.setTimeout(restore, 2000);
    }
  }, TITLE_SETTLE_MS);
}
