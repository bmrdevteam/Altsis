import i18n from "i18n";
import { plainSetupWord } from "./setupWords";
import { OneOf } from "./PrepRows";
import { IMAGE_RATIOS, IMAGE_STYLES, IMAGE_USES, type TImagePrep } from "./useImagePrep";

const named = (list: readonly { id: string; name: string }[]) => list.map(({ id, name }) => ({ id, label: plainSetupWord(name) }));

/** 이미지의 설정: 그림체, 비율, 쓸 곳 */
const ImagePrep = ({ look, setLook, ratio, setRatio, use, setUse }: TImagePrep) => (
  <>
    <OneOf name="imageStyle" label={i18n.t("alter:image.style")} options={named(IMAGE_STYLES)} value={look} onChange={setLook} />
    <OneOf name="imageRatio" label={i18n.t("alter:image.ratio")} options={named(IMAGE_RATIOS)} value={ratio} onChange={setRatio} />
    <OneOf name="imageUse" label={i18n.t("alter:image.use")} options={named(IMAGE_USES)} value={use} onChange={setUse} />
  </>
);

export default ImagePrep;
