import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, CircleMarker } from "leaflet";
import type { TFormLocationAnswer } from "types/altForm";
import {
  formatCoords,
  formatLocationAnswer,
  isFormLocationAnswer,
  osmViewUrl,
  roundCoord,
} from "./formSpecialAnswer";
import style from "./formLocation.module.scss";

/** 값이 없을 때 처음 보여 줄 곳 (대한민국 전체) */
const DEFAULT_VIEW = { lat: 36.4, lng: 127.8, zoom: 7 };
const PICKED_ZOOM = 16;
const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> 기여자';
const MARKER_STYLE = {
  radius: 9,
  weight: 3,
  color: "#ffffff",
  fillColor: "#d93025",
  fillOpacity: 1,
};

/** leaflet은 위치 항목이 있을 때만 받는다 (첫 화면 번들에서 뺌) */
const loadLeaflet = async () => {
  const [leaflet] = await Promise.all([
    import("leaflet"),
    import("leaflet/dist/leaflet.css"),
  ]);
  return leaflet.default ?? leaflet;
};

type MapProps = {
  value: TFormLocationAnswer | null;
  /** 있으면 지도를 눌러 위치를 고른다 */
  onPick?: (lat: number, lng: number) => void;
  height: number;
  label: string;
};

/** OpenStreetMap 지도 한 장. 값이 바뀌면 표시를 옮긴다. */
const LocationMap = ({ value, onPick, height, label }: MapProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<CircleMarker | null>(null);
  const leafletRef = useRef<Awaited<ReturnType<typeof loadLeaflet>> | null>(
    null
  );
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

  // 지도 만들기 (한 번)
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !containerRef.current) return;
        leafletRef.current = L;
        const map = L.map(containerRef.current, {
          scrollWheelZoom: false,
          attributionControl: true,
        });
        L.tileLayer(TILE_URL, {
          maxZoom: 19,
          attribution: TILE_ATTRIBUTION,
        }).addTo(map);
        map.on("click", (e) => {
          const pick = onPickRef.current;
          if (pick) pick(roundCoord(e.latlng.lat), roundCoord(e.latlng.lng));
        });
        // 지도를 한 번 누르면 휠 확대를 켠다 (스크롤하다 지도에 걸리지 않게)
        map.on("focus", () => map.scrollWheelZoom.enable());
        map.on("blur", () => map.scrollWheelZoom.disable());
        mapRef.current = map;
        // 접힌 칸·탭 안에서 처음 그려지면 크기가 0이라, 크기가 바뀔 때 다시 맞춘다
        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(() => map.invalidateSize());
          resizeObserver.observe(containerRef.current);
        }
        setReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("지도를 불러오지 못했습니다.", err);
        setLoadError(true);
      });
    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // 값 → 표시·화면 위치
  const lat = value?.lat;
  const lng = value?.lng;
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!ready || !map || !L) return;
    if (typeof lat === "number" && typeof lng === "number") {
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        markerRef.current = L.circleMarker([lat, lng], MARKER_STYLE).addTo(map);
      }
      map.setView([lat, lng], Math.max(map.getZoom() || 0, PICKED_ZOOM));
    } else {
      markerRef.current?.remove();
      markerRef.current = null;
      map.setView([DEFAULT_VIEW.lat, DEFAULT_VIEW.lng], DEFAULT_VIEW.zoom);
    }
  }, [ready, lat, lng]);

  return (
    <div className={style.mapFrame} style={{ height }}>
      <div
        ref={containerRef}
        className={`${style.map} ${onPick ? style.mapPickable : ""}`}
        role="application"
        aria-label={label}
      />
      {loadError && (
        <div className={style.mapNotice}>지도를 불러오지 못했습니다.</div>
      )}
    </div>
  );
};

type ViewProps = { value: unknown; compact?: boolean };

/** 제출된 위치 보기 (읽기 전용) */
export const FormLocationAnswerView = ({ value, compact }: ViewProps) => {
  if (!isFormLocationAnswer(value)) {
    return <span className={style.muted}>-</span>;
  }
  const link = (
    <a
      className={style.osmLink}
      href={osmViewUrl(value)}
      target="_blank"
      rel="noopener noreferrer"
    >
      {formatLocationAnswer(value)}
    </a>
  );
  if (compact) return link;
  return (
    <div className={style.wrap}>
      <LocationMap value={value} height={220} label="제출한 위치 지도" />
      {link}
    </div>
  );
};

type FieldProps = {
  value: unknown;
  disabled?: boolean;
  onChange: (next: TFormLocationAnswer | null) => void;
};

/** 응답 화면의 위치 항목: 지도를 눌러 고르고, 장소 이름을 적는다 */
export const FormLocationAnswerField = ({
  value,
  disabled,
  onChange,
}: FieldProps) => {
  const answer = isFormLocationAnswer(value) ? value : null;
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  if (disabled) return <FormLocationAnswerView value={value} />;

  const pick = (lat: number, lng: number) => {
    setGeoError("");
    onChange({ lat, lng, ...(answer?.label ? { label: answer.label } : {}) });
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoError("이 브라우저에서는 현재 위치를 쓸 수 없습니다.");
      return;
    }
    setLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        pick(roundCoord(pos.coords.latitude), roundCoord(pos.coords.longitude));
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? "위치 권한이 꺼져 있습니다. 지도를 눌러 직접 고르세요."
            : "현재 위치를 찾지 못했습니다. 지도를 눌러 직접 고르세요."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className={style.wrap}>
      <div className={style.toolbar}>
        <button
          type="button"
          className={style.toolBtn}
          onClick={useMyLocation}
          disabled={locating}
        >
          <span className="material-symbols-outlined" aria-hidden>
            my_location
          </span>
          {locating ? "찾는 중..." : "현재 위치"}
        </button>
        {answer && (
          <button
            type="button"
            className={style.linkBtn}
            onClick={() => onChange(null)}
          >
            위치 지우기
          </button>
        )}
      </div>
      <LocationMap
        value={answer}
        onPick={pick}
        height={280}
        label="위치를 고르는 지도. 누른 곳이 응답이 됩니다."
      />
      <div className={style.hint} aria-live="polite">
        {geoError ||
          (answer
            ? `고른 위치: ${formatCoords(answer)}`
            : "지도를 눌러 위치를 고르세요.")}
      </div>
      {answer && (
        <input
          className={style.labelInput}
          type="text"
          maxLength={100}
          placeholder="장소 이름 (선택) 예: 본관 앞 화단"
          aria-label="장소 이름"
          value={answer.label ?? ""}
          onChange={(e) =>
            onChange({
              lat: answer.lat,
              lng: answer.lng,
              ...(e.target.value ? { label: e.target.value } : {}),
            })
          }
        />
      )}
    </div>
  );
};
