"use client";

import ReactDOM from "react-dom";
import { publicEnv } from "@/lib/env.public";

/**
 * Photos come from Supabase Storage (a different address). Opening that connection early saves a
 * few hundred milliseconds on mobile networks before the first photo can start downloading.
 */
export function PreloadResources() {
  ReactDOM.preconnect(publicEnv.NEXT_PUBLIC_SUPABASE_URL);
  return null;
}
