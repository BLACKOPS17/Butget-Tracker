"use client";

import { ProfileAvatar } from "@/components/ProfileAvatar";
import { DriveUserProfile } from "@/lib/drive";

interface LoginButtonProps {
  isSignedIn: boolean;
  isReady: boolean;
  isSigningIn: boolean;
  user?: DriveUserProfile | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

/**
 * Displays either the Google Sign-In button or the signed-in account pill
 * (profile image, name, email, and Sign out button).
 */
export function LoginButton({
  isSignedIn,
  isReady,
  isSigningIn,
  user,
  onSignIn,
  onSignOut,
}: LoginButtonProps) {
  if (!isSignedIn) {
    return (
      <button
        type="button"
        onClick={onSignIn}
        disabled={!isReady || isSigningIn}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600/90 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm shadow-blue-600/25 backdrop-blur-sm transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSigningIn
          ? "Signing in..."
          : isReady
            ? "Sign in with Google"
            : "Loading Google Sign-In..."}
      </button>
    );
  }

  const tooltip = user
    ? [user.displayName, user.emailAddress].filter(Boolean).join(" — ")
    : "Signed in with Google";

  return (
    <div
      title={tooltip}
      className="glass-subsurface inline-flex items-center gap-2 rounded-full py-1 pl-1.5 pr-1.5"
    >
      <ProfileAvatar user={user} size={26} />
      <div className="min-w-0 max-w-[165px] text-left leading-tight">
        <p className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
          {user?.displayName || "Signed in"}
        </p>
        {user?.emailAddress && (
          <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
            {user.emailAddress}
          </p>
        )}
      </div>
      <span
        aria-hidden="true"
        className="h-4 w-px bg-slate-300/70 dark:bg-white/15"
      />
      <button
        type="button"
        onClick={onSignOut}
        className="rounded-full px-2 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-500/12 dark:text-red-400 dark:hover:bg-red-500/15"
      >
        Sign out
      </button>
    </div>
  );
}
