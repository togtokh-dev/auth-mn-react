import { useEffect, useRef } from "react";
import { takePendingSso } from "./pkce";
import type { AuthMnCodeResult } from "./types";

export interface UseAuthMnCallbackOptions {
  /** Хуучин горим: `?authToken=` ирэхэд */
  onToken?: (token: string) => void | Promise<void>;
  /**
   * Code горим: `?code=…&state=…` ирэхэд state-ийг sessionStorage-тай тулгаад
   * `{ code, codeVerifier, state }` өгнө → backend-ээрээ `authMn.sso.exchange` хийнэ.
   * Өгөөгүй бол `?code=` параметрт огт хүрэхгүй.
   */
  onCode?: (result: AuthMnCodeResult) => void | Promise<void>;
  /** Code горим: state таараагүй / `?error=` ирсэн үед */
  onError?: (message: string) => void;
  /** Token-ы query параметрийн нэр (default `authToken`) */
  param?: string;
  /** Боловсруулсны дараа URL-аас параметрүүдийг арилгах (default true) */
  cleanUrl?: boolean;
}

/**
 * Auth.mn redirect-ээс буцаж ирэхэд нэг удаа дуудагдаад URL-аас параметрийг цэвэрлэнэ.
 * Next.js / Vite аль алинд ажиллана.
 *
 *   // хуучин горим (?authToken=)
 *   useAuthMnCallback((token) => loginWithToken(token));
 *
 *   // code горим (?code=&state=) — хуучинтай зэрэг ч болно
 *   useAuthMnCallback({ onCode: ({ code, codeVerifier }) => api.post("/auth/sso", { code, codeVerifier }) });
 */
export function useAuthMnCallback(
  onTokenOrOptions: ((token: string) => void | Promise<void>) | UseAuthMnCallbackOptions,
  opts?: UseAuthMnCallbackOptions
): void {
  const handled = useRef(false);
  const o: UseAuthMnCallbackOptions =
    typeof onTokenOrOptions === "function"
      ? { ...opts, onToken: onTokenOrOptions }
      : { ...onTokenOrOptions, ...opts };
  const param = o.param || "authToken";
  const cleanUrl = o.cleanUrl ?? true;

  useEffect(() => {
    if (handled.current || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const clean = (...keys: string[]) => {
      if (!cleanUrl) return;
      keys.forEach((k) => url.searchParams.delete(k));
      window.history.replaceState({}, "", url.pathname + (url.search || "") + url.hash);
    };

    // ── Хуучин горим: ?authToken= ──────────────────────────────────────
    const token = url.searchParams.get(param);
    if (token && o.onToken) {
      handled.current = true;
      clean(param);
      void o.onToken(token);
      return;
    }

    // ── Code горим: ?code=&state= (эсвэл ?error=&state=) — зөвхөн onCode өгсөн үед ──
    if (!o.onCode) return;
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");
    const errorDescription = url.searchParams.get("error_description");
    if (!state || (!code && !error)) return;
    handled.current = true;

    const codeVerifier = takePendingSso(state);
    clean("code", "state", "error", "error_description");
    if (!codeVerifier) {
      o.onError?.("State таарахгүй эсвэл хугацаа дууссан байна. Дахин нэвтэрнэ үү.");
      return;
    }
    if (error || !code) {
      o.onError?.(errorDescription || error || "Нэвтрэлт амжилтгүй.");
      return;
    }
    void o.onCode({ code, codeVerifier, state });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
