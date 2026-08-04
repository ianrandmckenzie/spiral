import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawn } from 'node:child_process';

function parseDotenv(content) {
  const entries = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || line.startsWith('#')) {
      continue;
    }

    const cleaned = line.startsWith('export ') ? line.slice(7).trim() : line;
    const equalsIndex = cleaned.indexOf('=');

    if (equalsIndex === -1) {
      continue;
    }

    const key = cleaned.slice(0, equalsIndex).trim();
    let value = cleaned.slice(equalsIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    entries[key] = value;
  }

  return entries;
}

const [, , ...commandParts] = process.argv;

if (commandParts.length === 0) {
  console.error('Usage: node scripts/run-with-dotenv.mjs <command> [args...]');
  process.exit(1);
}

const dotenvPath = path.resolve(process.cwd(), '.env');

if (fs.existsSync(dotenvPath)) {
  const dotenvEntries = parseDotenv(fs.readFileSync(dotenvPath, 'utf8'));

  for (const [key, value] of Object.entries(dotenvEntries)) {
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

const child = spawn(commandParts[0], commandParts.slice(1), {
  stdio: 'inherit',
  env: process.env,
  shell: false,
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});
