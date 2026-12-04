"use client";

import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

// Hard constraint: keep this exact narrow scope so the app only accesses files it created.
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const AUTH_STORAGE_KEY = "budget_tracker_google_auth";

interface StoredAuthSession {
  token: string;
  expiresAt: number;
}

function saveStoredToken(accessToken: string, expiresInSeconds?: number): void {
  try {
    const ttlSeconds =
      typeof expiresInSeconds === "number" && Number.isFinite(expiresInSeconds)
        ? expiresInSeconds
        : 3600;
    // Subtract a 60s safety buffer when TTL allows so nearly-expired tokens aren't restored
    const effectiveTtl = ttlSeconds > 90 ? ttlSeconds - 60 : ttlSeconds;
    const payload: StoredAuthSession = {
      token: accessToken,
      expiresAt: Date.now() + Math.max(0, effectiveTtl) * 1000,
    };
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors in restricted browser privacy modes
  }
}

function readStoredToken(): string | null {
  try {
    const raw = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (
      typeof parsed.token !== "string" ||
      parsed.token === "" ||
      typeof parsed.expiresAt !== "number" ||
      Date.now() >= parsed.expiresAt
    ) {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    return parsed.token;
  } catch {
    return null;
  }
}

function clearStoredToken(): void {
  try {
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClientError {
  type?: string;
  message?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: GoogleTokenClientError) => void;
  }) => GoogleTokenClient;
  revoke?: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

export interface UseGoogleAuthResult {
  token: string | null;
  isReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  sessionExpired: boolean;
  initGoogle: () => void;
  handleScriptError: () => void;
  signIn: () => void;
  signOut: () => void;
  handleSessionExpired: () => void;
  clearAuthError: () => void;
}

/**
 * Custom hook wrapping Google Identity Services (GIS) OAuth 2.0 token client.
 * Stores the short-lived (~1 hour) access token in tab-scoped sessionStorage
 * so refreshing the page keeps you signed in until logout, expiry, or tab close.
 */
export function useGoogleAuth(): UseGoogleAuthResult {
  const tokenClientRef = useRef<GoogleTokenClient | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Read the public client ID injected at build time from .env.local
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  // Restore a non-expired token from sessionStorage after hydration
  useEffect(() => {
    const saved = readStoredToken();
    if (saved) {
      startTransition(() => {
        setToken(saved);
      });
    }
  }, []);

  /**
   * Initializes the GIS token client once the external script is ready.
   * Called from <Script onReady={initGoogle} />.
   */
  const initGoogle = useCallback(() => {
    if (!clientId) {
      setAuthError(
        "Missing NEXT_PUBLIC_GOOGLE_CLIENT_ID in .env.local. Restart the dev server after setting it."
      );
      return;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      return;
    }

    tokenClientRef.current = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_FILE_SCOPE,
      callback: (response) => {
        setIsSigningIn(false);

        if (response.error) {
          setAuthError(
            response.error_description ||
              `Google sign-in failed (${response.error}).`
          );
          return;
        }

        if (!response.access_token) {
          setAuthError("Google sign-in did not return an access token.");
          return;
        }

        saveStoredToken(response.access_token, response.expires_in);
        setToken(response.access_token);
        setAuthError(null);
        setSessionExpired(false);
      },
      error_callback: (err) => {
        setIsSigningIn(false);
        if (err.type === "popup_failed_to_open") {
          setAuthError(
            "Sign-in popup was blocked by your browser. Please allow popups and try again."
          );
        } else if (err.type !== "popup_closed") {
          setAuthError(err.message || "Google sign-in could not be completed.");
        }
      },
    });

    setIsReady(true);
  }, [clientId]);

  const handleScriptError = useCallback(() => {
    setAuthError(
      "Could not load Google Sign-In script. Check your internet connection or ad blocker."
    );
  }, []);

  /**
   * Opens the Google OAuth consent / account-picker popup.
   * Using `prompt: "select_account"` lets multiple Google users switch accounts cleanly.
   */
  const signIn = useCallback(() => {
    if (!tokenClientRef.current) {
      initGoogle();
    }

    if (!tokenClientRef.current) {
      setAuthError(
        "Google Sign-In is still loading. Please try again in a moment."
      );
      return;
    }

    setAuthError(null);
    setSessionExpired(false);
    setIsSigningIn(true);
    tokenClientRef.current.requestAccessToken({ prompt: "select_account" });
  }, [initGoogle]);

  /**
   * Signs out locally, clears sessionStorage, and revokes the access token when available.
   */
  const signOut = useCallback(() => {
    if (token && window.google?.accounts?.oauth2?.revoke) {
      try {
        window.google.accounts.oauth2.revoke(token, () => {});
      } catch {
        // Revocation failure should never block local sign-out
      }
    }

    clearStoredToken();
    setToken(null);
    setAuthError(null);
    setSessionExpired(false);
    setIsSigningIn(false);
  }, [token]);

  /**
   * Called whenever Google Drive responds with HTTP 401 (expired/revoked access token).
   * Clears the stale token so the user is prompted with a friendly re-login message.
   */
  const handleSessionExpired = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setIsSigningIn(false);
    setSessionExpired(true);
    setAuthError("Session expired, sign in again");
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setSessionExpired(false);
  }, []);

  return {
    token,
    isReady,
    isSigningIn,
    authError,
    sessionExpired,
    initGoogle,
    handleScriptError,
    signIn,
    signOut,
    handleSessionExpired,
    clearAuthError,
  };
}
