import { getStore } from "@netlify/blobs";
import { handleTodos } from "../lib/todos.mjs";

export default async (req) => {
  // Strong consistency: always read the newest saved list, so a deleted task cannot come back from a stale copy.
  const s = getStore({ name: "duckett-hub", consistency: "strong" });
  const store = {
    get: (k) => s.get(k, { type: "json" }),
    set: (k, v) => s.setJSON(k, v),
  };
  return handleTodos(req, store);
};

export const config = { path: "/api/todos" };
