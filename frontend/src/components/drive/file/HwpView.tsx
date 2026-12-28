/** 한글 파일을 모양 그대로 보인다. 글자를 고르거나 복사할 때는 글자 보기로 바꾸고, 그리지 못하는 파일도 글자로 보인다. */
import { useEffect, useRef, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { DriveAPI } from "hooks/useDriveAPI";
import driveStyle from "../drive.module.scss";
import { openHwp, ratioOf, svgUrl, THwpPages } from "./hwpPages";
import TextOnlyView from "./TextOnlyView";
import style from "./driveFile.module.scss";

/** 이만큼 다가오면 그리고, 벗어나면 버린다(쪽이 많은 파일도 메모리를 다 쓰지 않는다). */
const NEAR = "1200px 0px";

const Page = ({ pages, at }: { pages: THwpPages; at: number }) => {
  const host = useRef<HTMLLIElement>(null);
  const [near, setNear] = useState(false);
  const [url, setUrl] = useState("");
  const [ratio, setRatio] = useState(297 / 210);

  useEffect(() => {
    const element = host.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: NEAR, root: element.closest(`.${style.view}`) });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return undefined;
    let live = true;
    let made = "";
    pages
      .draw(at)
      .then((svg) => {
        if (!live) return;
        made = svgUrl(svg);
        setRatio(ratioOf(svg));
        setUrl(made);
      })
      .catch((error) => live && console.warn("HWP_PAGE", error));
    return () => {
      live = false;
      setUrl("");
      URL.revokeObjectURL(made);
    };
  }, [near, pages, at]);

  return (
    <li ref={host} style={{ aspectRatio: `1 / ${ratio}` }}>
      {url && <img src={url} alt={i18n.t("boards:drive.hwp.page", { at: at + 1, count: pages.count })} />}
    </li>
  );
};

type Props = {
  id: string;
  version: string;
  /** 지금 버전인가. 글자는 지금 버전의 것만 뽑을 수 있다. */
  isNow: boolean;
  onText: (text: string) => void;
};

const HwpView = ({ id, version, isNow, onText }: Props) => {
  const [pages, setPages] = useState<THwpPages | "failed" | null>(null);
  const [asText, setAsText] = useState(false);

  useEffect(() => {
    let live = true;
    let opened: THwpPages | undefined;
    DriveAPI.RContent(id, version)
      .then(openHwp)
      .then((next) => {
        opened = next;
        if (live) setPages(next);
        else next.close();
      })
      .catch((error) => {
        console.warn("HWP_OPEN", error);
        if (live) setPages("failed");
      });
    return () => {
      live = false;
      opened?.close();
    };
  }, [id, version]);
  // Alter와 「글자로 새 문서 만들기」가 쓰는 글이다. 없어도 보는 데는 지장이 없다.
  useEffect(() => {
    if (!isNow) return undefined;
    let live = true;
    DriveAPI.RText(id)
      .then(({ text }) => live && onText(text))
      .catch((error) => console.warn("HWP_TEXT", error));
    return () => {
      live = false;
    };
  }, [id, isNow, onText]);

  if (pages === "failed") {
    return isNow ? <TextOnlyView id={id} onText={onText} /> : <p className={style.center}>{i18n.t("boards:drive.file.unreadable")}</p>;
  }
  if (!pages) {
    return (
      <p className={style.center} role="status">
        {i18n.t("editor:mode.opening")}
      </p>
    );
  }
  return (
    <>
      <div className={style.banner}>
        <Svg type="infoCircle" width="18px" height="18px" />
        <span>{i18n.t("boards:drive.hwp.notice")}</span>
        {isNow && (
          <button type="button" className={driveStyle.button} aria-pressed={asText} onClick={() => setAsText(!asText)}>
            {i18n.t("boards:drive.hwp.asText")}
          </button>
        )}
      </div>
      {asText ? (
        <TextOnlyView id={id} onText={onText} bare />
      ) : (
        <ol className={style.pages}>
          {Array.from({ length: pages.count }, (_, at) => (
            <Page key={at} pages={pages} at={at} />
          ))}
        </ol>
      )}
    </>
  );
};

export default HwpView;
