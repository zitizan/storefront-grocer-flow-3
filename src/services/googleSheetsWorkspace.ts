import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const;

export interface GoogleWorkspaceUser {
  uid?: string;
  email?: string | null;
  displayName?: string | null;
}

const sheetsGoogleProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => sheetsGoogleProvider.addScope(scope));
sheetsGoogleProvider.setCustomParameters({
  prompt: 'select_account consent',
});

// Cache the Google Sheets OAuth access token strictly in memory (never in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let cachedWorkspaceUser: GoogleWorkspaceUser | null = null;
let isSigningIn = false;

type AuthListeners = {
  onSuccess?: (user: GoogleWorkspaceUser, token: string) => void;
  onFailure?: () => void;
};
const activeListeners = new Set<AuthListeners>();

function notifyListeners() {
  activeListeners.forEach((listener) => {
    if (cachedAccessToken && cachedWorkspaceUser) {
      listener.onSuccess?.(cachedWorkspaceUser, cachedAccessToken);
    } else {
      listener.onFailure?.();
    }
  });
}

function toWorkspaceUser(user: User): GoogleWorkspaceUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  };
}

export const initGoogleSheetsAuth = (
  onAuthSuccess?: (user: GoogleWorkspaceUser, token: string) => void,
  onAuthFailure?: () => void,
) => {
  const entry: AuthListeners = {
    onSuccess: onAuthSuccess,
    onFailure: onAuthFailure,
  };
  activeListeners.add(entry);

  const unsubscribeFirebase = onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      cachedWorkspaceUser = cachedWorkspaceUser || toWorkspaceUser(user);
      onAuthSuccess?.(cachedWorkspaceUser, cachedAccessToken);
    } else if (!user) {
      cachedAccessToken = null;
      cachedWorkspaceUser = null;
      if (!isSigningIn) {
        onAuthFailure?.();
      }
    } else if (!isSigningIn) {
      onAuthFailure?.();
    }
  });

  // Immediately sync caller with current in-memory state
  if (cachedAccessToken && cachedWorkspaceUser) {
    onAuthSuccess?.(cachedWorkspaceUser, cachedAccessToken);
  } else {
    onAuthFailure?.();
  }

  return () => {
    activeListeners.delete(entry);
    unsubscribeFirebase();
  };
};

export const signInWithGoogleForSheets = async (): Promise<{
  user: GoogleWorkspaceUser;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, sheetsGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google did not return a spreadsheets access token. Please allow Google Sheets permission in the popup.',
      );
    }
    cachedAccessToken = credential.accessToken;
    cachedWorkspaceUser = toWorkspaceUser(result.user);
    notifyListeners();
    return {
      user: cachedWorkspaceUser,
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleSheetsAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const signOutGoogleSheets = async (): Promise<void> => {
  cachedAccessToken = null;
  cachedWorkspaceUser = null;
  notifyListeners();
};

export function clearExpiredGoogleSheetsToken(): void {
  cachedAccessToken = null;
  notifyListeners();
}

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
