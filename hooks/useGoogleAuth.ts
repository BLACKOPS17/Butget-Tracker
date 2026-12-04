"use client";

import { useCallback, useRef, useState } from "react";

// Hard constraint: keep this exact narrow scope so the app only accesses files it created.
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

interface GoogleTokenResponse {
  access_token?: string;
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
 * Everything runs purely in the browser; the access token lives only in memory.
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

        setToken(response.access_token);
        setAuthError(null);
        setSessionExpired(false);
      },
      error_callback: (err) => {
        setIsSigningIn(false);
        // Ignore silent popup closure only? No, let user know cleanly if popup was blocked/closed.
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
      setAuthError("Google Sign-In is still loading. Please try again in a moment.");
      return;
    }

    setAuthError(null);
    setSessionExpired(false);
    setIsSigningIn(true);
    tokenClientRef.current.requestAccessToken({ prompt: "select_account" });
  }, [initGoogle]);

  /**
   * Signs out locally and revokes the current short-lived access token when available.
   */
  const signOut = useCallback(() => {
    if (token && window.google?.accounts?.oauth2?.revoke) {
      try {
        window.google.accounts.oauth2.revoke(token, () => {});
      } catch {
        // Revocation failure should never block local sign-out
      }
    }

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
