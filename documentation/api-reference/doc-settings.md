# 문서번호·서명 API

발급하는 문서에 찍는 번호의 규칙과 도장·서명 그림을 학교마다 정합니다. 응답은 모두 바뀐 뒤의 설정 전체입니다.

> **라우트 파일**: `backend/src/routes/docSettings.js`
> **컨트롤러 파일**: `backend/src/controllers/docSettings.js`
> **모델 파일**: `backend/src/models/DocIssueSetting.js`

---

## 엔드포인트 요약

| 메서드 | 경로 | 설명 | 권한 |
|--------|------|------|------|
| `GET` | `/api/doc-settings?school=` | 규칙·다음 번호·서명 조회 | 학교 관리자 |
| `PUT` | `/api/doc-settings/number` | 번호 규칙과 다음 번호 저장 | 학교 관리자 |
| `POST` | `/api/doc-settings/signs?school=&label=` | 서명 올리기(`multipart/form-data`의 `file`). 같은 이름의 그림을 바꿀 때는 `replace=1` | 학교 관리자 |
| `PUT` | `/api/doc-settings/signs` | 서명 크기 바꾸기 | 학교 관리자 |
| `DELETE` | `/api/doc-settings/signs?school=&label=` | 서명 삭제. 출력 양식에서 쓰는 서명은 지울 수 없음 | 학교 관리자 |

---

## 응답 (200)

```json
{
  "rule": { "format": "{year}-{no}", "digits": 0, "startMonth": 1 },
  "next": {
    "0": { "year": 2026, "seq": 206 },
    "1": { "year": 2026, "seq": 206 },
    "3": { "year": 2026, "seq": 206 }
  },
  "signs": [{ "label": "직인", "height": 18, "url": "https://..." }]
}
```

| 필드 | 설명 |
|------|------|
| `rule.format` | 번호의 꼴. `{year}` 연도, `{no}` 번호, `{form}` 양식 이름 |
| `rule.digits` | 0을 채운 자릿수: `0`(안 채움) · `3` · `4` |
| `rule.startMonth` | 번호를 다시 1부터 세는 달: `1` · `3` · `0`(이어 감) |
| `next` | `startMonth`마다 다음에 발급할 문서의 연도와 번호 |
| `signs[].height` | 종이에 찍히는 높이(mm): `12` · `18` · `27` |

## 번호 저장 요청 본문

```json
{ "school": "507f1f77bcf86cd799439011", "rule": { "format": "{year}-{no}", "digits": 0, "startMonth": 1 }, "next": 206 }
```

`next`는 다음 번호를 고칠 때만 보냅니다.
