/** 글을 쓰는 AI의 제공자 고르기. 학원 플랜(자체 키)과 소유자 기본 설정이 함께 쓴다. */
import i18n from "i18n";
import { PROVIDER_INFO, TProvider } from "./providers";
import style from "./Index.module.scss";

type Props = {
  /** 라디오 묶음 이름 */
  name: string;
  value: TProvider;
  onChange: (next: TProvider) => void;
};

const ProviderCards = ({ name, value, onChange }: Props) => (
  <>
    <div className={style.providerGrid} role="radiogroup" aria-label={i18n.t("owner:ai.providerTitle")}>
      {(Object.keys(PROVIDER_INFO) as TProvider[]).map((provider) => {
        const info = PROVIDER_INFO[provider];
        const selected = value === provider;
        return (
          <label key={provider} className={`${style.providerCard} ${selected ? style.providerCardSelected : ""}`}>
            <input type="radio" name={name} checked={selected} onChange={() => onChange(provider)} />
            <span className={style.providerName}>{info.shortLabel}</span>
            <span className={style.providerMeta}>{info.meta}</span>
            {info.testOnly && <span className={style.providerTag}>{i18n.t("owner:ai.testTag")}</span>}
          </label>
        );
      })}
    </div>
    {PROVIDER_INFO[value].note && <p className={style.note}>{PROVIDER_INFO[value].note}</p>}
  </>
);

export default ProviderCards;
