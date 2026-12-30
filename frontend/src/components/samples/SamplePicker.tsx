/**
 * @file 견본 고르기 창: 왼쪽에서 내용을, 위에서 스타일을 고르면 오른쪽에 그대로 그려진다.
 * 「이 샘플로 시작」을 누르면 그린 것을 여는 곳에 넘긴다(보드는 저장하지 않은 새 문서로 열고, 드라이브는 파일로 만든다). 내용과 스타일은 따로 고른다.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import { EDITOR_MODES, TEditorMode } from "components/editorModes/editorModes";
import SourceView from "components/editorModes/SourceView";
import { docIcon } from "components/editorModes/sources";
import MarkdownWysiwygView from "components/markdown/MarkdownWysiwygView";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { ALERT_ERROR } from "hooks/useAPIv2";
import type { TDocStart } from "pages/boards/postMode/docStart";
import SitePreview from "./SitePreview";
import { drawSample, sampleStart, stylesOf, TDrawnSample, TStyleId } from "./drawSample";
import { FACES } from "./faces";
import { DECK_LOOK_IDS, DECK_LOOKS, deckHintKey, isOwnDeckLook, TDeckLookId } from "./deckLooks";
import type { TLookHintKey } from "./LookPanel";
import { LOOK_IDS, LOOKS } from "./looks";
import { artSvg, deckArtSvg } from "./render/art";
import { sampleContext } from "./sampleContext";
import { SAMPLES } from "./samples";
import { skinArt, SKIN_IDS, SKINS } from "./skins";
import type { TSample, TSampleGroup } from "./types";
import style from "./samples.module.scss";

/** 고른 샘플로 시작하는 일. 끝날 때까지 창을 두고, 실패하면 알리고 다시 고르게 한다 */
export type TSampleStart = (start: TDocStart) => void | Promise<void>;

type Props = {
  /** 견본에 적을 학교 이름 */
  school?: string;
  onStart: TSampleStart;
  onClose: () => void;
};

/** 웹앱은 홈페이지로 저장되지만 고를 때는 따로 모아 보인다 */
type TTab = TSample["mode"] | "app";
const tabOf = (sample: TSample): TTab => (sample.app ? "app" : sample.mode);
const ofTab = (tab: TTab) => SAMPLES.filter((sample) => tabOf(sample) === tab);
/** 견본이 있는 종류만 */
const TABS = ([...EDITOR_MODES, "app"] as TTab[]).filter((tab) => ofTab(tab).length > 0);

/** 스타일의 작은 그림. 문서·홈페이지는 표지 그림, 발표는 표지, 웹앱은 화면 모양 */
const COVERS: Record<string, string> = Object.fromEntries(LOOK_IDS.map((id) => [id, artSvg(LOOKS[id])]));
Object.values(FACES).forEach(({ id, thumb }) => (COVERS[id] = thumb));
const SCREENS: Record<string, string> = Object.fromEntries(SKIN_IDS.map((id) => [id, skinArt(SKINS[id])]));

const DECKS: Record<string, string> = Object.fromEntries(DECK_LOOK_IDS.map((id) => [id, isOwnDeckLook(id) ? deckArtSvg(DECK_LOOKS[id]) : COVERS[id]]));
const picturesOf = ({ app, mode }: TSample) => (app ? SCREENS : mode === "slides" ? DECKS : COVERS);
const hintKey = ({ mode }: TSample, id: TStyleId): TLookHintKey => (mode === "slides" ? deckHintKey(id as TDeckLookId) : `sample.lookHint.${id}`);

const groupsOf = (samples: TSample[]) => {
  const groups = new Map<TSampleGroup, TSample[]>();
  samples.forEach((sample) => groups.set(sample.group, [...(groups.get(sample.group) ?? []), sample]));
  return Array.from(groups);
};

const Preview = ({ drawn }: { drawn: TDrawnSample }) =>
  drawn.mode === "site" ? (
    <SitePreview html={drawn.content as string} />
  ) : drawn.mode === "document" ? (
    <div className={style.paper}>
      <MarkdownWysiwygView content={drawn.content} />
    </div>
  ) : (
    <SourceView mode={drawn.mode} content={drawn.content} />
  );

const SamplePicker = ({ school, onStart, onClose }: Props) => {
  const { t } = useTranslation("boards");
  const [sample, setSample] = useState<TSample>(SAMPLES[0]);
  const [chosen, setChosen] = useState<TStyleId>(LOOK_IDS[0]);
  const [drawn, setDrawn] = useState<{ key: string; made: TDrawnSample } | null>(null);
  const [failed, setFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  const context = useMemo(() => sampleContext(school), [school]);
  const tab = tabOf(sample);
  const styles = stylesOf(sample);
  // 한 종류에만 있는 스타일을 고른 채 다른 종류로 가면 첫 스타일로 그린다
  const lookId = styles.includes(chosen) ? chosen : styles[0];
  const key = `${sample.id}/${lookId}`;
  const ready = drawn?.key === key;

  useEffect(() => {
    let alive = true;
    setFailed(false);
    drawSample(sample, lookId, context)
      .then((made) => alive && setDrawn({ key: `${sample.id}/${lookId}`, made }))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [sample, lookId, context]);

  const start = async () => {
    if (!drawn || !ready) return;
    setStarting(true);
    try {
      await onStart(await sampleStart(drawn.made));
    } catch (err) {
      ALERT_ERROR(err);
      setStarting(false);
    }
  };

  return (
    <Popup title={t("sample.title")} setState={() => !starting && onClose()} closeBtn style={{ maxWidth: "1240px", width: "100%" }}>
      <div className={style.picker}>
        <div className={style.contents}>
          <div className={style.modes} role="group" aria-label={t("sample.modeLabel")}>
            {TABS.map((each) => (
              <button key={each} type="button" aria-pressed={tab === each} onClick={() => tab !== each && setSample(ofTab(each)[0])}>
                <Svg type={each === "app" ? "dashboard" : docIcon(each)} width="18px" height="18px" />
                {t(`sample.mode.${each}`)}
              </button>
            ))}
          </div>
          <div className={style.list}>
            {groupsOf(ofTab(tab)).map(([group, items]) => (
              <section key={group}>
                <h4>{t(`sample.group.${group}`)}</h4>
                {items.map((item) => (
                  <button key={item.id} type="button" aria-pressed={item.id === sample.id} onClick={() => setSample(item)}>
                    <strong>{t(`sample.name.${item.id}`)}</strong>
                    <span>{t(`sample.hint.${item.id}`)}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        </div>
        <div className={style.stage}>
          <div className={style.top}>
            <div className={style.looks} data-many={styles.length > LOOK_IDS.length} role="group" aria-label={t("sample.lookLabel")}>
              {styles.map((id) => (
                <button key={id} type="button" aria-pressed={id === lookId} title={t(hintKey(sample, id))} onClick={() => setChosen(id)}>
                  {/* 앱이 가진 그림이다(사용자가 쓴 글이 섞이지 않는다) */}
                  <i aria-hidden dangerouslySetInnerHTML={{ __html: picturesOf(sample)[id] }} />
                  {t(`sample.look.${id}`)}
                </button>
              ))}
            </div>
            <Button type="ghost" className={style.start} onClick={start} disabled={!ready || starting}>
              {t("sample.start")}
            </Button>
          </div>
          <p className={style.hint}>{t(hintKey(sample, lookId))}</p>
          <div className={style.preview} data-mode={tab} aria-busy={!ready && !failed} role="region" aria-label={t("sample.preview")} tabIndex={0}>
            {failed ? <p role="alert">{t("sample.failed")}</p> : drawn && drawn.made.mode === sample.mode && <Preview key={drawn.key} drawn={drawn.made} />}
          </div>
        </div>
      </div>
    </Popup>
  );
};

export default SamplePicker;
