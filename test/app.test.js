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

test("registration persists the user and allows login", async () => {
  const email = `novo.${Date.now()}@vela.br`;
  const registration = await fetch(`${baseUrl}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: "nova123",
      nickname: "Novo velejador",
      age: 32,
      experience: "5 anos"
    })
  });
  assert.equal(registration.status, 201);
  const registrationBody = await registration.json();
  assert.equal(registrationBody.user.email, email);
  assert.ok(registrationBody.token);

  const login = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "nova123" })
  });
  assert.equal(login.status, 200);
  const loginBody = await login.json();
  assert.equal(loginBody.user.email, email);
  assert.equal(loginBody.user.nickname, "Novo velejador");
});

test("boat entry stores the confirmed crew names", async () => {
  const login = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "demo@vela.br", password: "demo123" })
  });
  const loginBody = await login.json();
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${loginBody.token}` };

  const boats = await fetch(`${baseUrl}/api/boats`, { headers });
  const boatsBody = await boats.json();
  assert.ok(boatsBody.boats.length);

  const events = await fetch(`${baseUrl}/api/events`);
  const eventsBody = await events.json();
  assert.ok(eventsBody.events.length);

  const response = await fetch(`${baseUrl}/api/boat-entry`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      eventId: eventsBody.events[0].id,
      boatId: boatsBody.boats[0].id,
      confirmedCrew: "Ana Silva, Bruno Costa, Carla Lima",
      lookingForCrew: false
    })
  });
  assert.equal(response.status, 200);

  const details = await fetch(`${baseUrl}/api/events/${eventsBody.events[0].id}/details`, { headers });
  const detailsBody = await details.json();
  assert.equal(detailsBody.myBoatEntry.confirmed_crew, "Ana Silva, Bruno Costa, Carla Lima");
});

test("home page is served", async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Tripulação Guarapiranga/);
});
