import { forwardRef, VideoHTMLAttributes } from "react";

/** 브라우저에서 녹화한 영상은 길이가 적혀 있지 않을 수 있다. 끝으로 가 보면 브라우저가 길이를 안다 */
const PAST_END = 1e7;
const goTo = (video: HTMLVideoElement, from: number) => {
  if (Number.isFinite(video.duration)) {
    if (from) video.currentTime = from;
    return;
  }
  const back = () => {
    video.removeEventListener("durationchange", back);
    video.currentTime = from;
  };
  video.addEventListener("durationchange", back);
  video.currentTime = PAST_END;
};

type Props = Omit<VideoHTMLAttributes<HTMLVideoElement>, "controls" | "playsInline"> & {
  /** 여기부터 보인다(초) */
  from?: number;
};

/** 영상 재생 칸. 단추는 브라우저의 것을 쓴다 */
const VideoPlayer = forwardRef<HTMLVideoElement, Props>(({ from = 0, onLoadedMetadata, ...props }, ref) => (
  // eslint-disable-next-line jsx-a11y/media-has-caption -- 사용자가 만든 영상이라 자막이 없다
  <video
    {...props}
    ref={ref}
    controls
    playsInline
    onLoadedMetadata={(event) => {
      goTo(event.currentTarget, from);
      onLoadedMetadata?.(event);
    }}
  />
));
VideoPlayer.displayName = "VideoPlayer";

export default VideoPlayer;
