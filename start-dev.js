const path = require('path');
const { spawn } = require('child_process');

const nextBin = path.join(__dirname, 'node_modules', 'next', 'dist', 'bin', 'next');
const tsxBin = path.join(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const engineScript = path.join(__dirname, 'mini-services', 'auction-engine', 'index.ts');

function attachPipes(proc, name) {
  proc.stdout?.on('data', data => {
    process.stdout.write(`[${name}] ${data}`);
  });
  proc.stderr?.on('data', data => {
    process.stderr.write(`[${name} ERR] ${data}`);
  });
}

console.log('[DevRunner] Spawning Next.js app on port 3000...');
const next = spawn(process.execPath, [nextBin, 'dev', '-p', '3000'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: '3000' },
});
attachPipes(next, 'Next.js');

console.log('[DevRunner] Spawning Auction Engine on port 3003...');
const engine = spawn(process.execPath, [tsxBin, 'watch', engineScript], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: '3003' },
});
attachPipes(engine, 'AuctionEngine');

const cleanup = () => {
  console.log('[DevRunner] Shutting down services...');
  if (next && !next.killed) next.kill();
  if (engine && !engine.killed) engine.kill();
  process.exit();
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
