"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
    fs.readFileSync(envFile, "utf8").split(/\r?\n/).forEach(line => {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (match && process.env[match[1]] === undefined) {
            process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
        }
    });
}

const rootDir = path.resolve(__dirname, "..");
const dataDir = path.resolve(__dirname, process.env.DATA_DIR || "data");
const usersFile = path.join(dataDir, "users.json");
const port = Number(process.env.PORT) || 5000;
const frontendOrigins = (process.env.FRONTEND_ORIGIN ||
    "http://127.0.0.1:5500,http://localhost:5500,http://127.0.0.1:5173,http://localhost:5173")
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);
const sessions = new Map();

fs.mkdirSync(dataDir, { recursive: true });
if (!fs.existsSync(usersFile)) fs.writeFileSync(usersFile, "{}");

function loadUsers() {
    return JSON.parse(fs.readFileSync(usersFile, "utf8"));
}

function saveUsers(users) {
    fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
    const hash = crypto.scryptSync(password, salt, 64).toString("hex");
    return { hash, salt };
}

function verifyPassword(password, stored) {
    if (!stored?.hash || !stored?.salt) return false;
    const candidate = crypto.scryptSync(password, stored.salt, 64);
    const actual = Buffer.from(stored.hash, "hex");
    return candidate.length === actual.length &&
        crypto.timingSafeEqual(candidate, actual);
}

function sendJson(response, status, value, extraHeaders = {}) {
    response.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        ...extraHeaders
    });
    response.end(JSON.stringify(value));
}

function corsHeaders(request) {
    const origin = request.headers.origin;
    if (!frontendOrigins.includes(origin)) return {};
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
    };
}

function parseCookies(request) {
    const result = {};
    for (const item of (request.headers.cookie || "").split(";")) {
        const [key, ...rest] = item.trim().split("=");
        if (key) result[key] = decodeURIComponent(rest.join("="));
    }
    return result;
}

async function readJson(request) {
    const chunks = [];
    let size = 0;

    for await (const chunk of request) {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) {
            throw new Error("Request body too large");
        }
        chunks.push(chunk);
    }

    if (!chunks.length) return {};
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function getSession(request) {
    const sessionId = parseCookies(request).studymate_session;
    if (!sessionId) return null;
    const userId = sessions.get(sessionId);
    if (!userId) return null;
    return { sessionId, userId };
}

function requireSession(request, response) {
    const session = getSession(request);
    if (!session) {
        sendJson(response, 401, { error: "Authentication required" }, corsHeaders(request));
        return null;
    }
    return session;
}

function setSessionCookie(response, sessionId) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.setHeader(
        "Set-Cookie",
        `studymate_session=${encodeURIComponent(sessionId)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=1209600${secure}`
    );
}

function clearSessionCookie(response) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.setHeader(
        "Set-Cookie",
        `studymate_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure}`
    );
}

function serveStatic(request, response) {
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
        sendJson(response, 400, { error: "Invalid URL" });
        return;
    }

    const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const filePath = path.resolve(rootDir, relative);
    if (filePath !== rootDir && !filePath.startsWith(rootDir + path.sep)) {
        sendJson(response, 403, { error: "Forbidden" });
        return;
    }

    fs.readFile(filePath, (error, data) => {
        if (error) {
            sendJson(response, 404, { error: "Not found" });
            return;
        }

        const extensions = {
            ".html": "text/html",
            ".css": "text/css",
            ".js": "text/javascript",
            ".json": "application/json",
            ".svg": "image/svg+xml",
            ".webmanifest": "application/manifest+json"
        };
        response.writeHead(200, {
            "Content-Type": extensions[path.extname(filePath)] || "application/octet-stream",
            "X-Content-Type-Options": "nosniff"
        });
        response.end(data);
    });
}

async function handleApi(request, response, url) {
    const headers = corsHeaders(request);
    const method = request.method;

    if (url === "/api/health") {
        sendJson(response, 200, {
            status: "ok",
            configured: Boolean(process.env.AI_API_KEY)
        }, headers);
        return true;
    }

    if (url === "/api/auth/register" && method === "POST") {
        try {
            const body = await readJson(request);
            const email = String(body.email || "").trim().toLowerCase();
            const password = String(body.password || "");

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
                password.length < 8) {
                sendJson(response, 400, { error: "Use a valid email and 8+ character password" }, headers);
                return true;
            }

            const users = loadUsers();
            if (users[email]) {
                sendJson(response, 409, { error: "Account already exists" }, headers);
                return true;
            }

            const passwordData = hashPassword(password);
            users[email] = {
                email,
                password: passwordData,
                sync: {},
                createdAt: new Date().toISOString()
            };
            saveUsers(users);

            const sessionId = crypto.randomBytes(32).toString("hex");
            sessions.set(sessionId, email);
            setSessionCookie(response, sessionId);
            sendJson(response, 201, { email }, headers);
            return true;
        } catch (error) {
            sendJson(response, 400, { error: error.message || "Invalid input" }, headers);
            return true;
        }
    }

    if (url === "/api/auth/login" && method === "POST") {
        try {
            const body = await readJson(request);
            const email = String(body.email || "").trim().toLowerCase();
            const password = String(body.password || "");
            const users = loadUsers();
            const user = users[email];

            if (!user || !verifyPassword(password, user.password)) {
                sendJson(response, 401, { error: "Invalid email or password" }, headers);
                return true;
            }

            const sessionId = crypto.randomBytes(32).toString("hex");
            sessions.set(sessionId, email);
            setSessionCookie(response, sessionId);
            sendJson(response, 200, { email }, headers);
            return true;
        } catch (error) {
            sendJson(response, 400, { error: error.message || "Invalid input" }, headers);
            return true;
        }
    }

    if (url === "/api/auth/logout" && method === "POST") {
        const session = getSession(request);
        if (session) sessions.delete(session.sessionId);
        clearSessionCookie(response);
        sendJson(response, 200, { ok: true }, headers);
        return true;
    }

    if (url === "/api/auth/session" && method === "GET") {
        const session = getSession(request);
        sendJson(response, session ? 200 : 401, session
            ? { email: session.userId }
            : { error: "Not authenticated" }, headers);
        return true;
    }

    if (url === "/api/sync" && ["GET", "PUT"].includes(method)) {
        const session = requireSession(request, response);
        if (!session) return true;
        const users = loadUsers();
        const user = users[session.userId];
        if (!user) {
            sendJson(response, 404, { error: "Account not found" }, headers);
            return true;
        }

        if (method === "GET") {
            sendJson(response, 200, { data: user.sync || {} }, headers);
            return true;
        }

        readJson(request).then(body => {
            user.sync = body.data && typeof body.data === "object" ? body.data : {};
            user.updatedAt = new Date().toISOString();
            saveUsers(users);
            sendJson(response, 200, { saved: true, updatedAt: user.updatedAt }, headers);
        }).catch(error => {
            sendJson(response, 400, { error: error.message || "Invalid sync data" }, headers);
        });
        return true;
    }

    if (url === "/api/ai/chat" && method === "POST") {
        readJson(request).then(async body => {
            if (!process.env.AI_API_KEY) {
                sendJson(response, 503, { error: "AI API key is not configured" }, headers);
                return;
            }

            const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
            if (!messages.length) {
                sendJson(response, 400, { error: "Messages are required" }, headers);
                return;
            }

            const apiBase = (process.env.AI_API_BASE || "https://api.openai.com/v1").replace(/\/$/, "");
            const aiResponse = await fetch(`${apiBase}/chat/completions`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${process.env.AI_API_KEY}`
                },
                body: JSON.stringify({
                    model: process.env.AI_MODEL || "gpt-4o-mini",
                    messages: [
                        {
                            role: "system",
                            content: "You are StudyMate AI. Help the student learn clearly, concisely, and encourage active recall."
                        },
                        ...messages
                    ]
                })
            });

            const aiJson = await aiResponse.json();
            if (!aiResponse.ok) {
                sendJson(response, 502, {
                    error: aiJson.error?.message || "AI provider request failed"
                }, headers);
                return;
            }

            sendJson(response, 200, {
                message: aiJson.choices?.[0]?.message?.content || ""
            }, headers);
        }).catch(error => {
            sendJson(response, 500, { error: error.message || "AI request failed" }, headers);
        });
        return true;
    }

    return false;
}

const server = http.createServer(async (request, response) => {
    const headers = corsHeaders(request);
    const url = new URL(request.url, "http://localhost").pathname;

    if (request.method === "OPTIONS") {
        response.writeHead(204, headers);
        response.end();
        return;
    }

    if (url.startsWith("/api/")) {
        const handled = await handleApi(request, response, url);
        if (!handled) sendJson(response, 404, { error: "API endpoint not found" }, headers);
        return;
    }

    serveStatic(request, response);
});

server.listen(port, process.env.HOST || "0.0.0.0", () => {
    console.log(`StudyMate server listening on port ${port}`);
});
