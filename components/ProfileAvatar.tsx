"use client";

import Image from "next/image";
import { useState } from "react";
import { DriveUserProfile } from "@/lib/drive";

interface ProfileAvatarProps {
  user?: DriveUserProfile | null;
  size?: number;
}

/**
 * Renders the user's Google profile image with an initial-letter fallback
 * if no photo is available or the image fails to load.
 */
export function ProfileAvatar({ user, size = 28 }: ProfileAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const photoUrl = user?.photoLink;
  const showImage = Boolean(photoUrl && failedUrl !== photoUrl);
  const initialSource = user?.displayName || user?.emailAddress || "G";
  const initial = initialSource.trim().charAt(0).toUpperCase() || "G";

  if (showImage && photoUrl) {
    return (
      <Image
        src={photoUrl}
        alt={user?.displayName || "Google profile"}
        width={size}
        height={size}
        unoptimized
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(photoUrl)}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-blue-600/85 text-xs font-semibold text-white ring-1 ring-white/75 dark:bg-blue-500/80 dark:ring-white/20"
    >
      {initial}
    </span>
  );
}
