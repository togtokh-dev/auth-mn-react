# auth-mn-react

**Sign in with Auth.mn** — Google Pay / Sign in with Google шиг бүх project дээр нэг л component.
Tailwind, HeroUI зэргээс хамааралгүй (CSS-ээ өөрөө inject хийнэ). Next.js App Router, Vite аль алинд ажиллана.

```bash
npm i auth-mn-react
```

## 1. Redirect + QR нэг мөрөнд (санал болгох)

```tsx
import { AuthMnLoginRow, useAuthMnCallback } from "auth-mn-react";

function LoginPage() {
  // auth.mn-ээс ?authToken= буцаж ирэхэд нэг удаа дуудагдана
  useAuthMnCallback((token) => loginWithToken(token));

  return (
    <AuthMnLoginRow
      qr={{ desc: "mashin.center", onSuccess: (token) => loginWithToken(token) }}
    />
  );
}
```

```
[ (A) Auth.mn-ээр нэвтрэх | G f S ] [▦]
```

- Товчны баруун талын `G f S` лого нь Auth.mn-ээр Google / Facebook / Steam зэрэг бүх 3rd party нэвтрэлт орж ирдгийг ойлгуулна (`button.providers` — default `["google","facebook","steam"]`, `[]` бол нуугдана).
- Баруун талын дөрвөлжин QR icon дарвал modal-д QR гарна (`qrDisplay="icon"`, default).
- `qrDisplay="inline"` — QR кодыг шууд харуулна (`qrSize` px, `hint` тайлбар доор нь); `qrDisplay="button"` — "QR-аар нэвтрэх" гэсэн 4/12 товч.

## 2. Тус тусад нь

```tsx
<AuthMnButton theme="dark" size="lg" buttonType="continue" />
<AuthMnButton theme="light" buttonType="plain" />          // зөвхөн лого + Auth.mn
<AuthMnButton redirectUrl="https://my.site/login" />

<AuthMnButton providers={[]} />                            // 3rd party логогүй

<AuthMnQrButton onSuccess={(t) => loginWithToken(t)} iconOnly />
<AuthMnQrButton onSuccess={(t) => loginWithToken(t)} display="inline" qrSize={120} />  // QR шууд
```

| Prop | Утга |
|---|---|
| `theme` | `dark` (default) · `light` · `outline` |
| `size` | `sm` 36px · `md` 44px · `lg` 52px |
| `buttonType` | `signin` · `continue` · `login` · `plain` |
| `radius` | px, default 10 |
| `providers` | `AuthMnButton` — `("google"\|"facebook"\|"steam"\|"apple")[]`, default `["google","facebook","steam"]` |
| `display` / `qrSize` | `AuthMnQrButton` — `button` (default, modal) · `inline` (QR шууд, px default 96) |
| `authUrl` / `apiUrl` | default `https://auth.mn` / `https://api.auth.mn` (staging бол сольж өгнө) |

## Code mode (recommended)

Token-ийг browser руу дамжуулахгүй — Auth.mn нэг удаагийн **code** (богино хугацаатай ID) өгч, таны **backend** түүнийг client_id/secret + PKCE-ээр token болгож солино. Шинэ props өгөхгүй бол бүх зүйл хуучнаараа (`?authToken=`, QR `onSuccess(token)`) ажиллана.

**Шаардлага**

1. Auth.mn admin дээр апп (client) бүртгэлтэй, `client_id` авсан байх.
2. Redirect ашиглах бол `redirect_uri`-г Auth.mn admin-д бүртгэнэ — **яг тэнцүү** (scheme, host, port, path, trailing slash бүгд) таарах ёстой.
3. Хэрэглэгч auth.mn дээр **SSO-г идэвхжүүлсэн** (Google Authenticator / TOTP 2FA тохируулсан) байх.
4. Хуудас HTTPS (эсвэл localhost) дээр ажиллах — PKCE-д `crypto.subtle` хэрэгтэй.

```tsx
import { AuthMnLoginRow, useAuthMnCallback, type AuthMnCodeResult } from "auth-mn-react";

const CLIENT_ID = "your-client-id";
const REDIRECT_URI = "https://my.site/login"; // admin-д бүртгэсэнтэй яг адил

async function exchange({ code, codeVerifier }: AuthMnCodeResult) {
  // Өөрийн backend руу — тэнд authMn.sso.exchange({ code, codeVerifier }) дуудна
  await fetch("/api/auth/authmn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, codeVerifier })
  });
}

function LoginPage() {
  // redirect-ээс ?code=…&state=… буцаж ирэхэд (state шалгагдана)
  useAuthMnCallback({ onCode: exchange, onError: (m) => alert(m) });

  return (
    <AuthMnLoginRow
      clientId={CLIENT_ID}
      redirectUri={REDIRECT_URI}
      onCode={exchange}            // QR-аар ирсэн code
      qr={{ desc: "my.site" }}
    />
  );
}
```

Backend (server SDK):

```ts
const { token, user } = await authMn.sso.exchange({ code, codeVerifier });
```

**Урсгал**

- **Redirect** (`AuthMnButton` / `AuthMnLoginRow`, `clientId` + `redirectUri`): browser-т PKCE (`code_verifier` 64 тэмдэгт, `code_challenge = base64url(SHA-256(verifier))`) + `state` үүсгэж, verifier-ийг `sessionStorage`-д (`authmn:` prefix) хадгалаад
  `auth.mn/sso?client_id=…&redirect_uri=…&code_challenge=…&code_challenge_method=S256&state=…` руу явна →
  `redirect_uri?code=…&state=…` буцна → `useAuthMnCallback({ onCode })` state-ийг тулгаад `{ code, codeVerifier, state }` өгч, storage болон URL-ыг цэвэрлэнэ. `?error=` ирвэл `onError`.
- **QR** (`AuthMnQrButton`, `clientId` + `onCode`): socket-оор `login-qr` `{ desc, client_id, code_challenge, state }` илгээнэ → апп дээр зөвшөөрөхөд `login-qr-success` `{ code, state }` ирнэ → state шалгаад `onCode({ code, codeVerifier, state })`. Verifier зөвхөн memory-д.

| Шинэ prop / API | Хаана | Утга |
|---|---|---|
| `clientId` | `AuthMnButton`, `AuthMnQrButton`, `AuthMnLoginRow` | Code горимыг асаана |
| `redirectUri` | `AuthMnButton`, `AuthMnLoginRow` | Бүртгэлтэй redirect_uri (`clientId`-тай хамт) |
| `onCode` | `AuthMnQrButton`, `AuthMnLoginRow` | QR-аар ирсэн `{ code, codeVerifier, state }` |
| `onError` | `AuthMnButton` | PKCE бэлтгэх алдаа (жнь. HTTPS биш) |
| `useAuthMnCallback({ onToken?, onCode?, onError? })` | hook | Options хэлбэр; хуучин `useAuthMnCallback(fn)` хэвээр |
| `redirectToAuthMnSso({ clientId, redirectUri, authUrl? })` | функц | Товчгүйгээр code горимоор redirect |
| `createPkce()` | функц | `{ codeVerifier, codeChallenge, state }` |

`useAuthMnCallback` нь `onCode` өгөөгүй үед `?code=` параметрт огт хүрэхгүй (бусад OAuth-тай зөрчилдөхгүй).

## Урсгал

- **Redirect**: `auth.mn/login?redirect=<таны хуудас>` → нэвтэрсний дараа `<таны хуудас>?authToken=…` буцна → `useAuthMnCallback` барина.
  Хэрэглэгч auth.mn дээр аль хэдийн нэвтэрсэн бол зөвшөөрлийн дэлгэц (consent) гарна.
- **QR**: socket (`/main/v1/socket/connector`) → `login-qr` → QR → Auth.mn аппаар уншуулж зөвшөөрөх → `login-qr-success` → `onSuccess(token)`.

Token-оо `GET https://api.auth.mn/main/v1/auth/user/verify_token` (Bearer) дуудаж баталгаажуулаад хэрэглэгчийн мэдээллээ авна.

## Exports

Everything below is exported from the package root (`import { ... } from "auth-mn-react"`):

| Export | Kind | Notes |
|---|---|---|
| `AuthMnLoginRow` | component | Button + QR in one row (`qrDisplay`: `icon` · `inline` · `button`) |
| `AuthMnButton` | component | "Sign in with Auth.mn" redirect button |
| `AuthMnQrButton` | component | QR login via socket (`display`: `button` modal · `inline`) |
| `useAuthMnCallback(onToken, opts?)` | hook | Reads `?authToken=` on return and cleans the URL |
| `redirectToAuthMn({ authUrl?, redirectUrl? })` | function | Imperative redirect to the Auth.mn login page |
| `currentCleanUrl()` | function | Current page URL without query/hash |
| `AuthMnLogo`, `QrIcon`, `ProviderIcon` | components | SVG icons (brand, QR, 3rd‑party providers) |
| `DEFAULT_AUTH_URL`, `DEFAULT_API_URL`, `DEFAULT_SOCKET_PATH`, `LABELS` | constants | Defaults used by the components |
| `AuthMnButtonProps`, `AuthMnQrButtonProps`, `AuthMnLoginRowProps`, `AuthMnBaseButtonProps`, `AuthMnTheme`, `AuthMnSize`, `AuthMnButtonType`, `ProviderName`, `LogoVariant` | types | Exported TypeScript types |

Peer deps: `react` / `react-dom` (>=17). Runtime deps: `react-qr-code`, `socket.io-client`.

## License

ISC © TOGTOKH.DEV
