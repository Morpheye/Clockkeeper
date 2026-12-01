import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "./app.js";
import db from "./db.js";

const MIN = 8;   // match MIN_PASSWORD_LENGTH / MAX_PASSWORD_LENGTH in auth.js
const MAX = 200;
const newPw = "a brand new password";
const changePassword = (agent, body) => agent.put("/api/auth/password").send(body);
const creds = { email: "a@example.com", name: "A", password: "correct horse battery" };

// An agent stores cookies between requests, like a browser tab
async function signedInAgent(overrides = {}) {
  const agent = request.agent(app);
  await agent.post("/api/auth/signup").send({ ...creds, ...overrides }).expect(201);
  return agent;
}

beforeEach(() => {
  db.exec("DELETE FROM persons; DELETE FROM sessions; DELETE FROM users;");
});

describe("update name", () => {
  it("Update user's display name.", async () => {
    const agent = await signedInAgent();
    await agent.patch("/api/auth/name").expect(400); // no body
    const lengthyName = "s" + ("0123456789").repeat(10); // name too long
    await agent.patch("/api/auth/name").send({ name: lengthyName }).expect(400);
    await agent.patch("/api/auth/name").send({}).expect(400); // no name
    await agent.patch("/api/auth/name").send({ name: "    " }).expect(400); // whitespace-only name
    expect((await agent.get("/api/auth/me")).body.name).toBe(creds.name); // unchanged
    await agent.patch("/api/auth/name").send({ name: "newName" }).expect(200);
    const newName = await agent.get("/api/auth/me").expect(200);
    expect(newName.body.name).toEqual("newName");
  });
});

describe("update password", () => {
  it("requires login", async () => {
    await request(app)
      .put("/api/auth/password")
      .send({ currentPassword: creds.password, newPassword: newPw })
      .expect(401);
  });

  it("rejects a new password that is too short", async () => {
    const agent = await signedInAgent();
    const res = await changePassword(agent, {
      currentPassword: creds.password,
      newPassword: "x".repeat(MIN - 1),
    }).expect(400);
    expect(res.body.error).toMatch(/characters/);
  });

  it("rejects a new password that is too long", async () => {
    const agent = await signedInAgent();
    await changePassword(agent, {
      currentPassword: creds.password,
      newPassword: "x".repeat(MAX + 1),
    }).expect(400);
  });

  it("treats missing fields as empty strings", async () => {
    const agent = await signedInAgent();

    // no body at all: req.body is undefined, so the `?.` fallback runs
    await agent.put("/api/auth/password").expect(400);

    // newPassword missing: becomes "" and fails the length check
    await changePassword(agent, { currentPassword: creds.password }).expect(400);

    // currentPassword missing: becomes "" and fails verification
    await changePassword(agent, { newPassword: newPw }).expect(403);
  });

  it("rejects a new password identical to the current one", async () => {
    const agent = await signedInAgent();
    const res = await changePassword(agent, {
      currentPassword: creds.password,
      newPassword: creds.password,
    }).expect(400);
    expect(res.body.error).toMatch(/different/);
  });

  it("rejects an incorrect current password with 403, not 401", async () => {
    const agent = await signedInAgent();
    const res = await changePassword(agent, {
      currentPassword: "not my password",
      newPassword: newPw,
    }).expect(403);
    expect(res.body.error).toMatch(/incorrect/i);

    // nothing changed: the old password still works, and the session is intact
    await agent.get("/api/auth/me").expect(200);
    await request(app).post("/api/auth/login").send(creds).expect(200);
  });

  it("changes the password", async () => {
    const agent = await signedInAgent();
    await changePassword(agent, {
      currentPassword: creds.password,
      newPassword: newPw,
    }).expect(204);

    await request(app).post("/api/auth/login").send(creds).expect(401); // old one is dead
    await request(app)
      .post("/api/auth/login")
      .send({ ...creds, password: newPw })
      .expect(200);
  });

  it("keeps this device logged in but signs out other devices", async () => {
    const phone = await signedInAgent();
    const laptop = request.agent(app);
    await laptop.post("/api/auth/login").send(creds).expect(200);

    await changePassword(phone, {
      currentPassword: creds.password,
      newPassword: newPw,
    }).expect(204);

    await phone.get("/api/auth/me").expect(200);
    await laptop.get("/api/auth/me").expect(401);
  });

  it("replaces the session cookie and invalidates the old token", async () => {
    const signup = await request(app).post("/api/auth/signup").send(creds).expect(201);
    const oldCookie = signup.headers["set-cookie"][0].split(";")[0];

    const res = await request(app)
      .put("/api/auth/password")
      .set("Cookie", oldCookie)
      .send({ currentPassword: creds.password, newPassword: newPw })
      .expect(204);

    const newCookie = res.headers["set-cookie"][0].split(";")[0];
    expect(newCookie).toMatch(/^sid=/);
    expect(newCookie).not.toBe(oldCookie);

    await request(app).get("/api/auth/me").set("Cookie", oldCookie).expect(401);
    await request(app).get("/api/auth/me").set("Cookie", newCookie).expect(200);

    // exactly one session row remains for the user
    const { n } = db.prepare("SELECT COUNT(*) AS n FROM sessions").get();
    expect(n).toBe(1);
  });

  it("accepts passwords at the exact length limits", async () => {
    const agent = await signedInAgent();
    const atMin = "m".repeat(MIN);
    const atMax = "M".repeat(MAX);

    await changePassword(agent, { currentPassword: creds.password, newPassword: atMin }).expect(204);
    await changePassword(agent, { currentPassword: atMin, newPassword: atMax }).expect(204);
    await request(app).post("/api/auth/login").send({ ...creds, password: atMax }).expect(200);
  });
});