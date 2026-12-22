# T08 · 자기소개 페이지의 WebAuthn 패스키 인증

결과물 URL  https://folio-passkey-lab-t08.hummingsnipe9.chatgpt.site/

소스 URL  https://folio-passkey-lab-t08.hummingsnipe9.chatgpt.site/source

2026년 12월 21일 · 계획 6~7시간 · Chrome 가상 인증기 · 실습용 가상 자료

## ① 무엇으로 붙였나

라이브러리 방식으로 구현했다. @simplewebauthn/browser 13.3.0과 @simplewebauthn/server 13.3.3을 사용한다. 공개 소개는 인증 없이 열리고, 가상의 프로젝트 메모·지원 후보·개인 회고는 계정별로 생성한다.

서버는 D1에 자격 증명 ID, COSE 공개키, 서명 카운터, 계정 식별자, 키 이름과 등록 시각을 저장한다. 개인키는 인증기에 남는다. 브라우저에는 HttpOnly·Secure·SameSite=Strict 세션 쿠키를 발급하고 서버는 해시만 30분간 보관한다.

## ② 왜 그걸 골랐나

WebAuthn 응답의 서명, 출처, RP ID, 사용자 확인 여부를 표준 라이브러리로 검사할 수 있다. 직접 검증 코드를 작성할 때 발생할 수 있는 누락을 줄이고, 서버 세션을 폐기해 로그아웃을 즉시 반영할 수 있다.

## ③ 어디를 어떻게 고쳤나

T01 포트폴리오 f30a28a0b7c6fb95a74331ad5cf17ec7cfab1e7c의 소개·역량·프로젝트·장애 해결·음악 활동을 유지했다. 8번 사본에서는 실명과 식별 가능한 이미지를 제외했다. index.html, notes.css, client.mjs에 공개 소개와 잠금 영역을 분리했다.

등록은 client.mjs의 enroll 제출 → POST /api/register/options → startRegistration → POST /api/register/verify → worker.mjs의 verifyRegistrationResponse 순서다. 신규 등록은 새 계정으로 분리하고 추가 키는 로그인한 계정에 연결한다.

로그인은 POST /api/login/options → startAuthentication → POST /api/login/verify → verifyAuthenticationResponse → issue 순서다. 2분짜리 챌린지는 흐름별 쿠키와 연결하며 DELETE RETURNING으로 한 번만 꺼내 검증한다.

로그아웃은 POST /api/logout에서 세션을 삭제한다. GET /api/private는 worker.mjs의 requireUser와 소유자 조건을 거친다. DELETE /api/keys/[ID]는 소유자와 남은 개수를 함께 검사한다. DB 구조는 drizzle/0000_passkeys.sql에 있다. worker.mjs 기준 등록 72행, 로그인 85행, 로그아웃 45행, 키 삭제 94행, 소유자 검사 99~103행이다.

## ④ 안 열리는 것을 확인한 기록

초기 배포본(fd46cbc)과 로컬 앱에서 각각 새 Chrome 프로필과 독립된 CTAP2 가상 USB 인증기 3개를 사용했다. A의 첫 키·예비 키와 B의 키를 각각 별도 인증기에 저장했다. 물리 보안 키나 개인용 비밀번호 관리자에 등록한 결과는 아니다. 아래 계정·키 ID는 별칭이며 세션과 인증 응답은 마스킹했다.

로컬 시험에서 POST /api/register/options의 챌린지 앞부분은 A1 g8KDNF-7sz…, A2 W1V1h8j2JH…, B -6ibKYnOwA…였다. 로그인은 B uQ1Dy4RHey…, A l0PdJ9p7IA…, A2 ks4Wo8cVku…였다. 등록 3회와 로그인 5회 모두 다른 값을 확인했다.

POST /api/register/verify 요청 본문 구조 (값은 생략)
{"id":"…","rawId":"…","type":"public-key","clientExtensionResults":{},"authenticatorAttachment":"…","response":{"attestationObject":"…","clientDataJSON":"…","transports":["…"],"publicKeyAlgorithm":-7,"publicKey":"…","authenticatorData":"…"}}

응답 200. 개인키 필드는 없었다. 로컬 서버 DB에서 읽은 A2 COSE 공개키의 Base64URL 값은 아래와 같다. 비밀번호나 개인키가 아닌 서명 검증용 공개 정보다.
pQECAyYgASFYIMWlgybOgtz00QyBe68LAaWyxlRDO3m5bexz4WyuD6tcIlggNcomWHLHwaBthp0Ni-j81FqIlsWPvWOmteQXWZeHSEU

등록 취소는 브라우저 NotAllowedError를 모의 발생시켰다. 취소 안내 뒤 키와 임시 챌린지는 각각 0건이었다. 초기 HTML에 두 계정 노트의 실제 문장이 없는 것도 검사했다.

## 요청·응답 대조

1. GET /api/private | A 세션 → 200 노트 3건 | 세션 없음 → 401 login_required. POST /api/logout 뒤 동일한 sid=[가림]으로 같은 주소를 요청해도 401 login_required였다. 동일 세션 재전송은 로컬에서 검증했다.

2. GET /api/private | B 세션 → 200 B의 3건 | A가 GET /api/private/[B] → 403 forbidden | B가 GET /api/private/[A] → 403 forbidden. B가 DELETE /api/keys/[A1]을 요청한 경우도 403 forbidden이었다.

주소 변조 후에도 GET /api/private?owner=[B]는 A 세션에서 200으로 A의 3건만 반환했다. 반대 방향도 동일했다. 거절 전후 A 3건 → 3건, B 3건 → 3건이며 전체 본문도 일치했다.

로컬 시험 계정별 200 응답 발췌
A의 200 응답에서 추린 본문
별빛 연구실 54a39a의 가상 관측소 연결도를 그린다. / 구름 공방 91698c의 인프라 실습에 지원할 계획이다. / 해무 실험 e9d9ab에서 관찰과 추측을 나눠 적는 습관을 배웠다.
B의 200 응답에서 추린 본문
별빛 연구실 71c316의 가상 관측소 연결도를 그린다. / 구름 공방 8b848b의 인프라 실습에 지원할 계획이다. / 해무 실험 72215e에서 관찰과 추측을 나눠 적는 습관을 배웠다.

3. 로컬 시험에서 POST /api/login/verify | A의 새 서명 → 200 authenticated=true | 서명 변경 → 401 invalid_signature | 이미 성공한 요청의 본문과 flow=[가림]을 그대로 재전송 → 401 challenge_used_or_expired. 만료 후에도 401이었다.

4. DELETE /api/keys/[A1] → 200 deleted=true. POST /api/login/verify에서 삭제한 A1은 401 unknown_key, 남은 A2는 200 authenticated=true. GET /api/private → 200 A 자료 3건. DELETE /api/keys/[A2] → 409 last_key.

배포본 재검증 — 깨끗한 Chrome 세션에서 GET / 및 GET /source는 각각 200, GET /api/private는 401이었다. A·B 계정으로 교차 조회와 키 삭제, 예비 키 로그인을 별도로 재현했다. PowerShell의 일부 요청에는 호스팅 측 403 페이지가 표시됐으나 새 Chrome에서는 두 공개 주소 모두 로그인 없이 열렸다.

## ⑤ AI와 나

AI에게 맡긴 일 — 기존 포트폴리오 분리, WebAuthn 구현, 가상 인증기 자동 시험과 증거 정리.

내가 직접 판단한 일 — 소개·프로젝트는 유지하고 실명과 식별 사진은 제외했다. 마지막 키는 삭제할 수 없도록 했다.

AI 제안을 따르지 않은 일 — 없다. 마지막 키 삭제 방지 제안을 채택했다. 경고만 표시하고 지울 수 있게 하면 모든 키를 잃을 때 기존 노트에 다시 들어갈 수 없기 때문이다.

## ⑥ 아직 못 막은 것

사용 가능한 인증기를 모두 잃으면 계정을 복구할 수 없다. 미리 독립된 인증기에 예비 키를 등록해야 한다. 등록 요청에 대한 사용자별 속도 제한도 없어 반복 요청으로 저장소가 소모될 수 있다.

## 짧은 확인 방법

어디로 가나요 — https://folio-passkey-lab-t08.hummingsnipe9.chatgpt.site/

무엇을 하나요 — 비공개 노트 선택 → 새 보관함 만들기와 키 이름 입력 → 패스키 등록 및 기기 확인. 공개 소개만 확인할 때는 이 과정이 필요 없다.

통과 기준 — 공개 소개는 즉시 열리고 본인 확인 뒤에는 노트 3개와 패스키 목록이 보인다.

실패 화면 — 인증 취소나 실패 안내가 뜨고, 미로그인 상태의 비공개 직접 요청은 401이다.

## 화면 증거

![공개 소개](public.png)

![잠금](locked.png)

![두 키](two-keys.png)

![예비 키 로그인](remaining.png)


## 최종본 확인

f11c49a에서 전화번호 형태의 키 이름을 화면에서 가리고 등록 폼이 닫히는 문제를 수정했다. 인증 서버 로직은 동일하다. 새 Chrome 세션에서 GET / → 200, GET /source → 200, 쿠키 없는 GET /api/private → 401 {"error":"login_required"}를 재확인했다. 두 키 실험은 가상 인증기에서 수행했다.
이후 0f8ca36 버전에서 로그인한 사용자가 스마트폰 패스키 추가를 선택하면 hybrid 연결을 우선 요청하도록 했다. 로컬 Chrome 가상 인증기 시험은 통과했으며 실제 휴대폰 등록 여부는 별도로 확인해야 한다.

## ④ 추가 검증 · 실제 PC에서 예비 키로 재로그인

Chrome에서 기존 보관함에 Google 비밀번호 관리자를 선택해 ‘Google 예비 키’를 추가했다. 화면에 ‘패스키를 등록했습니다.’가 표시됐고 등록 목록에 기존 키(2026. 12. 21.)와 Google 예비 키(2026. 12. 22.)가 함께 나타났다.

로그아웃 후 노트가 사라지고 ‘패스키로 로그인’ 버튼이 표시됐다. 이 버튼을 눌러 Google Password Manager 항목을 선택하니 기존 프로젝트 메모·지원 후보·개인 회고 3건의 내용이 모두 일치했고 키 목록도 2개로 유지됐다. 이 확인은 PC 화면에서 수행했으며 휴대폰에서의 로그인은 확인하지 않았다. 두 키를 보존하기 위해 삭제 후 성공·거절 비교는 위의 별도 가상 인증기 시험 계정에서만 수행했다.
