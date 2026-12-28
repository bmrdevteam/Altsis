/** 파일의 미리보기 그림. 없으면 화면에 보일 때 만들고, 만들 수 없는 파일은 종류 그림을 보인다. */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TDriveItem } from "types/drive";
import DriveIcon from "./DriveIcon";
import { THUMB_PIXELS } from "./file/imageThumb";
import { canMakeThumb, thumbMaker } from "./thumbMaker";
import style from "./drive.module.scss";

type Props = { item: TDriveItem; /** 서버에 둔 그림 */ src?: string };

const DriveCover = ({ item, src }: Props) => {
  const host = useRef<HTMLSpanElement>(null);
  const made = useSyncExternalStore(thumbMaker.subscribe, () => thumbMaker.read(item));
  /** 예전 방식으로 만든 그림이다. 고칠 수 있는 사람만 새로 만든다. */
  const [small, setSmall] = useState(false);
  const missing = !made && canMakeThumb(item) && (item.thumb ? small && item.can.edit : true);

  useEffect(() => {
    const element = host.current;
    if (!missing || !element || typeof IntersectionObserver !== "function") return undefined;
    const observer = new IntersectionObserver(([entry]) => (entry.isIntersecting ? thumbMaker.want(item) : thumbMaker.drop(item)));
    observer.observe(element);
    return () => {
      observer.disconnect();
      thumbMaker.drop(item);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 버전마다 한 번. 목록을 다시 읽으면 item은 새 객체다
  }, [missing, item.id, item.version]);

  const shown = made || src;
  return (
    <span ref={host} className={style.cover}>
      {shown ? (
        <img src={shown} alt="" onLoad={({ currentTarget }) => setSmall(currentTarget.naturalWidth < THUMB_PIXELS)} />
      ) : (
        <DriveIcon item={item} size={48} />
      )}
    </span>
  );
};

export default DriveCover;
