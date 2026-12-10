// Backend API and MySQL database service
import "dotenv/config";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { createDatabasePool, runMigrations } from "./src/db/mysql.js";
import { createProjectService } from "./src/db/projectService.js";
import { assertProjectState } from "./src/db/validateProjectState.js";
import { AuthError, createAuthService } from "./src/db/authService.js";
import { ChatResolveError, createChatActionResolver } from "./src/chat/geminiResolver.js";
import { SignUpInput } from "./src/types.js";

const app = express();
const PORT = 3000;
const pool = createDatabasePool();
const projectService = createProjectService(pool);
const authService = createAuthService(pool);
const chatResolver = createChatActionResolver();

app.use(express.json({ limit: "10mb" }));

app.get("/api/db/load", async (req, res) => {
  try {
    const state = await projectService.loadProjectState();
    return res.json(state);
  } catch (err: unknown) {
    console.error("MySQL load error:", err);
    return res.status(500).json({ error: "Could not load the project from MySQL." });
  }
});

app.post("/api/db/save", async (req, res) => {
  try {
    const state = req.body?.state;
    if (!state) {
      return res.status(400).json({ error: "Missing state in request body" });
    }
    try {
      assertProjectState(state);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : "Invalid project state.",
      });
    }
    await projectService.saveProjectState(state);
    return res.json({ success: true });
  } catch (err: unknown) {
    console.error("MySQL save error:", err);
    return res.status(500).json({ error: "Could not save the project to MySQL." });
  }
});

function readBearerToken(request: express.Request): string | null {
  const header = request.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

app.post("/api/auth/signup", async (req, res) => {
  try {
    // Sign-up only creates the account; the client then asks the user to sign in.
    const user = await authService.signUp((req.body ?? {}) as SignUpInput);
    return res.status(201).json({ user });
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Auth signup error:", err);
    return res.status(500).json({ error: "Could not create the account. Please retry." });
  }
});

app.post("/api/auth/signin", async (req, res) => {
  try {
    const session = await authService.signIn((req.body ?? {}) as { email?: string; password?: string });
    return res.json(session);
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Auth signin error:", err);
    return res.status(500).json({ error: "Could not sign in right now. Please retry." });
  }
});

app.get("/api/auth/me", async (req, res) => {
  try {
    const user = await authService.getSessionUser(readBearerToken(req));
    if (!user) {
      return res.status(401).json({ error: "Your session has expired. Please sign in again." });
    }
    return res.json({ user });
  } catch (err: unknown) {
    console.error("Auth session error:", err);
    return res.status(500).json({ error: "Could not check the session. Please retry." });
  }
});

app.post("/api/auth/signout", async (req, res) => {
  try {
    await authService.signOut(readBearerToken(req));
    return res.json({ success: true });
  } catch (err: unknown) {
    console.error("Auth signout error:", err);
    return res.status(500).json({ error: "Could not end the session." });
  }
});

// Initialize Gemini API

const getAi = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      // A full timetable audit can take longer than 30s on a busy model.
      timeout: 60000,
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

function getGeminiStatus(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null || !("status" in err)) return undefined;
  return typeof err.status === "number" ? err.status : undefined;
}

app.post("/api/ai-optimize", async (req, res) => {
  const projectState = req.body?.projectState;
  try {
    assertProjectState(projectState);
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : "Invalid project state.",
    });
  }

  try {
    const ai = getAi();
    if (!ai) {
      return res.status(400).json({
        error: "GEMINI_API_KEY is not configured in the backend .env file.",
      });
    }

    const prompt = `
You are an expert Academic Timetable & Class Schedule Optimizer.
Analyze the following Class Routine configuration and schedule output:

Title: ${projectState.title}
Days: ${projectState.days.join(", ")}
Time Slots: ${projectState.slots.map((s: { label: string; group: string }) => `${s.label} (${s.group})`).join("; ")}
Rooms (${projectState.rooms.length}): ${projectState.rooms.map((r: { name: string; type: string }) => `${r.name} [${r.type}]`).join(", ")}
Batches (${projectState.batches.length}): ${projectState.batches.map((b: { name: string }) => b.name).join(", ")}
Teachers (${projectState.teachers.length}): ${projectState.teachers.map((t: { name: string; priority: number }) => `${t.name} (Prio ${t.priority})`).join(", ")}
Courses (${projectState.courses.length}): ${projectState.courses.map((c: { code: string; type: string; sessionsPerWeek: number; durationSlots: number }) => `${c.code} [${c.type}, ${c.sessionsPerWeek}x/wk, ${c.durationSlots}slot]`).join(", ")}
Scheduled Classes (${projectState.routine.length}): Total entries placed.
Unscheduled Classes (${projectState.unscheduled?.length || 0}): ${JSON.stringify(projectState.unscheduled || [])}

Please provide:
1. **Executive Timetable Audit Summary**: A concise assessment of the workload distribution and feasibility.
2. **Conflict & Unscheduled Diagnosis**: If there are unscheduled classes, explain why they conflicted and how to fix them (e.g. add a room, adjust slot duration, modify teacher priorities).
3. **Teacher Preference & Balance Rating**: How well teacher priorities and slot preferences were honored.
4. **3 Actionable Optimization Recommendations**: Direct step-by-step suggestions to improve the timetable balance.

Format your response in clean Markdown with clear section headings. Keep it direct, professional, and practical.
`;

    // Try the configured model first, then the known-good fallback: a model can be
    // temporarily over capacity (503) or retired (404), which must not break the audit.
    const models = [process.env.GEMINI_MODEL, "gemini-3.6-flash"].filter(
      (model, index, all): model is string => Boolean(model) && all.indexOf(model) === index,
    );

    let analysis: string | undefined;
    let lastError: unknown;
    for (const model of models) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: "You are an AI Academic Timetable Optimizer providing concise, high-value schedule insights and fixes.",
          },
        });
        analysis = response.text?.trim();
        if (analysis) break;
        lastError = new Error(`Gemini returned an empty analysis for ${model}.`);
      } catch (err: unknown) {
        lastError = err;
        console.error("Gemini audit attempt failed:", { model, status: getGeminiStatus(err) });
      }
    }

    if (!analysis) {
      throw lastError instanceof Error ? lastError : new Error("Gemini returned an empty analysis.");
    }
    return res.json({ analysis });
  } catch (err: unknown) {
    const upstreamStatus = getGeminiStatus(err);
    const isNetworkError = err instanceof TypeError;
    const name = err instanceof Error ? err.name : "UnknownError";
    console.error("Gemini request failed:", { upstreamStatus, name });

    if (upstreamStatus === 429) {
      return res.status(429).json({ error: "Gemini quota or rate limit reached. Wait a little and retry." });
    }
    if (upstreamStatus === 401 || upstreamStatus === 403) {
      return res.status(502).json({ error: "Gemini rejected the configured API key. Check GEMINI_API_KEY." });
    }
    if (name === "TimeoutError" || name === "AbortError") {
      return res.status(504).json({ error: "Gemini took too long to respond. Please retry." });
    }
    if (isNetworkError || (upstreamStatus !== undefined && upstreamStatus >= 500)) {
      return res.status(503).json({ error: "Gemini is temporarily unreachable. Check your connection and retry." });
    }
    return res.status(502).json({ error: "Gemini could not analyze this timetable. Please retry." });
  }
});

app.post("/api/chat", async (req, res) => {
  const prompt = req.body?.prompt;
  const projectState = req.body?.projectState;

  if (typeof prompt !== "string" || prompt.trim().length === 0) {
    return res.status(400).json({ error: "Please type what you would like the assistant to do." });
  }

  try {
    assertProjectState(projectState);
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : "Invalid project state.",
    });
  }

  try {
    const action = await chatResolver.resolve(prompt, projectState);
    return res.json({ action });
  } catch (err: unknown) {
    if (err instanceof ChatResolveError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Chat resolve error:", err);
    return res.status(502).json({ error: "The assistant could not process that request. Please retry." });
  }
});

async function startServer() {
  await runMigrations(pool);
  await pool.query("SELECT 1");
  await authService.ensureDemoAccounts();

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "127.0.0.1", () => {
    console.log(`Smart Routine Maker Server running on http://127.0.0.1:${PORT}`);
  });

  const shutdown = () => {
    server.close((error) => {
      if (error) {
        console.error("HTTP server shutdown failed:", error);
        process.exitCode = 1;
      }
      pool.end().catch((poolError) => {
        console.error("MySQL pool shutdown failed:", poolError);
        process.exitCode = 1;
      });
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

startServer().catch(async (err: unknown) => {
  console.error("Application startup failed:", err);
  await pool.end();
  process.exitCode = 1;
});
