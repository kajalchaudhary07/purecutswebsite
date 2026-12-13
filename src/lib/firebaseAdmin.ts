import "server-only";

import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export class AdminNotConfiguredError extends Error {
  constructor() {
    super(
      "Firebase Admin is not configured on the server. Add FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_SERVICE_ACCOUNT_BASE64) to the server environment.",
    );
    this.name = "AdminNotConfiguredError";
  }
}

interface RawServiceAccount {
  project_id?: string;
  projectId?: string;
  client_email?: string;
  clientEmail?: string;
  private_key?: string;
  privateKey?: string;
}

function parseServiceAccount(): RawServiceAccount | null {
  const raw = (
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.FIREBASE_SERVICE_ACCOUNT ||
    ""
  ).trim();
  const base64 = (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || "").trim();

  if (!raw && !base64) return null;

  try {
    const text = raw
      ? raw.startsWith("{")
        ? raw
        : Buffer.from(raw, "base64").toString("utf8")
      : Buffer.from(base64, "base64").toString("utf8");

    return JSON.parse(text) as RawServiceAccount;
  } catch (error) {
    console.error(
      "[firebase-admin] Unable to parse service account credentials.",
      error,
    );
    return null;
  }
}

function resolveProjectId(serviceAccount: RawServiceAccount | null) {
  return (
    serviceAccount?.project_id ||
    serviceAccount?.projectId ||
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    process.env.GCLOUD_PROJECT ||
    undefined
  );
}

export function getAdminApp(): App | null {
  const existingApps = getApps();
  if (existingApps.length > 0) return existingApps[0];

  const serviceAccount = parseServiceAccount();
  const projectId = resolveProjectId(serviceAccount);
  const allowApplicationDefault =
    process.env.FIREBASE_USE_ADC === "1" ||
    Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS);

  try {
    const clientEmail =
      serviceAccount?.client_email || serviceAccount?.clientEmail;
    const privateKey =
      serviceAccount?.private_key || serviceAccount?.privateKey;

    if (clientEmail && privateKey) {
      return initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        projectId,
      });
    }

    if (allowApplicationDefault) {
      return initializeApp({
        credential: applicationDefault(),
        projectId,
      });
    }
  } catch (error) {
    console.error("[firebase-admin] Initialization failed.", error);
  }

  return null;
}

export const isFirebaseAdminConfigured = Boolean(getAdminApp());

export function getAdminDb(): Firestore {
  const app = getAdminApp();
  if (!app) throw new AdminNotConfiguredError();

  const firestore = getFirestore(app);
  try {
    firestore.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Settings can only be applied once per instance.
  }
  return firestore;
}

export function getAdminAuth(): Auth {
  const app = getAdminApp();
  if (!app) throw new AdminNotConfiguredError();
  return getAuth(app);
}
