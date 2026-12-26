import i18n from "i18n";
import { useEffect, useState } from "react";
import Svg from "assets/svg/Svg";
import { MarkdownViewer } from "components/markdown";
import { formatShortDate } from "i18n/format";
import { formatFileSize } from "pages/boards/altBoard/formFilePreview";
import { TAiLibraryItem } from "types/schools";
import { KindBadges, SkillBadges } from "./LibraryChips";
import LibraryMenu, { TLibraryMenuItem } from "./LibraryMenu";
import { alertLibraryError, canShowPdfInline, extensionOf, isPdfItem, isPlainFileText, openInNewWindow, textBlocks } from "./libraryFiles";
import style from "./alterLibrary.module.scss";

type Props = {
  item: TAiLibraryItem;
  editable: boolean;
  menu: TLibraryMenuItem[];
  /** 브라우저에서 바로 여는 원문 주소(5분). */
  loadOriginalUrl: () => Promise<string>;
  onBack: () => void;
  onEdit: () => void;
  onDownload: () => void;
};

/** 파일에서 뽑은 글: 줄과 표를 지켜 보인다. */
const PlainFileText = ({ content }: { content: string }) => (
  <>
    {textBlocks(content).map((block, i) =>
      "text" in block ? (
        <p key={i} className={style.plainText}>
          {block.text}
        </p>
      ) : (
        <div key={i} className={style.tableWrap}>
          <table>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    )}
  </>
);

const ItemText = ({ item }: { item: TAiLibraryItem }) => {
  if (!item.content?.trim()) return <p className={style.empty}>{i18n.t("pages:alterLibrary.noContent")}</p>;
  if (isPlainFileText(item)) return <PlainFileText content={item.content} />;
  if (item.kind === "instruction") return <p className={style.plainText}>{item.content.trim()}</p>;
  return <MarkdownViewer content={item.content} />;
};

/** 원문 PDF. 넓은 화면은 안에서 넘겨 보고, 휴대폰은 새 창으로 연다. */
const Original = ({ title, load }: { title: string; load: () => Promise<string> }) => {
  const [inline] = useState(canShowPdfInline);
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!inline) return;
    let cancelled = false;
    load()
      .then((next) => !cancelled && setUrl(next))
      .catch((err) => !cancelled && alertLibraryError(err));
    return () => {
      cancelled = true;
    };
    // 항목이 바뀌면 이 화면이 새로 마운트된다(key). 주소는 한 번만 받는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (inline && url) return <iframe className={style.original} src={url} title={title} />;
  return (
    <div className={`${style.original} ${style.originalWait}`}>
      {inline ? (
        i18n.t("pages:alterLibrary.loading")
      ) : (
        <button type="button" className={`${style.button} ${style.buttonMain}`} onClick={() => openInNewWindow(load)}>
          <Svg type="openInNew" width="18px" height="18px" />
          {i18n.t("pages:alterLibrary.openOriginal")}
        </button>
      )}
    </div>
  );
};

const LibraryItemView = ({ item, editable, menu, loadOriginalUrl, onBack, onEdit, onDownload }: Props) => {
  const [pane, setPane] = useState<"original" | "text">("original");
  const [menuOpen, setMenuOpen] = useState(false);
  const title = item.title || i18n.t("pages:alterLibrary.untitledParen");
  const changed = item.updatedAt || item.createdAt;
  const size = formatFileSize(item.fileSize);
  const listLabel = i18n.t("pages:alterLibrary.list");
  const editLabel = i18n.t("pages:alterLibrary.edit");
  const downloadLabel = i18n.t("pages:alterLibrary.download");
  const pdf = isPdfItem(item);

  const tab = (id: typeof pane, label: string) => (
    <button type="button" role="tab" className={style.tab} aria-selected={pane === id} onClick={() => setPane(id)}>
      {label}
    </button>
  );

  return (
    <>
      <div className={style.head}>
        <button type="button" className={style.iconButton} onClick={onBack} title={listLabel} aria-label={listLabel}>
          <Svg type="chevronLeft" width="22px" height="22px" />
        </button>
        <h2 className={style.headTitle}>{title}</h2>
        <div className={style.actions}>
          {editable ? (
            <button type="button" className={style.button} onClick={onEdit} aria-label={editLabel}>
              <Svg type="edit" width="17px" height="17px" />
              <span className={style.onlyWide}>{editLabel}</span>
            </button>
          ) : null}
          <button type="button" className={style.button} onClick={onDownload} aria-label={downloadLabel}>
            <Svg type="download" width="17px" height="17px" />
            <span className={style.onlyWide}>{downloadLabel}</span>
          </button>
          <LibraryMenu items={menu} open={menuOpen} onOpen={setMenuOpen} />
        </div>
      </div>
      {pdf ? (
        <>
          <div className={style.paneBar}>
            <div className={style.tabs} role="tablist">
              {tab("original", i18n.t("pages:alterLibrary.original"))}
              {tab("text", i18n.t("pages:alterLibrary.text"))}
            </div>
            <button type="button" className={`${style.button} ${style.onlyWide}`} onClick={() => openInNewWindow(loadOriginalUrl)}>
              <Svg type="openInNew" width="17px" height="17px" />
              {i18n.t("pages:alterLibrary.newWindow")}
            </button>
            <div className={style.meta}>
              <KindBadges item={item} />
              <SkillBadges item={item} />
              <span>{[item.ownerName || item.ownerId, changed && formatShortDate(changed), size].filter(Boolean).join(" · ")}</span>
            </div>
          </div>
          {pane === "original" ? (
            // 파일을 바꾸면 fileKey가 달라져 새 원문을 받는다
            <Original key={item.fileKey} title={title} load={loadOriginalUrl} />
          ) : (
            <div className={style.card}>
              <ItemText item={item} />
            </div>
          )}
        </>
      ) : (
        <div className={style.columns}>
          <div className={style.card}>
            <ItemText item={item} />
          </div>
          <div className={`${style.card} ${style.stack}`}>
            <div className={style.chips}>
              <KindBadges item={item} />
            </div>
            <div className={style.field}>
              <span className={style.label}>{i18n.t("pages:alterLibrary.skills")}</span>
              <div className={style.chips}>
                <SkillBadges item={item} />
              </div>
            </div>
            <dl className={style.facts}>
              {item.ownerName || item.ownerId ? (
                <>
                  <dt>{i18n.t("pages:alterLibrary.author")}</dt>
                  <dd>{item.ownerName || item.ownerId}</dd>
                </>
              ) : null}
              {changed ? (
                <>
                  <dt>{i18n.t("pages:alterLibrary.changedOn")}</dt>
                  <dd>{formatShortDate(changed)}</dd>
                </>
              ) : null}
              {item.fileKey ? (
                <>
                  <dt>{i18n.t("pages:alterLibrary.file")}</dt>
                  <dd>{[extensionOf(item.fileName).toUpperCase(), size].filter(Boolean).join(" · ")}</dd>
                </>
              ) : null}
            </dl>
          </div>
        </div>
      )}
    </>
  );
};

export default LibraryItemView;
