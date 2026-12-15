const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

let server;
const baseUrl = "http://127.0.0.1:3123";

before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: "3123" },
    stdio: "ignore"
  });
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      const response = await fetch(`${baseUrl}/api/session`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Servidor de teste não iniciou");
});

after(() => {
  if (server && !server.killed) server.kill("SIGTERM");
});

test("login demo and list seeded events", async () => {
  const login = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "demo@vela.br", password: "demo123" })
  });
  assert.equal(login.status, 200);
  const loginBody = await login.json();
  assert.ok(loginBody.token);
  assert.equal(loginBody.user.email, "demo@vela.br");

  const events = await fetch(`${baseUrl}/api/events`);
  assert.equal(events.status, 200);
  const eventsBody = await events.json();
  assert.ok(eventsBody.events.length >= 3);
});

test("home page is served", async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Tripulação Guarapiranga/);
});
