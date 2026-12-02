import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "./app.js";
import { query } from "./db.js";

const creds = { email: "a@example.com", name: "A", password: "correct horse battery" };

// An agent stores cookies between requests, like a browser tab
async function signedInAgent(overrides = {}) {
  const agent = request.agent(app);
  await agent.post("/api/auth/signup").send({ ...creds, ...overrides }).expect(201);
  return agent;
}

beforeEach(async () => {
  await query("DELETE FROM users");
});

describe("auth", () => {
  it("Reject requests with no cookie.", async () => {
    await request(app).get("/api/persons").expect(401);
  });

  it("Disallow invalid sign-ups.", async () => {
    await request(app).post("/api/auth/signup").send({}).expect(400); // empty request
    await request(app).post("/api/auth/signup").send({ ...creds, email: "asdf" }).expect(400); // invalid email
    await request(app).post("/api/auth/signup").send({ ...creds, name: undefined }).expect(400); // invalid name

    const lengthyName = "s" + ("0123456789").repeat(10); // name too long
    await request(app).post("/api/auth/signup").send({ ...creds, name: lengthyName }).expect(400);
    
    await request(app).post("/api/auth/signup").send({ ...creds, password: "1234567" }).expect(400); // pass too short
    const lengthyPass = "s" + ("0123456789").repeat(20); // pass too long
    await request(app).post("/api/auth/signup").send({ ...creds, password: lengthyPass }).expect(400);
  });

  it("Server sets an httpOnly session cookie on signup.", async () => {
    const res = await request(app).post("/api/auth/signup").send(creds).expect(201);
    expect(res.headers["set-cookie"][0]).toMatch(/sid=.*HttpOnly/i);
  });

  it("Disallow duplicate emails in sign-up", async () => {
    await signedInAgent();
    await request(app).post("/api/auth/signup").send(creds).expect(409);
  });

  it("Only allow logins with the correct password.", async () => {
    await signedInAgent();
    await request(app).post("/api/auth/login").send({ ...creds, password: "wrong password" }).expect(401);
    await request(app).post("/api/auth/login").send(creds).expect(200);
  });

  it("Reject a reused cookie after logout.", async () => {
    const res = await request(app).post("/api/auth/signup").send(creds);
    const cookie = res.headers["set-cookie"].map((c) => c.split(";")[0]);

    await request(app).get("/api/auth/me").set("Cookie", cookie).expect(200);
    await request(app).post("/api/auth/logout").set("Cookie", cookie).expect(204);
    await request(app).get("/api/auth/me").set("Cookie", cookie).expect(401); // server-side invalidation
  });
});

describe("login", () => {
  beforeEach(async () => {
    await request(app).post("/api/auth/signup").send(creds).expect(201);
  });

  it("logs in and returns the display name", async () => {
    const res = await request(app).post("/api/auth/login").send(creds).expect(200);
    expect(res.body.name).toBe(creds.name);
    expect(res.headers["set-cookie"][0]).toMatch(/^sid=.*HttpOnly/i);
  });

  it("normalizes the email (case and whitespace)", async () => {
    await request(app)
      .post("/api/auth/login")
      .send({ email: "  A@Example.COM ", password: creds.password })
      .expect(200);
  });

  it("rejects an email that doesn't exist (dummy-hash path)", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: creds.password })
      .expect(401);
    expect(res.body.error).toBe("Wrong email or password");
  });

  it("gives the same error for a wrong password as for an unknown email", async () => {
    const wrongPw = await request(app)
      .post("/api/auth/login")
      .send({ email: creds.email, password: "wrong password" })
      .expect(401);
    const unknown = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: "wrong password" })
      .expect(401);
    expect(wrongPw.body).toEqual(unknown.body); // no hint about which emails exist
  });

  it("treats a missing password as empty", async () => {
    await request(app).post("/api/auth/login").send({ email: creds.email }).expect(401);
  });

  it("treats a missing body as empty fields", async () => {
    await request(app).post("/api/auth/login").expect(401); // req.body is undefined on Express 5
  });
});


describe("logout", () => {
  it("deletes the session and clears the cookie", async () => {
    const signup = await request(app).post("/api/auth/signup").send(creds).expect(201);
    const cookie = signup.headers["set-cookie"][0].split(";")[0];
    const sessionCount = async () =>
      (await query("SELECT COUNT(*)::int AS n FROM sessions")).rows[0].n;
    expect(await sessionCount()).toBe(1);

    const res = await request(app).post("/api/auth/logout").set("Cookie", cookie).expect(204);

    expect(res.headers["set-cookie"][0]).toMatch(/^sid=;/);
    expect(await sessionCount()).toBe(0);
    await request(app).get("/api/auth/me").set("Cookie", cookie).expect(401);
  });

  it("succeeds without a cookie", async () => {
    const res = await request(app).post("/api/auth/logout").expect(204);
    expect(res.headers["set-cookie"][0]).toMatch(/^sid=;/);
  });

  it("ignores a cookie that matches no session", async () => {
    await signedInAgent();
    await request(app).post("/api/auth/logout").set("Cookie", "sid=not-a-real-token").expect(204);
    const { rows } = await query("SELECT COUNT(*)::int AS n FROM sessions");
    expect(rows[0].n).toBe(1);
  });
});