/**
 * PKCE (RFC 7636) + state — "code" (нэг удаагийн ID) горимд ашиглана.
 * code_verifier зөвхөн browser-т (QR: memory, redirect: sessionStorage) үлдэнэ.
 */

export const STORAGE_PREFIX = "authmn:";
const SSO_KEY = `${STORAGE_PREFIX}sso:`;
/** sessionStorage-д хадгалсан verifier-ийн хугацаа (ms) */
const PENDING_TTL_MS = 15 * 60 * 1000;

export interface AuthMnPkce {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}

function base64url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function getCrypto(): Crypto {
  const c = typeof globalThis !== "undefined" ? (globalThis as { crypto?: Crypto }).crypto : undefined;
  if (!c?.getRandomValues || !c.subtle) {
    throw new Error("Web Crypto (crypto.subtle) боломжгүй байна — HTTPS (эсвэл localhost) дээр ажиллуулна уу.");
  }
  return c;
}

function randomBase64url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  getCrypto().getRandomValues(bytes);
  return base64url(bytes);
}

/** 64 тэмдэгттэй code_verifier (48 random byte → base64url) */
export function createCodeVerifier(): string {
  return randomBase64url(48);
}

/** code_challenge = base64url(SHA-256(verifier)) — 43 тэмдэгт */
export async function createCodeChallenge(verifier: string): Promise<string> {
  const digest = await getCrypto().subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/** Санамсаргүй state (CSRF хамгаалалт) */
export function createState(): string {
  return randomBase64url(24);
}

/** verifier + challenge + state-ийг нэг дор үүсгэнэ */
export async function createPkce(): Promise<AuthMnPkce> {
  const codeVerifier = createCodeVerifier();
  const codeChallenge = await createCodeChallenge(codeVerifier);
  return { codeVerifier, codeChallenge, state: createState() };
}

/* ------------------------------------------------------------------ */
/* Redirect горимын sessionStorage                                     */
/* ------------------------------------------------------------------ */

type Pending = { v: string; t: number };

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/** Хугацаа нь дууссан хуучин бичлэгүүдийг цэвэрлэнэ */
function purgeExpired(s: Storage): void {
  const now = Date.now();
  for (let i = s.length - 1; i >= 0; i--) {
    const key = s.key(i);
    if (!key || !key.startsWith(SSO_KEY)) continue;
    try {
      const p = JSON.parse(s.getItem(key) || "null") as Pending | null;
      if (!p || typeof p.t !== "number" || now - p.t > PENDING_TTL_MS) s.removeItem(key);
    } catch {
      s.removeItem(key);
    }
  }
}

/** Redirect хийхээс өмнө verifier-ийг state-ээр нь хадгална */
export function savePendingSso(state: string, codeVerifier: string): void {
  const s = storage();
  if (!s) throw new Error("sessionStorage боломжгүй байна.");
  purgeExpired(s);
  s.setItem(SSO_KEY + state, JSON.stringify({ v: codeVerifier, t: Date.now() } satisfies Pending));
}

/** Callback дээр state-ээр verifier-ийг авч, storage-оос устгана (нэг л удаа) */
export function takePendingSso(state: string): string | null {
  const s = storage();
  if (!s || !state) return null;
  const key = SSO_KEY + state;
  const raw = s.getItem(key);
  s.removeItem(key);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Pending;
    if (!p?.v || typeof p.t !== "number" || Date.now() - p.t > PENDING_TTL_MS) return null;
    return p.v;
  } catch {
    return null;
  }
}
