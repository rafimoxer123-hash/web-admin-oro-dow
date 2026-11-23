import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";
import { requireAuth, requireRole } from "../src/middleware/auth";
import { UserModel } from "../src/models/userModel";

const SECRET = "test-only-auth-secret-long-enough";
type AuthInfo = NonNullable<Awaited<ReturnType<typeof UserModel.authInfoById>>>;
const baseAccount: AuthInfo = {
  constructor: { name: "RowDataPacket" },
  role: "pedagang",
  status: "aktif",
  toko_id: 42,
  auth_version: 5,
};
let account = { ...baseAccount };
let server: Server;
let baseUrl: string;

const app = express();
app.get("/merchant", requireAuth, requireRole("pedagang"), (req, res) => {
  res.json({ role: req.user?.role, tokoId: req.user?.tokoId });
});
app.get("/admin", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ ok: true });
});
app.post("/logout", requireAuth, async (req, res) => {
  await UserModel.revokeSessions(req.user!.id);
  res.json({ ok: true });
});

function token(role: string, authVersion: number, tokoId = 999) {
  return jwt.sign({ id: 1, role, tokoId, authVersion }, SECRET, { expiresIn: "1h" });
}

async function request(path: string, bearer?: string) {
  return fetch(`${baseUrl}${path}`, {
    headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
  });
}

before(async () => {
  process.env.JWT_SECRET = SECRET;
  UserModel.authInfoById = async () => account;
  UserModel.revokeSessions = async () => {
    account = { ...account, auth_version: account.auth_version + 1 };
  };
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind to a TCP port");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  UserModel.authInfoById = originalAuthInfo;
  UserModel.revokeSessions = originalRevokeSessions;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

const originalAuthInfo = UserModel.authInfoById;
const originalRevokeSessions = UserModel.revokeSessions;

test("rejects requests without a token", async () => {
  const response = await request("/merchant");
  assert.equal(response.status, 401);
});

test("rejects a token after its session version is revoked", async () => {
  const response = await request("/merchant", token("pedagang", baseAccount.auth_version - 1));
  assert.equal(response.status, 401);
});

test("logout revokes the existing token", async () => {
  const activeToken = token("pedagang", account.auth_version);
  const logout = await fetch(`${baseUrl}/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${activeToken}` },
  });
  assert.equal(logout.status, 200);

  const oldToken = await request("/merchant", activeToken);
  assert.equal(oldToken.status, 401);
  account = { ...baseAccount };
});

test("rejects a token whose role no longer matches the account", async () => {
  account = { ...baseAccount, role: "admin" };
  const response = await request("/merchant", token("pedagang", account.auth_version));
  assert.equal(response.status, 401);
  account = { ...baseAccount };
});

test("uses the current database store and denies roles without permission", async () => {
  const valid = await request("/merchant", token("pedagang", account.auth_version));
  assert.equal(valid.status, 200);
  assert.deepEqual(await valid.json(), { role: "pedagang", tokoId: 42 });

  account = { ...baseAccount, role: "admin" };
  const forbidden = await request("/merchant", token("admin", account.auth_version));
  assert.equal(forbidden.status, 403);
  account = { ...baseAccount };
});
