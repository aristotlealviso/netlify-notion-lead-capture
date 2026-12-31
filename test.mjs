// Quick checks that need no network: `node test.mjs`
import assert from "node:assert/strict";
import { handler, validate, clean, parseBody } from "./netlify/functions/lead.mjs";

const post = (body, type = "application/json") => ({
  httpMethod: "POST",
  headers: { "content-type": type },
  body: typeof body === "string" ? body : JSON.stringify(body),
});

assert.equal(clean("  hi\u0000 ", 10), "hi");
assert.deepEqual(parseBody(post("name=Pat&email=pat%40example.com", "application/x-www-form-urlencoded")), {
  name: "Pat",
  email: "pat@example.com",
});
assert.equal(validate({ name: "Pat", email: "pat@example.com", phone: "", message: "Hello there" }).length, 0);
assert.equal(validate({ name: "", email: "nope", phone: "12", message: "" }).length, 4);

assert.equal((await handler({ httpMethod: "GET", headers: {} })).statusCode, 405);
assert.equal((await handler(post({ name: "P", email: "x", message: "" }))).statusCode, 422);

// A honeypot hit answers 200 and never reaches Notion (no token is set here).
delete process.env.NOTION_TOKEN;
const bot = await handler(post({ name: "Bot", email: "b@example.com", message: "spam spam", company_website: "x" }));
assert.equal(bot.statusCode, 200);

// A valid lead with no token set reports that setup is missing.
const unset = await handler(post({ name: "Pat Doe", email: "pat@example.com", message: "Need a quote" }));
assert.equal(unset.statusCode, 500);

console.log("All checks passed.");
