function firstError(body) {
  if (!body) return null;
  if (body.errors) return Object.values(body.errors).flat()[0];
  return body.detail || body.title || null;
}

async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, options);
  if (res.status === 204) return null;
  const isJson = (res.headers.get("content-type") || "").includes("json");
  const body = isJson ? await res.json() : null;
  if (!res.ok) {
    const err = new Error(firstError(body) || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return body;
}

const json = (method, data) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export const api = {
  me: () => request("/auth/me"),
  login: (identifier, password) =>
    request("/auth/login", json("POST", { identifier, password })),
  register: (username, email, password) =>
    request("/auth/register", json("POST", { username, email, password })),
  logout: () => request("/auth/logout", { method: "POST" }),

  competitions: () => request("/competitions?pageSize=50"),
  competition: (slug) => request(`/competitions/${slug}`),
  leaderboard: (slug) => request(`/competitions/${slug}/leaderboard`),

  mySubmissions: (slug) => request(`/competitions/${slug}/submissions/mine`),
  submit: (slug, file) => {
    const form = new FormData();
    form.append("file", file);
    return request(`/competitions/${slug}/submissions`, { method: "POST", body: form });
  },
};