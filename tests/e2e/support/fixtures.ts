import path from "node:path";
import { AUTH_DIR } from "./db";

/** Saved sign-in sessions created by global-setup.ts. Use with `test.use({ storageState: asAdmin })`. */
export const asAdmin = path.join(AUTH_DIR, "admin.json");
export const asViewer = path.join(AUTH_DIR, "viewer.json");
