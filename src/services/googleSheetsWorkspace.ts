export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

export interface GoogleWorkspaceUser {
  email?: string | null;
  displayName?: string | null;
}

// Cache the access token in memory only (never in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;

export const initGoogleSheetsAuth = (
  _onAuthSuccess?: (user: GoogleWorkspaceUser, token: string) => void,
  onAuthFailure?: () => void,
) => {
  cachedAccessToken = null;
  if (onAuthFailure) {
    onAuthFailure();
  }
  return () => {};
};

export const signInWithGoogleForSheets = async (): Promise<{
  user: GoogleWorkspaceUser;
  accessToken: string;
} | null> => {
  throw new Error(
    'Google Workspace OAuth is not configured in this environment. You can still sync public Google Sheet CSV links or export the 4-tab CSV files below.',
  );
};

export const getGoogleSheetsAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const signOutGoogleSheets = async (): Promise<void> => {
  cachedAccessToken = null;
};

export function extractSpreadsheetIdFromUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) {
    return match[1];
  }
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}
