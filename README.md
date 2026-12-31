# Netlify to Notion lead capture

A contact form that saves every lead as a row in a Notion database. One static page, one Netlify function, no dependencies and no third-party form service.

```
visitor fills the form  ->  POST /api/lead  ->  Netlify function  ->  new row in your Notion database
```

It fits a small business that already keeps its pipeline in Notion and wants new inquiries to land there without a monthly form tool.

## What is in the box

| File | What it does |
|---|---|
| `site/index.html` | A plain, accessible contact form: name, email, phone, message, plus a hidden honeypot field. |
| `netlify/functions/lead.mjs` | Checks the input, drops bot submissions, and creates the Notion row. |
| `netlify.toml` | Publishes `site/` and maps `/api/lead` to the function. |
| `.env.example` | The environment variables the function reads. |
| `test.mjs` | Checks that run without a network: `npm test`. |

## Setup

You need a Netlify account, a Notion workspace where you can add integrations, and Node 18 or later.

### 1. Create the Notion database

Make a new full-page database (table view) and give it these properties. The names and types must match exactly.

| Property | Type |
|---|---|
| `Name` | Title |
| `Email` | Email |
| `Phone` | Phone |
| `Message` | Text |
| `Source` | Text |
| `Received` | Date |

Add any other columns you like (Status, Owner, Notes). The function leaves them alone.

### 2. Create a Notion integration

1. Go to <https://www.notion.so/profile/integrations> and create a new internal integration in your workspace.
2. Give it the "Insert content" capability. It does not need to read or update content.
3. Copy the integration token. Treat it like a password.

### 3. Share the database with the integration

Open the database page, open the `...` menu, choose **Connections**, and add your integration. Without this step Notion answers "object not found".

### 4. Find the database id

Open the database as a full page and copy its link. The id is the 32-character string before the `?`:

```
https://www.notion.so/yourworkspace/<DATABASE_ID>?v=...
```

### 5. Deploy to Netlify

1. Put this folder in a Git repository and create a new Netlify project from it. Netlify reads `netlify.toml`, so there are no build settings to enter.
2. In **Project configuration > Environment variables**, add:
   - `NOTION_TOKEN`: the integration token
   - `NOTION_DATABASE_ID`: the database id
   - `ALLOWED_ORIGIN` (optional): your site's address, such as `https://www.example.com`, so only your own pages can post
3. Trigger a new deploy so the function picks up the variables.

### 6. Test it

Send a test lead from your terminal (swap in your site's address):

```bash
curl -i -X POST https://YOUR-SITE.example.com/api/lead \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Person","email":"test@example.com","phone":"555-0100","message":"Testing the form."}'
```

If you set `ALLOWED_ORIGIN`, add `-H "Origin: <that value>"` to the command. The function refuses a request whose Origin is missing or different.

You should get `200` with `{"ok":true}` and see a new row in Notion. Then submit the form in a browser once.

| Response | Meaning |
|---|---|
| `200 {"ok":true}` | Saved. A honeypot hit also answers 200, but saves nothing. |
| `422` | A field failed validation. The message says which. |
| `500` | `NOTION_TOKEN` or `NOTION_DATABASE_ID` is not set. |
| `502` | Notion refused the row. Open the function log in Netlify for Notion's reason. The usual causes are a property name or type that does not match, or a database not shared with the integration. |

## Run it locally

```bash
npm install -g netlify-cli
cp .env.example .env    # then fill in the two values
netlify dev
```

The form is then at `http://localhost:8888`.

## Changing the fields

To add a field, add the input to `site/index.html`, read and clean it in the `lead` object in `lead.mjs`, map it in `toProperties`, and add a matching property to the Notion database. Notion rejects the whole row if the function sends a property the database does not have.

## Notes on safety

- The token lives only in Netlify's environment variables. It never reaches the browser, and `.env` is in `.gitignore`.
- Input is trimmed, length-limited and stripped of control characters before it is sent to Notion.
- Notion's error text is written to the function log, never returned to the visitor.
- The honeypot stops simple bots. If you get targeted spam, add a rate limit or a challenge in front of the function.
- If you collect personal details, say so in your privacy notice.

## Notion API version

The function sends `Notion-Version: 2022-06-28` and creates the row with `parent.database_id`. That is the version this pattern was built and run against. Notion has released newer API versions since. This template has not been tested against them, so check Notion's versioning page before you change the header.

## License

MIT. See `LICENSE`.

Built by Ace Alviso, [Jubilee AI Solutions](https://jubilee-solutions.com).
