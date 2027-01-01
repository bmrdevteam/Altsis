import i18n from "i18n";
import { useCallback, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import FileFrame, { HeadButton } from "components/drive/file/FileFrame";
import PdfPages from "components/pdf/PdfPages";
import useIsNarrow from "hooks/useIsNarrow";
import { BOOK_QUERY, bookSearch, downloadGuideBook, GUIDE_BOOKS, guideBookFile, guideBookOf } from "./guideBooks";
import style from "./bookReader.module.scss";

const PHONE = 768;

/** 책자의 주소면 지금 화면 위에 펼치고 true를 돌려주는 함수 */
export const useOpenBook = () => {
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  return useCallback(
    (href: string): boolean => {
      const id = guideBookOf(href);
      if (id) navigate(`${pathname}${bookSearch(search, id)}${hash}`, { state: { opened: true } });
      return !!id;
    },
    [navigate, pathname, search, hash],
  );
};

const Book = ({ id, onClose }: { id: string; onClose: () => void }) => {
  const box = useRef<HTMLDivElement>(null);
  const narrow = useIsNarrow(box, PHONE);
  const [large, setLarge] = useState(false);
  const [failed, setFailed] = useState(false);
  const file = guideBookFile(id);

  const actions = (
    <>
      {narrow && !failed && <HeadButton icon="search" label={i18n.t("pages:altsis.book.large")} pressed={large} onClick={() => setLarge(!large)} />}
      <HeadButton icon="download" label={i18n.t("pages:altsis.book.get")} onClick={() => downloadGuideBook(id)} />
      {/* 인쇄와 글자 찾기는 브라우저의 PDF 보기에서 한다 */}
      {!narrow && navigator.pdfViewerEnabled && <HeadButton icon="openInNew" label={i18n.t("pages:altsis.book.window")} onClick={() => window.open(file, "_blank", "noopener")} />}
    </>
  );
  return (
    <FileFrame item={{ name: GUIDE_BOOKS[id], kind: "file", fileType: "pdf" }} actions={actions} onBack={onClose}>
      <div ref={box} className={`${style.book} ${narrow && large ? style.large : ""}`}>
        {failed ? (
          <p className={style.failed} role="alert">
            {i18n.t("pages:altsis.book.failed")}
          </p>
        ) : (
          <PdfPages href={file} pageLabel={(at, count) => i18n.t("pages:altsis.book.page", { at, count })} onFail={() => setFailed(true)} />
        )}
      </div>
    </FileFrame>
  );
};

/** 주소(?book=)가 가리키는 안내서나 소책자를 펼쳐 보는 창. 내려받기에만 맡기면 휴대폰이나 앱 안의 창에서는 눌러도 아무것도 열리지 않는다 */
const BookReader = () => {
  const navigate = useNavigate();
  const { pathname, search, hash, state } = useLocation();
  const id = guideBookOf(guideBookFile(new URLSearchParams(search).get(BOOK_QUERY) ?? ""));
  if (!id) return null;
  // 눌러서 펼쳤으면 뒤로 가고, 받은 주소로 바로 열었으면 책만 덮는다
  const close = () => (state?.opened ? navigate(-1) : navigate(`${pathname}${bookSearch(search)}${hash}`, { replace: true }));
  return <Book key={id} id={id} onClose={close} />;
};

export default BookReader;
