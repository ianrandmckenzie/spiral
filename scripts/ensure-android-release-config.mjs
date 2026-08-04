import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';

const projectRoot = process.cwd();
const gradleFile = path.join(projectRoot, 'src-tauri', 'gen', 'android', 'app', 'build.gradle.kts');

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: projectRoot,
    stdio: 'inherit',
    env: process.env,
    shell: false,
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (!fs.existsSync(gradleFile)) {
  run('npm', ['run', 'android:init']);
} else {
  run('node', ['scripts/apply-android-post-init.mjs']);
}
