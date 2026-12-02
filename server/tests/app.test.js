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

// Creates a person and returns the { id, person } the server sends back
async function addPerson(agent, displayName) {
  return (await agent.post("/api/persons").send({ displayName }).expect(201)).body;
}

const sync = (agent, body) => agent.post("/api/persons/sync").send(body);
const listOf = async (agent) => (await agent.get("/api/persons").expect(200)).body;

beforeEach(async () => {
  await query("DELETE FROM users");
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

    const secret = await addPerson(alice, "Secret");

    expect(await listOf(bob)).toEqual([]);

    // Bob tries to edit and delete Alice's person through sync
    await sync(bob, {
      updates: [{ id: secret.id, person: { displayName: "Hacked" } }],
      deletes: [secret.id],
    }).expect(204); // ids that aren't his are silently skipped, not errors

    const mine = await listOf(alice);
    expect(mine).toHaveLength(1);
    expect(mine[0].person.displayName).toBe("Secret"); // untouched
  });

  it("Reject invalid inputs.", async () => {
    const agent = await signedInAgent();
    await agent.post("/api/persons").send({ displayName: 123 }).expect(400);
  });
});

describe("persons sync", () => {
  it("requires login", async () => {
    await request(app).post("/api/persons/sync").send({}).expect(401);
  });

  it("applies updates and deletions in one request", async () => {
    const agent = await signedInAgent();
    const a = await addPerson(agent, "A");
    const b = await addPerson(agent, "B");

    await sync(agent, {
      updates: [{
        id: a.id,
        person: { displayName: "A2", timeZone: "Australia/Sydney", birthday: "1995-03-14" },
      }],
      deletes: [b.id],
    }).expect(204);

    const list = await listOf(agent);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(a.id);
    expect(list[0].person).toEqual({
      displayName: "A2",
      timeZone: "Australia/Sydney",
      birthday: "1995-03-14",
    });
  });

  it("applies an update-only or a delete-only batch", async () => {
    const agent = await signedInAgent();
    const a = await addPerson(agent, "A");
    const b = await addPerson(agent, "B");

    await sync(agent, { updates: [{ id: a.id, person: { displayName: "A2" } }] }).expect(204);
    expect((await listOf(agent))[0].person.displayName).toBe("A2");

    await sync(agent, { deletes: [b.id] }).expect(204);
    expect(await listOf(agent)).toHaveLength(1);
  });

  it("replaces the whole record, so omitted fields are cleared", async () => {
    const agent = await signedInAgent();
    const a = await addPerson(agent, "A");
    await sync(agent, {
      updates: [{ id: a.id, person: { displayName: "A", timeZone: "Europe/London" } }],
    }).expect(204);

    await sync(agent, { updates: [{ id: a.id, person: { displayName: "A" } }] }).expect(204);
    expect((await listOf(agent))[0].person.timeZone).toBeUndefined();
  });

  it("accepts an empty batch or no body", async () => {
    const agent = await signedInAgent();
    await sync(agent, {}).expect(204);
    await sync(agent, { updates: [], deletes: [] }).expect(204);
    await agent.post("/api/persons/sync").expect(204);
  });

  it("silently ignores ids that don't exist", async () => {
    const agent = await signedInAgent();
    await sync(agent, {
      updates: [{ id: 123456, person: { displayName: "Ghost" } }],
      deletes: [654321],
    }).expect(204);
    expect(await listOf(agent)).toEqual([]);
  });

  it("rejects bad input and applies none of the batch", async () => {
    const agent = await signedInAgent();
    const a = await addPerson(agent, "A");

    // one valid update plus one invalid id: the whole request is refused
    await sync(agent, {
      updates: [
        { id: a.id, person: { displayName: "Changed" } },
        { id: -1, person: { displayName: "x" } },
      ],
    }).expect(400);
    expect((await listOf(agent))[0].person.displayName).toBe("A");

    await sync(agent, { updates: "nope" }).expect(400);              // not an array
    await sync(agent, { deletes: "nope" }).expect(400);              // not an array
    await sync(agent, { updates: [null] }).expect(400);              // empty entry
    await sync(agent, { updates: [{ id: a.id }] }).expect(400);      // no person
    await sync(agent, { updates: [{ id: "1", person: { displayName: "x" } }] }).expect(400); // id not a number
    await sync(agent, { updates: [{ id: a.id, person: { displayName: 5 } }] }).expect(400);  // invalid person
    await sync(agent, { deletes: [a.id, "x"] }).expect(400);         // bad id in deletes

    expect(await listOf(agent)).toHaveLength(1); // nothing was deleted along the way
  });

  it("rejects ids too large for the database", async () => {
    const agent = await signedInAgent();
    await sync(agent, { deletes: [99999999999] }).expect(400);
    await sync(agent, { updates: [{ id: 99999999999, person: { displayName: "x" } }] }).expect(400);
  });

  it("caps the batch size at 200", async () => {
    const agent = await signedInAgent();
    const ids = (n) => Array.from({ length: n }, (_, i) => i + 1);

    await sync(agent, { deletes: ids(201) }).expect(400);
    await sync(agent, { deletes: ids(200) }).expect(204); // exactly at the limit is fine
  });
});

describe("errors", () => {
  it("returns 400 for malformed JSON", async () => {
    const agent = await signedInAgent();

    await agent
      .post("/api/persons/sync")
      .set("Content-Type", "application/json")
      .send('{"updates": ')
      .expect(400)
      .expect({ error: "Server error" });
  });
});