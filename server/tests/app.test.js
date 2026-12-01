import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "./app.js";
import db from "./db.js";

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

describe("persons", () => {
  it("Create and list a person.", async () => {
    const agent = await signedInAgent();
    const created = await agent.post("/api/persons").send({ displayName: "Sam" }).expect(201);
    expect(created.body.person.displayName).toBe("Sam");

    const list = await agent.get("/api/persons").expect(200);
    expect(list.body).toHaveLength(1);
  });

  it("Server never exposes one user's person list to another.", async () => {
    const alice = await signedInAgent();
    const bob = await signedInAgent({ email: "b@example.com", name: "B" });

    const { body } = await alice.post("/api/persons").send({ displayName: "Secret" });

    expect((await bob.get("/api/persons").expect(200)).body).toEqual([]);
    await bob.put(`/api/persons/${body.id}`).send({ displayName: "Hacked" }).expect(404);
    await bob.delete(`/api/persons/${body.id}`).expect(404);

    const mine = await alice.get("/api/persons");
    expect(mine.body[0].person.displayName).toBe("Secret");
  });

  it("Reject invalid inputs.", async () => {
    const agent = await signedInAgent();
    await agent.post("/api/persons").send({ displayName: 123 }).expect(400);
  });
});

describe("errors", () => {
  it("returns 400 for malformed JSON", async () => {
    const agent = await signedInAgent();

    await agent
      .post("/api/auth/name")
      .set("Content-Type", "application/json")
      .send('{"name": ')
      .expect(400)
      .expect({ error: "Server error" });
  });
});