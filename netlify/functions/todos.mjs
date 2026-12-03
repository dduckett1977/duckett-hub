import { getStore } from "@netlify/blobs";
import { handleTodos } from "../lib/todos.mjs";

export default async (req) => {
  const s = getStore("duckett-hub");
  const store = {
    get: (k) => s.get(k, { type: "json" }),
    set: (k, v) => s.setJSON(k, v),
  };
  return handleTodos(req, store);
};

export const config = { path: "/api/todos" };
