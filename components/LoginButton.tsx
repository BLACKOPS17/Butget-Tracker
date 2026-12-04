"use client";

interface LoginButtonProps {
  isSignedIn: boolean;
  isReady: boolean;
  isSigningIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

/**
 * Displays either the Google Sign-In button or the Sign-Out button.
 */
export function LoginButton({
  isSignedIn,
  isReady,
  isSigningIn,
  onSignIn,
  onSignOut,
}: LoginButtonProps) {
  if (!isSignedIn) {
    return (
      <button
        type="button"
        onClick={onSignIn}
        disabled={!isReady || isSigningIn}
        className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSigningIn
          ? "Signing in..."
          : isReady
            ? "Sign in with Google"
            : "Loading Google Sign-In..."}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onSignOut}
      className="inline-flex items-center justify-center rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
    >
      Sign out
    </button>
  );
}
