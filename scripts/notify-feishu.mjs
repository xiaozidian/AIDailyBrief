#!/usr/bin/env node
// Push the day's brief to a Feishu/Lark group via a custom-bot webhook.
//
// Reads daily_reports/<date>/<date>.json (the structured digest produced by
// `npm run daily`) and posts an interactive card: headline + overview +
// keywords + a button linking to the published report.
//
// Env:
//   FEISHU_WEBHOOK         custom-bot webhook URL (required to actually send;
//                          if unset, the script prints the payload and exits 0
//                          so you can preview it — handy for local testing)
//   FEISHU_WEBHOOK_SECRET  optional "加签" secret; if set, the request is signed
//   REPORT_PUBLIC_BASE     base URL where reports are published, e.g.
//                          https://<user>.github.io/<repo>  (no trailing slash).
//                          The button links to <base>/<date>/<date>.html
//   REPORT_TZ              IANA tz for resolving "today" (default: system tz)
//
// Usage:  node scripts/notify-feishu.mjs [date]   # date defaults to today
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function todayKey() {
  const tz = process.env.REPORT_TZ || undefined;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parts; // en-CA gives YYYY-MM-DD
}

const date = process.argv[2] || todayKey();
const jsonPath = path.join("daily_reports", date, `${date}.json`);
if (!fs.existsSync(jsonPath)) {
  console.error(`[notify] no report found at ${jsonPath} — run \`npm run daily\` first`);
  process.exit(1);
}

const report = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
const headline = report.hero_headline || `每日简报 · ${date}`;
const overview = (report.daily_overview || "").trim();
const overviewShort = overview.length > 320 ? overview.slice(0, 320) + "…" : overview;
const keywords = Array.isArray(report.keywords) ? report.keywords : [];

const base = (process.env.REPORT_PUBLIC_BASE || "").replace(/\/+$/, "");
const reportUrl = base ? `${base}/${date}/${date}.html` : "";

// Build an interactive card.
const elements = [
  { tag: "markdown", content: `**${headline}**` },
];
if (overviewShort) elements.push({ tag: "markdown", content: overviewShort });
if (keywords.length) {
  elements.push({ tag: "hr" });
  elements.push({ tag: "markdown", content: `🏷 ${keywords.map((k) => `\`${k}\``).join(" · ")}` });
}
if (reportUrl) {
  elements.push({
    tag: "action",
    actions: [
      {
        tag: "button",
        text: { tag: "plain_text", content: "阅读完整简报 →" },
        type: "primary",
        url: reportUrl,
      },
    ],
  });
}

const card = {
  config: { wide_screen_mode: true },
  header: {
    title: { tag: "plain_text", content: `📰 每日简报 · ${date}` },
    template: "blue",
  },
  elements,
};

const body = { msg_type: "interactive", card };

// Optional signing ("加签" mode on the custom bot).
const secret = process.env.FEISHU_WEBHOOK_SECRET;
if (secret) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const stringToSign = `${timestamp}\n${secret}`;
  const sign = crypto
    .createHmac("sha256", stringToSign)
    .update("")
    .digest("base64");
  body.timestamp = timestamp;
  body.sign = sign;
}

const webhook = process.env.FEISHU_WEBHOOK;
if (!webhook) {
  console.log("[notify] FEISHU_WEBHOOK not set — previewing payload only:\n");
  console.log(JSON.stringify(body, null, 2));
  process.exit(0);
}

const res = await fetch(webhook, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const text = await res.text();
let json;
try {
  json = JSON.parse(text);
} catch {
  json = { raw: text };
}
// Feishu returns {code:0,...} on success.
if (json.code === 0 || json.StatusCode === 0) {
  console.log(`[notify] sent to Feishu group ✓ (${date})`);
} else {
  console.error(`[notify] Feishu rejected the message:`, text);
  process.exit(1);
}
