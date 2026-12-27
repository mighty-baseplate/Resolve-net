import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

if (!process.env.TEST_DATABASE_URL) {
  throw new Error("Set TEST_DATABASE_URL to an empty Postgres database and run db:push on it first.");
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.AUTHORITY_INVITE_CODE = "city-hall";
process.env.LOGIN_LIMIT = "1000";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const PASSWORD = "correct horse";

let base = "";
let close = async () => {};
const uploaded: string[] = [];

before(async () => {
  const { createApp } = await import("../server/app");
  const { pool } = await import("../server/db");
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  };
});

after(async () => {
  uploaded.forEach((url) => rmSync(`.${url}`, { force: true }));
  await close();
});

// A browser with its own cookie.
function visitor() {
  let cookie = "";
  return async (method: string, path: string, body?: unknown) => {
    const form = body instanceof FormData;
    const res = await fetch(base + path, {
      method,
      headers: { cookie, ...(body && !form ? { "Content-Type": "application/json" } : {}) },
      body: form ? body : body ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const text = await res.text();
    return { status: res.status, text, json: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : null };
  };
}

const newName = () => `u-${randomUUID().slice(0, 12)}`;

async function member(extra: object = {}) {
  const ask = visitor();
  const username = newName();
  const res = await ask("POST", "/api/register", { username, password: PASSWORD, ...extra });
  assert.equal(res.status, 201, res.text);
  return { ask, username, user: res.json };
}

function file(data: Buffer, name: string, type: string) {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(data)], { type }), name);
  return form;
}

async function upload(ask: ReturnType<typeof visitor>) {
  const res = await ask("POST", "/api/upload", file(PNG, "hole.png", "image/png"));
  assert.equal(res.status, 200, res.text);
  uploaded.push(res.json.url);
  return res.json.url as string;
}

async function report(ask: ReturnType<typeof visitor>) {
  const res = await ask("POST", "/api/issues", {
    title: "Pothole",
    description: "Deep one",
    address: "MG Road",
    location: { lat: 18.52, lng: 73.86 },
    imageUrl: await upload(ask),
  });
  assert.equal(res.status, 201, res.text);
  return res.json;
}

test("the password hash never leaves the server", async () => {
  const { ask, username, user } = await member();
  assert.deepEqual(Object.keys(user).sort(), ["id", "role", "username"]);
  for (const res of [await ask("GET", "/api/user"), await ask("POST", "/api/login", { username, password: PASSWORD })]) {
    assert.equal(res.status, 200);
    assert.ok(!res.text.includes("password"));
  }
});

test("an authority account needs the invite code", async () => {
  const refused = await visitor()("POST", "/api/register", { username: newName(), password: PASSWORD, role: "authority" });
  assert.equal(refused.status, 403);
  const wrong = { username: newName(), password: PASSWORD, role: "authority", inviteCode: "guess" };
  assert.equal((await visitor()("POST", "/api/register", wrong)).status, 403);
  assert.equal((await member({ role: "authority", inviteCode: "city-hall" })).user.role, "authority");
  assert.equal((await member()).user.role, "resident");
});

test("bad sign-ups and logins get a clear answer", async () => {
  const { username } = await member();
  const ask = visitor();
  assert.equal((await ask("POST", "/api/register", { username, password: PASSWORD })).status, 409);
  assert.match((await ask("POST", "/api/register", { username: newName(), password: "short" })).json.message, /8 characters/);
  assert.equal((await ask("POST", "/api/register")).status, 400);
  assert.equal((await ask("POST", "/api/login", { username, password: "wrong" })).status, 401);
  assert.equal((await ask("GET", "/api/user")).status, 401);
});

test("logging out ends the session", async () => {
  const { ask } = await member();
  assert.equal((await ask("POST", "/api/logout")).status, 200);
  assert.equal((await ask("GET", "/api/issues")).status, 401);
});

test("uploads need a login and a real image", async () => {
  assert.equal((await visitor()("POST", "/api/upload", file(PNG, "a.png", "image/png"))).status, 401);

  const { ask } = await member();
  const page = Buffer.from("<script>alert(1)</script>");
  assert.equal((await ask("POST", "/api/upload", file(page, "evil.html", "image/png"))).status, 400);
  const big = await ask("POST", "/api/upload", file(Buffer.alloc(6 * 1024 * 1024), "big.png", "image/png"));
  assert.match(big.json.message, /5 MB/);

  const renamed = await ask("POST", "/api/upload", file(PNG, "evil.html", "image/png"));
  uploaded.push(renamed.json.url);
  assert.match(renamed.json.url, /^\/uploads\/[\w-]+\.png$/);
  assert.ok(existsSync(`.${renamed.json.url}`));
  const served = await fetch(base + renamed.json.url);
  assert.equal(served.headers.get("content-type"), "image/png");
  assert.equal(served.headers.get("x-content-type-options"), "nosniff");
});

test("an issue keeps its address and checks its fields", async () => {
  const { ask, user } = await member();
  const issue = await report(ask);
  assert.equal(issue.address, "MG Road");
  assert.equal(issue.userId, user.id);
  assert.equal(issue.status, "reported");

  const good = { title: "t", description: "d", address: "a", location: { lat: 0, lng: 0 }, imageUrl: issue.imageUrl };
  assert.equal((await ask("POST", "/api/issues", good)).status, 201);
  for (const bad of [
    { title: "" },
    { location: { lat: 91, lng: 0 } },
    { location: undefined },
    { imageUrl: "https://example.com/track.png" },
  ]) {
    assert.equal((await ask("POST", "/api/issues", { ...good, ...bad })).status, 400, JSON.stringify(bad));
  }
});

test("one person has one vote", async () => {
  const [a, b] = [await member(), await member()];
  const { id } = await report(a.ask);
  const vote = (who: typeof a, increment: boolean) => who.ask("POST", `/api/issues/${id}/vote`, { increment });

  await Promise.all(Array.from({ length: 8 }, () => vote(a, true)));
  assert.equal((await vote(a, true)).json.votes, 1);
  assert.equal((await vote(b, true)).json.votes, 2);
  assert.deepEqual([(await vote(a, false)).json.votes, (await vote(a, false)).json.votes], [1, 1]);

  const seenBy = async (who: typeof a) => (await who.ask("GET", "/api/issues")).json.find((i: any) => i.id === id);
  assert.equal((await seenBy(a)).hasVoted, false);
  assert.equal((await seenBy(b)).hasVoted, true);
});

test("only an authority changes the status", async () => {
  const resident = await member();
  const authority = await member({ role: "authority", inviteCode: "city-hall" });
  const { id } = await report(resident.ask);
  assert.equal((await resident.ask("PATCH", `/api/issues/${id}/status`, { status: "resolved" })).status, 403);
  assert.equal((await authority.ask("PATCH", `/api/issues/${id}/status`, { status: "gone" })).status, 400);
  assert.equal((await authority.ask("PATCH", `/api/issues/${id}/status`, { status: "resolved" })).json.status, "resolved");
});

test("unknown issues, ids and routes do not crash the server", async () => {
  const { ask } = await member();
  assert.equal((await ask("POST", "/api/issues/2147483647/vote", { increment: true })).status, 404);
  assert.equal((await ask("POST", "/api/issues/abc/vote", { increment: true })).status, 400);
  assert.equal((await ask("GET", "/api/nothing")).status, 404);
  assert.equal((await ask("GET", "/api/user")).status, 200);
});
