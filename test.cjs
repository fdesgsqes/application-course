const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

test("Local household starts empty and requires a session", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "course-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.ok(!process.env.NETLIFY && !process.env.SITE_ID && !process.env.NETLIFY_SITE_ID &&
    !process.env.NETLIFY_DEV && !process.env.AWS_LAMBDA_FUNCTION_NAME &&
    !process.env.NETLIFY_BLOBS_SITE_ID && !process.env.LAMBDA_TASK_ROOT);
  const copy = path.join(dir, "server.js");
  fs.copyFileSync(path.join(__dirname, "server.js"), copy);
  const { netlifyHandler: request } = require(copy);
  const get = (path, headers = {}) => request({ httpMethod: "GET", path, headers });
  assert.deepEqual(JSON.parse((await get("/api/health")).body), { ok: true });
  const database = path.join(dir, "data/db.json");
  assert.ok(Object.values(JSON.parse(fs.readFileSync(database))).every(a => a.length === 0));
  assert.equal(fs.statSync(database).mode & 0o077, 0);
  let status;
  await require(copy).handleRequest({ url: "/..%2fpublic-other/secret", headers: {} }, {
    setHeader() {}, writeHead(code) { status = code; }, end() {}
  });
  assert.equal(status, 403);
  const register = body => request({ httpMethod: "POST", path: "/api/register", body });
  assert.equal((await register("x".repeat(1048577))).statusCode, 413);
  const password = require("node:crypto").randomUUID();
  const result = await register(JSON.stringify({name:"Test", email:"test@example.invalid", password, familyName:"Test"}));
  assert.equal(result.statusCode, 201);
  assert.ok(!fs.readFileSync(database, "utf8").includes(password));
  assert.equal(JSON.parse((await get("/api/me")).body).user, null);
  const cookie = result.headers["Set-Cookie"].split(";")[0];
  assert.equal(JSON.parse((await get("/api/me", { cookie })).body).user.name, "Test");
});
