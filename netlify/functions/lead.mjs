// Lead capture: a contact form posts here, and this function adds one row to a
// Notion database. No dependencies; it uses the fetch built into Node 18+.
//
// Environment variables (set in Netlify, never committed):
//   NOTION_TOKEN         internal integration token
//   NOTION_DATABASE_ID   the database that receives leads; the integration must be connected to it
//   ALLOWED_ORIGIN       optional; if set, only this origin may post
//
// The Notion database needs these properties, spelled exactly:
//   Name (title), Email (email), Phone (phone number), Message (text),
//   Source (text), Received (date)

const NOTION_VERSION = "2022-06-28";
const NOTION_URL = "https://api.notion.com/v1/pages";

const LIMITS = { name: 120, email: 200, phone: 40, message: 1900, source: 200 };

export const handler = async (event) => {
  const origin = process.env.ALLOWED_ORIGIN || "*";
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
  const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });

  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (event.httpMethod !== "POST") return reply(405, { ok: false, error: "Use POST." });

  if (process.env.ALLOWED_ORIGIN) {
    const from = event.headers?.origin || event.headers?.Origin || "";
    // A browser always sends Origin on a cross-site POST. A request without one is not from your form.
    if (from !== process.env.ALLOWED_ORIGIN) {
      return reply(403, { ok: false, error: "This form is not allowed to post here." });
    }
  }

  const fields = parseBody(event);
  if (!fields) return reply(400, { ok: false, error: "The form data could not be read." });

  // Honeypot: real people never see or fill this field. Answer as if it worked,
  // so a bot learns nothing, and write nothing.
  if (clean(fields.company_website, 200)) return reply(200, { ok: true });

  const lead = {
    name: clean(fields.name, LIMITS.name),
    email: clean(fields.email, LIMITS.email).toLowerCase(),
    phone: clean(fields.phone, LIMITS.phone),
    message: clean(fields.message, LIMITS.message),
    source: clean(fields.source || event.headers?.referer || "", LIMITS.source),
  };

  const problems = validate(lead);
  if (problems.length) return reply(422, { ok: false, error: problems.join(" "), fields: problems });

  const token = process.env.NOTION_TOKEN;
  const database = process.env.NOTION_DATABASE_ID;
  if (!token || !database) {
    console.error("lead: NOTION_TOKEN or NOTION_DATABASE_ID is not set");
    return reply(500, { ok: false, error: "The form is not set up yet. Please call or email instead." });
  }

  try {
    const res = await fetch(NOTION_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ parent: { database_id: database }, properties: toProperties(lead) }),
    });
    if (!res.ok) {
      // Log Notion's reason for the site owner. Never send it to the visitor.
      const detail = await res.text();
      console.error(`lead: Notion answered ${res.status}: ${detail.slice(0, 500)}`);
      return reply(502, { ok: false, error: "Your message was not saved. Please try again in a minute." });
    }
  } catch (err) {
    console.error("lead: could not reach Notion:", err);
    return reply(502, { ok: false, error: "Your message was not saved. Please try again in a minute." });
  }

  return reply(200, { ok: true });
};

// Accepts JSON (fetch) and urlencoded (a plain HTML form post).
export function parseBody(event) {
  let raw = event.body || "";
  if (event.isBase64Encoded) raw = Buffer.from(raw, "base64").toString("utf8");
  if (raw.length > 20000) return null;
  const type = String(event.headers?.["content-type"] || event.headers?.["Content-Type"] || "");
  try {
    if (type.includes("application/json")) {
      const data = JSON.parse(raw || "{}");
      return data && typeof data === "object" && !Array.isArray(data) ? data : null;
    }
    return Object.fromEntries(new URLSearchParams(raw));
  } catch {
    return null;
  }
}

export function clean(value, max = 300) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, max);
}

export function validate(lead) {
  const problems = [];
  if (lead.name.length < 2) problems.push("Enter your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lead.email)) problems.push("Enter an email address like name@example.com.");
  if (lead.phone && lead.phone.replace(/\D/g, "").length < 7) problems.push("Enter a full phone number, or leave it empty.");
  if (lead.message.length < 5) problems.push("Tell us a little about what you need.");
  return problems;
}

export function toProperties(lead) {
  const text = (content) => [{ type: "text", text: { content } }];
  const props = {
    Name: { title: text(lead.name) },
    Email: { email: lead.email },
    Message: { rich_text: text(lead.message) },
    Received: { date: { start: new Date().toISOString() } },
  };
  if (lead.phone) props.Phone = { phone_number: lead.phone };
  if (lead.source) props.Source = { rich_text: text(lead.source) };
  return props;
}
