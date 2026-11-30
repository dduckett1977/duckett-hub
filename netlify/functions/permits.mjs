import { getStore } from "@netlify/blobs";
import { handle } from "../lib/core.mjs";

export default async (req) => {
  const s = getStore("duckett-hub");
  const store = {
    get: (k) => s.get(k, { type: "json" }),
    set: (k, v) => s.setJSON(k, v),
  };
  return handle(req, store);
};

export const config = { path: "/api/permits" };
