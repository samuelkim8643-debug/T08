# T08 · 패스키로 여는 비공개 노트

[공개 포트폴리오](https://folio-passkey-lab-t08.hummingsnipe9.chatgpt.site/) · [인증 구현 설명서](docs/submission.md) · [검증 PDF](docs/T08-WebAuthn.pdf) · [배포본 소스 보기](https://folio-passkey-lab-t08.hummingsnipe9.chatgpt.site/source)

누구나 소개와 프로젝트를 읽을 수 있습니다. 비공개 노트는 패스키 인증 후 서버가 계정별로 반환합니다. 프로젝트 메모, 지원 후보, 개인 회고는 모두 가상 자료입니다. T01의 `f30a28a0b7c6fb95a74331ad5cf17ec7cfab1e7c`에서 소개와 프로젝트를 유지하고 실명과 식별 사진은 제외했습니다.

## 빠른 확인

1. 공개 페이지에서 **비공개 노트**를 선택합니다. 인증 전에는 노트 본문이 보이지 않습니다.
2. 처음이라면 **새 보관함 만들기**에서 기기 별칭을 입력하고 패스키를 등록합니다. 기존 사용자는 **패스키로 로그인**을 선택합니다.
3. 노트 세 건과 키 목록을 확인하고 로그아웃합니다. [비공개 API](https://folio-passkey-lab-t08.hummingsnipe9.chatgpt.site/api/private)를 다시 열면 `401 login_required`가 반환됩니다.

## 검증 결과

| 시험 환경 | 확인한 결과 |
| --- | --- |
| 실제 PC · 2026-12-22 | 기존 키와 Google 비밀번호 관리자 예비 키를 등록했습니다. 로그아웃 후 Google 키로 같은 노트 3건을 확인했습니다. 두 키를 보존했습니다. |
| [공개 배포본 가상 인증기 시험](docs/hosted.json) | 계정 간 양방향 조회는 403, 삭제한 키는 401, 남은 키는 200, 마지막 키 삭제는 409였습니다. |
| [로컬 시험](docs/local.json) | 잘못된 서명, 챌린지 재사용, 로그아웃한 세션의 재사용은 각각 401이었습니다. |

[두 키 등록 화면](docs/two-keys.png)과 [삭제 후 재로그인 화면](docs/remaining.png)은 가상 인증기 시험에서 캡처했습니다. PDF는 당시 시험 기록이며 실제 PC 추가 검증은 설명서 마지막에 있습니다. 휴대폰 QR 등록은 저장 단계에서 실패해 완료하지 못했습니다.

## 구현 위치

| 흐름 | 소스 |
| --- | --- |
| 등록·로그인 | [client.mjs](client.mjs)에서 WebAuthn을 호출하고 [worker.mjs](worker.mjs)에서 등록 응답과 서명을 검증합니다. |
| 로그아웃·권한 확인 | [worker.mjs](worker.mjs)의 `/api/logout`, `/api/private`, `/api/keys`에서 세션과 소유자를 확인합니다. |
| 데이터 | [스키마](drizzle/0000_passkeys.sql)에 공개키와 인증 메타데이터, 세션 해시, 일회용 챌린지를 저장합니다. |
| 시험 | [test.mjs](test.mjs)는 메모리 DB와 Chrome 가상 인증기를 사용합니다. 스마트폰 버튼 시험도 가상 인증기로 진행합니다. |

## 로컬 실행

Node.js 24 환경에서 다음 명령을 실행하고 [localhost](http://localhost:4188)를 엽니다.

```sh
npm ci
npm run build
npm start
```

자동 시험은 로컬 서버를 종료한 뒤 `npm install --no-save playwright`와 `npx playwright install chromium`을 실행하고 `npm test`로 시작합니다. 설치된 Chrome을 사용하려면 CHROME 환경 변수에 실행 파일 경로를 지정합니다. 원본 시험 기록은 docs에 있으며 재실행 결과는 artifacts에 생성됩니다.

배포 시 [worker.mjs](worker.mjs)의 prod에 HTTPS 출처를 지정하고 D1의 DB 바인딩에 스키마를 적용한 뒤 빌드합니다. 사용자 DB, 배포 계정 설정, 생성된 번들은 저장소에 포함하지 않습니다.

## 분실 대비와 한계

마지막 패스키는 삭제할 수 없습니다. 사용 가능한 키를 모두 잃으면 기존 노트를 복구할 수 없으므로 로그인한 상태에서 다른 저장소에 예비 키를 추가해 두세요. 등록 요청의 사용자별 속도 제한은 아직 구현하지 않았습니다.

