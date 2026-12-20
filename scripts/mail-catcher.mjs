// Local inbox for development and end-to-end tests. No dependencies, no Docker.
//   SMTP   localhost:1025   (where the API sends mail in Development)
//   Inbox  http://localhost:8025
//   JSON   http://localhost:8025/api/messages?to=someone@example.com
// Nothing leaves this computer: it listens on loopback only and keeps mail in memory.
import http from "node:http";
import net from "node:net";

const SMTP_PORT = Number(process.env.SMTP_PORT ?? 1025);
const HTTP_PORT = Number(process.env.HTTP_PORT ?? 8025);
const MAX_MESSAGES = 200;
const messages = [];
let nextId = 1;

const decodeQuotedPrintable = (text) => {
  const bytes = [];
  const clean = text.replace(/=\r?\n/g, "");
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === "=" && /^[0-9A-F]{2}$/i.test(clean.slice(i + 1, i + 3))) {
      bytes.push(parseInt(clean.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(clean.charCodeAt(i) & 0xff);
  }
  return Buffer.from(bytes).toString("utf8");
};

/** "=?utf-8?B?...?=" encoded words; adjacent ones are joined before decoding. */
const decodeHeader = (value) => {
  const parts = [];
  const rest = value
    .replace(/\?=\s+=\?/g, "?==?")
    .replace(/=\?utf-8\?([BQ])\?([^?]*)\?=/gi, (_, kind, data) => {
      parts.push(
        kind.toUpperCase() === "B"
          ? Buffer.from(data, "base64")
          : Buffer.from(decodeQuotedPrintable(data.replace(/_/g, " ")), "utf8")
      );
      return "\u0000";
    });
  if (parts.length === 0) return rest;
  return rest.replace(/\u0000+/, Buffer.concat(parts).toString("utf8")).replace(/\u0000/g, "");
};

function parse(raw, recipients) {
  const split = raw.indexOf("\r\n\r\n");
  const headers = {};
  for (const line of raw.slice(0, split).replace(/\r\n[ \t]+/g, " ").split("\r\n")) {
    const colon = line.indexOf(":");
    if (colon > 0) headers[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim();
  }
  const body = raw.slice(split + 4);
  const encoding = (headers["content-transfer-encoding"] ?? "").toLowerCase();
  const html =
    encoding === "base64"
      ? Buffer.from(body, "base64").toString("utf8")
      : encoding === "quoted-printable"
        ? decodeQuotedPrintable(body)
        : Buffer.from(body, "latin1").toString("utf8");
  return {
    id: nextId++,
    to: recipients,
    subject: decodeHeader(headers.subject ?? "(no subject)"),
    html,
    receivedAt: new Date().toISOString(),
  };
}

const smtp = net.createServer((socket) => {
  let buffer = "";
  let inData = false;
  let recipients = [];
  const say = (line) => socket.write(`${line}\r\n`);
  say("220 localhost YIDO mail catcher");
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    buffer += chunk.toString("latin1");
    for (;;) {
      if (inData) {
        const end = buffer.indexOf("\r\n.\r\n");
        if (end < 0) return;
        const raw = buffer.slice(0, end).replace(/\r\n\.\./g, "\r\n.");
        buffer = buffer.slice(end + 5);
        inData = false;
        messages.unshift(parse(raw, recipients));
        messages.length = Math.min(messages.length, MAX_MESSAGES);
        recipients = [];
        say("250 OK");
        continue;
      }
      const eol = buffer.indexOf("\r\n");
      if (eol < 0) return;
      const line = buffer.slice(0, eol);
      buffer = buffer.slice(eol + 2);
      const command = line.slice(0, 4).toUpperCase();
      if (command === "RCPT") recipients.push(/<([^>]*)>/.exec(line)?.[1] ?? line);
      if (command === "DATA") {
        inData = true;
        say("354 End with .");
      } else if (command === "QUIT") {
        say("221 Bye");
        socket.end();
        return;
      } else say("250 OK");
    }
  });
});

const escapeHtml = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const web = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/messages") {
    const to = url.searchParams.get("to")?.toLowerCase();
    const found = to ? messages.filter((m) => m.to.some((t) => t.toLowerCase() === to)) : messages;
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify(found));
  }
  if (url.pathname !== "/") {
    res.writeHead(404);
    return res.end();
  }
  // Mail bodies run in a sandboxed frame: links open in a new tab, scripts never run.
  const list = messages
    .map(
      (m) => `<article><h2>${escapeHtml(m.subject)}</h2>
<p>To: ${escapeHtml(m.to.join(", "))} · ${new Date(m.receivedAt).toLocaleTimeString("el-GR")}</p>
<iframe sandbox="allow-popups allow-popups-to-escape-sandbox" srcdoc="${escapeHtml(`<base target="_blank">${m.html}`)}"></iframe></article>`
    )
    .join("");
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>YIDO inbox (${messages.length})</title>
<meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="10"><style>
body{font:15px system-ui;max-width:720px;margin:32px auto;padding:0 16px;color:#1f0f12;background:#fbf9f4}
article{background:#fff;border:1px solid #eadfcb;border-radius:8px;padding:16px;margin:16px 0}
h1{font-size:22px}h2{font-size:16px;margin:0}p{color:#6e5b60;margin:4px 0 8px}iframe{width:100%;height:170px;border:0}
</style></head><body><h1>YIDO local inbox</h1>${list || "<p>No mail yet. This page refreshes every 10 seconds.</p>"}</body></html>`);
});

for (const [server, port, name] of [[smtp, SMTP_PORT, "SMTP"], [web, HTTP_PORT, "Inbox"]]) {
  server.on("error", (err) => {
    console.error(`${name} port ${port}: ${err.message}`);
    process.exit(1);
  });
  server.listen(port, "127.0.0.1", () => console.log(`${name} ready on localhost:${port}`));
}
