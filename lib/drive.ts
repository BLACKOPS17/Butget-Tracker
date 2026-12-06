import {
  BudgetData,
  createEmptyBudgetData,
  getCurrentMonthKey,
  migrateBudgetData,
} from "@/lib/budget";

const DRIVE_ABOUT_API = "https://www.googleapis.com/drive/v3/about";
const DRIVE_FILES_API = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";
const BUDGET_FILE_NAME = "budget.json";

/**
 * Custom error class for Google Drive API failures.
 * Storing the HTTP status code lets the UI detect 401 (expired token) cleanly.
 */
export class DriveApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "DriveApiError";
    this.status = status;
  }
}

export interface LoadBudgetResult {
  data: BudgetData;
  fileId: string;
  created: boolean;
  migrated: boolean;
}

export interface SaveBudgetResult {
  fileId: string;
}

export interface DriveUserProfile {
  displayName: string;
  emailAddress: string;
  photoLink?: string;
}

/**
 * Fetches the signed-in user's Google name, email, and photo via Drive's
 * `about.get` endpoint (compatible with the narrow `drive.file` scope).
 */
export async function fetchDriveUserProfile(
  token: string
): Promise<DriveUserProfile | null> {
  const params = new URLSearchParams({
    fields: "user(displayName,emailAddress,photoLink)",
  });

  const response = await fetch(`${DRIVE_ABOUT_API}?${params.toString()}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  await ensureDriveOk(response, "load Google profile");

  const payload = (await response.json()) as {
    user?: {
      displayName?: string;
      emailAddress?: string;
      photoLink?: string;
    };
  };

  const user = payload.user;
  if (!user) return null;

  const emailAddress = user.emailAddress?.trim() ?? "";
  const rawName = user.displayName?.trim() ?? "";
  const displayName =
    rawName || (emailAddress ? emailAddress.split("@")[0] : "Google User");

  const rawPhoto = user.photoLink?.trim();
  const photoLink = rawPhoto
    ? rawPhoto.startsWith("//")
      ? `https:${rawPhoto}`
      : rawPhoto
    : undefined;

  return {
    displayName,
    emailAddress,
    photoLink,
  };
}

/**
 * Checks a fetch Response from Google Drive and throws a DriveApiError
 * with a human-readable message if the request failed.
 */
async function ensureDriveOk(
  response: Response,
  action: string
): Promise<void> {
  if (response.ok) return;

  let detail = response.statusText || `HTTP ${response.status}`;
  try {
    const body = (await response.json()) as {
      error?: { message?: string };
    };
    if (body?.error?.message) {
      detail = body.error.message;
    }
  } catch {
    // Ignore JSON parse failure on non-JSON error responses
  }

  throw new DriveApiError(`Failed to ${action}: ${detail}`, response.status);
}

/**
 * Searches the signed-in user's Google Drive for `budget.json`.
 * Because our OAuth scope is `drive.file`, Drive only returns files
 * that this app created or opened for the current user.
 */
async function findBudgetFileId(token: string): Promise<string | null> {
  const params = new URLSearchParams({
    q: `name = '${BUDGET_FILE_NAME}' and trashed = false`,
    fields: "files(id, name, modifiedTime)",
    orderBy: "modifiedTime desc",
    pageSize: "10",
  });

  const response = await fetch(`${DRIVE_FILES_API}?${params.toString()}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  await ensureDriveOk(response, "search Google Drive for budget.json");

  const result = (await response.json()) as {
    files?: Array<{ id?: string; name?: string }>;
  };

  const firstFile = result.files?.[0];
  return firstFile?.id ?? null;
}

/**
 * Creates a brand-new `budget.json` file in the user's Google Drive root
 * using a multipart/related upload (metadata + JSON content in one request).
 */
async function createBudgetFile(
  token: string,
  data: unknown
): Promise<string> {
  const metadata = {
    name: BUDGET_FILE_NAME,
    mimeType: "application/json",
  };

  // Unique boundary string separating the metadata part and the file body part
  const boundary = `budget_tracker_${crypto.randomUUID()}`;
  const jsonContent = JSON.stringify(data, null, 2);

  const multipartBody = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    jsonContent,
    `--${boundary}--`,
  ].join("\r\n");

  const response = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  await ensureDriveOk(response, "create budget.json in Google Drive");

  const created = (await response.json()) as { id?: string };
  if (!created.id) {
    throw new DriveApiError(
      "Google Drive created budget.json but did not return a file ID.",
      500
    );
  }

  return created.id;
}

/**
 * Updates an existing `budget.json` file in Google Drive by its fileId.
 */
async function updateBudgetFile(
  token: string,
  fileId: string,
  data: unknown
): Promise<string> {
  const response = await fetch(
    `${DRIVE_UPLOAD_API}/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify(data, null, 2),
    }
  );

  await ensureDriveOk(response, "update budget.json in Google Drive");

  const updated = (await response.json()) as { id?: string };
  return updated.id ?? fileId;
}

/**
 * Loads `budget.json` from the user's Google Drive.
 * - Creates a fresh monthly `budget.json` if none exists yet.
 * - Automatically migrates legacy `{ salary, expenses }` files into the current month.
 */
export async function loadData(token: string): Promise<LoadBudgetResult> {
  const currentMonth = getCurrentMonthKey();
  const existingId = await findBudgetFileId(token);

  if (!existingId) {
    const initialData = createEmptyBudgetData(currentMonth);
    const newFileId = await createBudgetFile(token, initialData);
    return {
      data: initialData,
      fileId: newFileId,
      created: true,
      migrated: false,
    };
  }

  // `alt=media` tells Drive to return the raw file content instead of file metadata
  const response = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(existingId)}?alt=media`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  await ensureDriveOk(response, "download budget.json from Google Drive");

  const text = await response.text();
  if (text.trim() === "") {
    return {
      data: createEmptyBudgetData(currentMonth),
      fileId: existingId,
      created: false,
      migrated: false,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new DriveApiError(
      "Your budget.json file in Google Drive does not contain valid JSON.",
      422
    );
  }

  const migratedResult = migrateBudgetData(parsed, currentMonth);

  return {
    data: migratedResult.data,
    fileId: existingId,
    created: false,
    migrated: migratedResult.migrated,
  };
}

/**
 * Saves budget data back to `budget.json` in the user's Google Drive.
 * Looks up the file if `knownFileId` is omitted (or if the cached ID disappeared).
 */
export async function saveData(
  token: string,
  data: BudgetData,
  knownFileId?: string | null
): Promise<SaveBudgetResult> {
  let targetFileId = knownFileId ?? (await findBudgetFileId(token));

  if (!targetFileId) {
    const newFileId = await createBudgetFile(token, data);
    return { fileId: newFileId };
  }

  try {
    const updatedId = await updateBudgetFile(token, targetFileId, data);
    return { fileId: updatedId };
  } catch (err) {
    // If the file was deleted in Drive between load and save, recreate it safely
    if (err instanceof DriveApiError && err.status === 404) {
      targetFileId = await findBudgetFileId(token);
      if (targetFileId) {
        const updatedId = await updateBudgetFile(token, targetFileId, data);
        return { fileId: updatedId };
      }
      const newFileId = await createBudgetFile(token, data);
      return { fileId: newFileId };
    }
    throw err;
  }
}
