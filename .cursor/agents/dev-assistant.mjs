/**
 * Dev Assistant Agent (Z)
 * 
 * A productivity assistant for developers with natural language support.
 * 
 * Features:
 * - Daily briefing with QA checks, reminders, and schedule
 * - Time tracking (clock in/out)
 * - Task reminders and scheduling
 * - Automated QA (tests, linting, security audits)
 * - Natural language command parsing
 * - "z" shorthand prefix for faster commands
 * 
 * Usage:
 *   @Dev Assistant Agent <command>
 *   @Dev Assistant Agent <natural language phrase>
 *   @Dev Assistant Agent z <natural language phrase>  (shorthand)
 * 
 * Examples:
 *   @Dev Assistant Agent start-day
 *   @Dev Assistant Agent good morning
 *   @Dev Assistant Agent z do code review with tom
 *   @Dev Assistant Agent z show my schedule
 *   @Dev Assistant Agent z how much time today?
 */

import { execSync } from "child_process";
import fs from "fs";
import path from "path";

// -----------------------------
// Config / Storage filenames
// -----------------------------
const DATA_DIR = path.resolve(process.cwd(), ".dev_assistant_data");
const REMINDERS_FILE = path.join(DATA_DIR, "DEV_REMINDERS.json");
const TIMESHEET_FILE = path.join(DATA_DIR, "DEV_TIMESHEET.json");
const SCHEDULE_FILE = path.join(DATA_DIR, "DEV_SCHEDULE.json");
const QA_REPORT_FILE = path.join(process.cwd(), "DEV_QA_REPORT.md");

ensureDataDir();

// -----------------------------
// Natural Language Parser
// -----------------------------
function parseNaturalLanguage(input) {
  const lower = input.toLowerCase().trim();
  
  // Remove 'z' prefix if present (shorthand for agent)
  const cleanInput = input.replace(/^z\s+/i, '').trim();
  const cleanLower = cleanInput.toLowerCase();
  
  // Start day variations
  if (/^(start|begin|show|open).{0,5}(day|morning|briefing|report)/i.test(cleanLower) ||
      /^(good )?morning/i.test(cleanLower) ||
      /^what'?s.{0,5}(on |up )?today/i.test(cleanLower) ||
      /^daily (briefing|report|summary)/i.test(cleanLower)) {
    return { command: "start-day", args: [] };
  }
  
  // QA variations
  if (/^(run|do|execute|perform).{0,5}(qa|quality|test|check)/i.test(cleanLower) ||
      /^(test|check|verify).{0,5}(everything|code|project)/i.test(cleanLower) ||
      /^quality (assurance|check)/i.test(cleanLower)) {
    return { command: "qa", args: [] };
  }
  
  // Schedule list variations (check BEFORE schedule-add)
  if (/^(show|list|what|view|get|display).{0,10}(my |the )?(schedule|task|plan|calendar|agenda)/i.test(cleanLower) ||
      /^what'?s.{0,5}(on |in )?(my )?(schedule|calendar|agenda)/i.test(cleanLower) ||
      /^schedule-list$/i.test(cleanLower)) {
    return { command: "schedule-list", args: [] };
  }
  
  // List reminders variations (check BEFORE remind to avoid conflicts)
  if (/^(show|list|what|view|get|display).{0,10}(my |the |all )?(reminder|note)/i.test(cleanLower) ||
      /^what.{0,5}(did i|have i).{0,5}remind/i.test(cleanLower) ||
      /^list-reminders$/i.test(cleanLower)) {
    return { command: "list-reminders", args: [] };
  }
  
  // Clear reminders
  if (/^(clear|delete|remove|erase).{0,10}(all |my )?(reminder|note)/i.test(cleanLower)) {
    return { command: "clear-reminders", args: [] };
  }
  
  // Hours today/week (check BEFORE other patterns)
  if (/^(how (many|much)|show|what).{0,15}(hour|time).{0,10}today/i.test(cleanLower) ||
      /^today'?s (hour|time)/i.test(cleanLower) ||
      /^hours-today$/i.test(cleanLower)) {
    const projectMatch = cleanInput.match(/(?:on|for|project)\s+([a-z0-9\-_]+)/i);
    const project = projectMatch ? projectMatch[1] : null;
    return { command: "hours-today", args: project ? [project] : [] };
  }
  
  if (/^(how (many|much)|show|what).{0,15}(hour|time).{0,10}(this )?week/i.test(cleanLower) ||
      /^(this )?week'?s (hour|time)/i.test(cleanLower) ||
      /^hours-week$/i.test(cleanLower)) {
    const projectMatch = cleanInput.match(/(?:on|for|project)\s+([a-z0-9\-_]+)/i);
    const project = projectMatch ? projectMatch[1] : null;
    return { command: "hours-week", args: project ? [project] : [] };
  }
  
  // Remind me variations
  if (/^(remind|remember|note|save)/i.test(cleanLower) ||
      /^(do|fix|update|review|check|deploy|write|create|finish|complete)\s+/i.test(cleanLower)) {
    const text = cleanInput.replace(/^(remind|remember|note|save)\s+(me\s+)?(to\s+)?/i, '').trim();
    return { command: "remind", args: [text] };
  }
  
  // Clock in variations
  if (/^(clock|log|start|begin).{0,5}(in|work|time)/i.test(cleanLower) ||
      /^i'?m (starting|beginning)/i.test(cleanLower)) {
    const projectMatch = cleanInput.match(/(?:on|for|project)\s+([a-z0-9\-_]+)/i);
    const project = projectMatch ? projectMatch[1] : "default";
    return { command: "clock-in", args: [project] };
  }
  
  // Clock out variations
  if (/^(clock|log|stop|end|finish).{0,5}(out|work|time)/i.test(cleanLower) ||
      /^i'?m (done|finished|stopping)/i.test(cleanLower)) {
    const projectMatch = cleanInput.match(/(?:on|for|project)\s+([a-z0-9\-_]+)/i);
    const project = projectMatch ? projectMatch[1] : "default";
    return { command: "clock-out", args: [project] };
  }
  
  // Schedule add variations
  if (/^(schedule|plan|add|create)/i.test(cleanLower) ||
      /^(at |from )?\d{1,2}:\d{2}/i.test(cleanLower) ||
      /(meeting|event|appointment|call)\s+(at|from|on)/i.test(cleanLower)) {
    let text = cleanInput.replace(/^(schedule|plan|add|create)\s+/i, '').trim();
    // If still starts with 'task:', 'meeting:', etc, remove it
    text = text.replace(/^(task|meeting|event|appointment):\s*/i, '');
    return { command: "schedule-add", args: [text || cleanInput] };
  }
  
  // Help variations
  if (/^(help|what can you|commands|options)/i.test(cleanLower)) {
    return { command: "help", args: [] };
  }
  
  return null;
}

export default async function DevAssistant({ command = "", args = [] } = {}) {
  // Accept commands passed either as 'command' param or the whole args string
  const raw = (Array.isArray(args) ? args.join(" ") : String(args || "")).trim();
  let cmd = (command || raw.split(" ")[0] || "").trim();
  let cmdArgs = (Array.isArray(args) ? args : raw ? raw.split(" ").slice(1) : []);

  // Natural language processing - parse full input if cmd doesn't match known commands
  const knownCommands = ["qa", "remind", "list-reminders", "clear-reminders", "assistant", 
                         "clock-in", "clock-out", "hours-today", "hours-week", 
                         "schedule-add", "schedule-list", "start-day"];
  
  if (!knownCommands.includes(cmd)) {
    // Try to parse natural language
    const parsed = parseNaturalLanguage(command || raw);
    if (parsed) {
      cmd = parsed.command;
      cmdArgs = parsed.args;
    }
  }

  switch (cmd) {
    case "qa":
      return runQA();

    case "remind":
      return saveReminder(cmdArgs.join(" ") || "(no text)");

    case "list-reminders":
      return listReminders();

    case "clear-reminders":
      return clearReminders();

    case "assistant":
      return runAssistant(cmdArgs.join(" ") || "");

    case "clock-in":
      return clockIn(cmdArgs[0] || "default");

    case "clock-out":
      return clockOut(cmdArgs[0] || "default");

    case "hours-today":
      return hoursToday(cmdArgs[0] || null);

    case "hours-week":
      return hoursWeek(cmdArgs[0] || null);

    case "schedule-add":
      return scheduleAdd(cmdArgs.join(" ") || "(no task)");

    case "schedule-list":
      return scheduleList();

    case "start-day":
      return startDayBriefing();

    default:
      return helpText();
  }
}

// -----------------------------
// Helpers: ensure data dir
// -----------------------------
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(REMINDERS_FILE)) fs.writeFileSync(REMINDERS_FILE, "[]");
  if (!fs.existsSync(TIMESHEET_FILE)) fs.writeFileSync(TIMESHEET_FILE, "{}");
  if (!fs.existsSync(SCHEDULE_FILE)) fs.writeFileSync(SCHEDULE_FILE, "[]");
}

// -----------------------------
// HELP TEXT
// -----------------------------
function helpText() {
  return `Dev Assistant Agent (Z) — available commands:

SHORTHAND PREFIX: Use "z" before any command!
  @Dev Assistant Agent z do code review with tom
  @Dev Assistant Agent z good morning
  @Dev Assistant Agent z show my schedule

FORMAL COMMANDS:
  qa                    - Run QA checks (tests, lint, audit)
  remind <text>         - Save a reminder
  list-reminders        - Show all reminders
  clear-reminders       - Clear all reminders
  clock-in [project]    - Start time tracking
  clock-out [project]   - Stop time tracking
  hours-today [project] - Show hours worked today
  hours-week [project]  - Show hours worked this week
  schedule-add <task>   - Add a scheduled task
  schedule-list         - Show schedule
  start-day             - Generate daily briefing

NATURAL LANGUAGE (just talk naturally!):
  "Good morning" or "What's up today?" → start-day
  "Run tests" or "Check everything" → qa
  "Remind me to review the PR" → remind
  "Show my reminders" → list-reminders
  "Clear all reminders" → clear-reminders
  "Start work" or "I'm starting" → clock-in
  "I'm done" or "Stop work" → clock-out
  "How much time today?" → hours-today
  "Show this week's hours" → hours-week
  "Schedule: Deploy at 3pm" → schedule-add
  "Show my schedule" → schedule-list

Quick Examples:
  @Dev Assistant Agent z update docs tomorrow
  @Dev Assistant Agent z how much time today?
  @Dev Assistant Agent z starting work on backend
  @Dev Assistant Agent good morning
`;
}

// -----------------------------
// REMINDERS
// -----------------------------
function loadReminders() {
  try { return JSON.parse(fs.readFileSync(REMINDERS_FILE, "utf8") || "[]"); } catch (e) { return []; }
}

function saveRemindersToDisk(reminders) {
  fs.writeFileSync(REMINDERS_FILE, JSON.stringify(reminders, null, 2));
}

function saveReminder(text) {
  const reminders = loadReminders();
  reminders.push({ id: generateId(), text, created: new Date().toISOString() });
  saveRemindersToDisk(reminders);
  return `Reminder saved: "${text}"`;
}

function listReminders() {
  const reminders = loadReminders();
  if (!reminders.length) return "No reminders saved.";
  return reminders.map((r, i) => `${i + 1}. ${r.text}  (saved: ${r.created})`).join("\n");
}

function clearReminders() {
  saveRemindersToDisk([]);
  return "All reminders cleared.";
}

// -----------------------------
// TIMESHEET / CLOCKING
// -----------------------------
function loadTimeSheet() {
  try { return JSON.parse(fs.readFileSync(TIMESHEET_FILE, "utf8") || "{}"); } catch (e) { return {}; }
}

function saveTimeSheet(sheet) { fs.writeFileSync(TIMESHEET_FILE, JSON.stringify(sheet, null, 2)); }

function clockIn(project = "default") {
  const sheet = loadTimeSheet();
  const now = new Date().toISOString();
  if (!sheet[project]) sheet[project] = [];
  // If last entry has no end, prevent double clock-in
  const last = sheet[project].slice(-1)[0];
  if (last && !last.end) return `Already clocked in for project '${project}' at ${last.start}`;
  sheet[project].push({ start: now, end: null });
  saveTimeSheet(sheet);
  return `Clocked in to '${project}' at ${now}`;
}

function clockOut(project = "default") {
  const sheet = loadTimeSheet();
  const now = new Date().toISOString();
  if (!sheet[project] || !sheet[project].length) return `No active session found for project '${project}'.`;
  const last = sheet[project].slice(-1)[0];
  if (last.end) return `No active session found for project '${project}'.`;
  last.end = now;
  saveTimeSheet(sheet);
  return `Clocked out of '${project}' at ${now}. Duration: ${formatDuration(new Date(last.start), new Date(last.end))}`;
}

function hoursToday(project = null) {
  const sheet = loadTimeSheet();
  const today = new Date().toISOString().slice(0, 10);
  const projects = project ? [project] : Object.keys(sheet);
  let lines = [];
  let totalMs = 0;
  for (const p of projects) {
    const sessions = sheet[p] || [];
    let projTotal = 0;
    sessions.forEach(s => {
      if (!s.start) return;
      const startDate = new Date(s.start);
      if (startDate.toISOString().slice(0, 10) !== today) return;
      if (s.end) projTotal += new Date(s.end) - new Date(s.start);
      else projTotal += Date.now() - new Date(s.start);
    });
    if (projTotal > 0) lines.push(`${p}: ${msToHHMM(projTotal)}`);
    totalMs += projTotal;
  }
  lines.unshift(`Total today: ${msToHHMM(totalMs)}`);
  return lines.join("\n");
}

function hoursWeek(project = null) {
  const sheet = loadTimeSheet();
  const projects = project ? [project] : Object.keys(sheet);
  const now = new Date();
  const startOfWeek = new Date(now);
  const day = now.getDay();
  // assume week starts Monday
  const diff = (day + 6) % 7; // days since Monday
  startOfWeek.setDate(now.getDate() - diff);
  startOfWeek.setHours(0,0,0,0);
  let totalMs = 0; let lines = [];
  for (const p of projects) {
    const sessions = sheet[p] || [];
    let projTotal = 0;
    sessions.forEach(s => {
      if (!s.start) return;
      const sDate = new Date(s.start);
      if (sDate < startOfWeek) return;
      if (s.end) projTotal += new Date(s.end) - new Date(s.start);
      else projTotal += Date.now() - new Date(s.start);
    });
    if (projTotal > 0) lines.push(`${p}: ${msToHHMM(projTotal)}`);
    totalMs += projTotal;
  }
  lines.unshift(`Total this week: ${msToHHMM(totalMs)}`);
  return lines.join("\n");
}

// -----------------------------
// SCHEDULE
// -----------------------------
function loadSchedule() { try { return JSON.parse(fs.readFileSync(SCHEDULE_FILE, "utf8") || "[]"); } catch (e) { return []; } }
function saveSchedule(schedule) { fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(schedule, null, 2)); }

function scheduleAdd(text) {
  // Expect: "09:00-10:00 Task description" or any text
  const schedule = loadSchedule();
  const entry = { id: generateId(), text, created: new Date().toISOString() };
  schedule.push(entry);
  saveSchedule(schedule);
  return `Scheduled: ${text}`;
}

function scheduleList() {
  const schedule = loadSchedule();
  if (!schedule.length) return "No scheduled tasks.";
  return schedule.map((s, i) => `${i + 1}. ${s.text}  (added: ${s.created})`).join("\n");
}

// -----------------------------
// QA: run tests, lint, audit and parse outputs to severity buckets
// -----------------------------
function runQA() {
  const reportParts = [];
  // run tests
  try {
    const testOut = execSync("npm test --silent", { encoding: "utf8", stdio: [0, 'pipe', 'pipe'] });
    reportParts.push({ type: "tests", success: true, raw: testOut });
  } catch (err) {
    reportParts.push({ type: "tests", success: false, raw: err.stdout ? err.stdout.toString() : err.toString() });
  }

  // lint
  try {
    const lintOut = execSync("npm run lint --silent", { encoding: "utf8", stdio: [0, 'pipe', 'pipe'] });
    reportParts.push({ type: "lint", success: true, raw: lintOut });
  } catch (err) {
    reportParts.push({ type: "lint", success: false, raw: err.stdout ? err.stdout.toString() : err.toString() });
  }

  // audit - optional
  try {
    const auditOut = execSync("npm audit --json", { encoding: "utf8", stdio: [0, 'pipe', 'pipe'] });
    reportParts.push({ type: "audit", success: true, raw: auditOut });
  } catch (err) {
    // npm audit returns non-zero on vulnerabilities; still capture stdout
    const out = err.stdout ? err.stdout.toString() : err.toString();
    reportParts.push({ type: "audit", success: false, raw: out });
  }

  // Save a markdown report for quick inspection
  const md = reportParts.map(r => {
    return `## ${r.type.toUpperCase()} (${r.success ? 'OK' : 'ISSUES'})\n\n\`\`\`text\n${truncate(r.raw, 4000)}\n\`\`\`\n`;
  }).join("\n\n");

  fs.writeFileSync(QA_REPORT_FILE, `# DEV QA REPORT\n\nGenerated: ${new Date().toISOString()}\n\n${md}`);
  return `QA run complete. Report saved to ${QA_REPORT_FILE}`;
}

// -----------------------------
// START-DAY BRIEFING (styled HTML)
// -----------------------------
function startDayBriefing() {
  // gather reminders
  const reminders = loadReminders();
  // gather schedule
  const schedule = loadSchedule();
  // timesheet summary (today)
  const times = hoursToday();
  // quick QA run (non-blocking idea) - we'll run the QA synchronously here to extract errors
  const qaSummary = gatherQASummary();

  const html = buildStyledHTML({ reminders, schedule, times, qaSummary });
  // Save HTML file for viewing
  const outFile = path.join(process.cwd(), "DEV_BRIEFING.html");
  fs.writeFileSync(outFile, html, "utf8");

  return `Daily briefing generated: ${outFile}`;
}

function gatherQASummary() {
  // Run the same commands as runQA but keep trimmed outputs and classify severity by heuristics
  const summary = { high: [], medium: [], low: [] };

  // Tests
  try {
    execSync("npm test --silent", { encoding: "utf8", stdio: [0, 'pipe', 'pipe'] });
  } catch (err) {
    const out = err.stdout ? err.stdout.toString() : String(err);
    // classify failures as high
    summary.high.push({ source: "tests", message: firstLines(out, 20) });
  }

  // TypeScript compile (if present)
  try {
    execSync("npx tsc --noEmit", { encoding: "utf8", stdio: [0, 'pipe', 'pipe'] });
  } catch (err) {
    const out = err.stdout ? err.stdout.toString() : String(err);
    summary.high.push({ source: "typescript", message: firstLines(out, 20) });
  }

  // Lint
  try {
    const lintOut = execSync("npm run lint --silent", { encoding: "utf8", stdio: [0, 'pipe', 'pipe'] });
    // if lintOut contains 'error' treat as medium
    if (/error/i.test(lintOut)) summary.medium.push({ source: "lint", message: firstLines(lintOut, 10) });
  } catch (err) {
    const out = err.stdout ? err.stdout.toString() : String(err);
    summary.medium.push({ source: "lint", message: firstLines(out, 10) });
  }

  // npm audit
  try {
    const auditOut = execSync("npm audit --json", { encoding: "utf8", stdio: [0, 'pipe', 'pipe'] });
    const auditJson = JSON.parse(auditOut);
    const vulnCount = (auditJson.metadata && auditJson.metadata.totalDependencies) ? 0 : 0; // placeholder
    // if vulnerabilities exist put them as low/medium
    if (auditOut && auditOut.length && /vulnerabilities/i.test(auditOut)) {
      summary.low.push({ source: "audit", message: "Vulnerabilities detected. Run 'npm audit' for details." });
    }
  } catch (err) {
    const out = err.stdout ? err.stdout.toString() : String(err);
    if (out && /vulnerable/i.test(out)) summary.low.push({ source: "audit", message: firstLines(out, 6) });
  }

  return summary;
}

function buildStyledHTML({ reminders, schedule, times, qaSummary }) {
  const css = `
  body{font-family: -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial;line-height:1.5;color:#111;background:#f6f8fa;padding:28px}
  .card{background:white;border-radius:12px;padding:18px;margin-bottom:14px;box-shadow:0 6px 18px rgba(17,24,39,0.08)}
  h1{font-size:22px;margin:0 0 10px}
  h2{font-size:16px;margin:0 0 8px}
  ul{padding-left:18px}
  .badge{display:inline-block;padding:4px 8px;border-radius:999px;font-weight:600;font-size:12px}
  .high{background:#ffece6;color:#7b1d0b}
  .med{background:#fff7e6;color:#7b5b00}
  .low{background:#eef7ff;color:#073763}
  .muted{color:#6b7280;font-size:13px}
  pre{background:#0b1220;color:#e6f4ff;padding:12px;border-radius:8px;overflow:auto}
  `;

  const remindersHtml = reminders.length
    ? `<ul>${reminders.map(r => `<li>${escapeHtml(r.text)} <span class="muted">(saved: ${r.created.slice(0,19).replace('T',' ')})</span></li>`).join('')}</ul>`
    : `<p class="muted">No reminders.</p>`;

  const scheduleHtml = schedule.length
    ? `<ul>${schedule.map(s => `<li>${escapeHtml(s.text)} <span class="muted">(added: ${s.created.slice(0,19).replace('T',' ')})</span></li>`).join('')}</ul>`
    : `<p class="muted">No schedule items.</p>`;

  const qaSection = `
    <div class="card">
      <h2>❗ High Priority Fixes</h2>
      ${qaSummary.high.length ? `<ul>${qaSummary.high.map(i=>`<li><strong>${escapeHtml(i.source)}</strong>: <pre>${escapeHtml(i.message)}</pre></li>`).join('')}</ul>` : '<p class="muted">None</p>'}
    </div>

    <div class="card">
      <h2>⚠ Medium Priority Fixes</h2>
      ${qaSummary.medium.length ? `<ul>${qaSummary.medium.map(i=>`<li><strong>${escapeHtml(i.source)}</strong>: <pre>${escapeHtml(i.message)}</pre></li>`).join('')}</ul>` : '<p class="muted">None</p>'}
    </div>

    <div class="card">
      <h2>➖ Low Priority Issues</h2>
      ${qaSummary.low.length ? `<ul>${qaSummary.low.map(i=>`<li><strong>${escapeHtml(i.source)}</strong>: ${escapeHtml(i.message)}</li>`).join('')}</ul>` : '<p class="muted">None</p>'}
    </div>
  `;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Dev Briefing</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style>
</head>
<body>
  <div style="max-width:900px;margin:0 auto">
    <h1>🧭 Today's Dev Briefing — ${new Date().toLocaleString()}</h1>

    <div class="card">
      <h2>🔔 Reminders</h2>
      ${remindersHtml}
    </div>

    <div class="card">
      <h2>🗓 Today's Schedule</h2>
      ${scheduleHtml}
    </div>

    <div class="card">
      <h2>⏱ Clocking (today)</h2>
      <p class="muted"><pre>${escapeHtml(times)}</pre></p>
    </div>

    ${qaSection}

  </div>
</body>
</html>`;
}

// -----------------------------
// Utilities
// -----------------------------
function msToHHMM(ms) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${pad(h)}h ${pad(m)}m`;
}

function pad(n){return String(n).padStart(2,'0')}

function formatDuration(s, e) {
  const ms = e - s;
  return msToHHMM(ms);
}

function generateId() { return Math.random().toString(36).slice(2, 9); }

function truncate(s, n=1000){ return s && s.length>n? s.slice(0,n)+"\n..." : s; }

function firstLines(s, n=10){ return (s||"").split('\n').slice(0,n).join('\n'); }

function escapeHtml(s='') {
  return String(s)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

// -----------------------------
// Simple assistant placeholder (can wire to external LLM later)
// -----------------------------
function runAssistant(prompt) {
  if (!prompt) return "Assistant: no prompt provided.";
  // Minimal built-in responses — expand to call LLM when integrated
  if (/summarize/i.test(prompt)) return "Assistant summary: (not implemented) — run 'qa' and refer to DEV_QA_REPORT.md";
  return `Assistant echo: ${prompt}`;
}

// -----------------------------
// Small helpers used earlier
// -----------------------------
function truncateLines(text, maxChars=800) {
  if (!text) return "";
  return text.length>maxChars? text.slice(0,maxChars)+"\n..." : text;
}

