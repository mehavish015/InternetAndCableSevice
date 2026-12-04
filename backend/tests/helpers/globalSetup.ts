import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import mongoose from 'mongoose';
import net from 'net';
import path from 'path';

let mongodProc: ChildProcess | null = null;
let tmpDir: string | null = null;

function findMongodExecutable(): string {
  const winDefault = 'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe';
  if (fs.existsSync(winDefault)) return winDefault;
  return 'mongod';
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        const port = addr.port;
        server.close(() => resolve(port));
      } else {
        reject(new Error('Could not allocate free port'));
      }
    });
    server.on('error', reject);
  });
}

async function waitForPort(port: number, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await new Promise<boolean>((resolve) => {
      const sock = net.connect(port, '127.0.0.1');
      sock.once('connect', () => {
        sock.destroy();
        resolve(true);
      });
      sock.once('error', () => {
        sock.destroy();
        resolve(false);
      });
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for mongod on port ${port}`);
}

export async function setup(): Promise<void> {
  if (process.env.MONGODB_TEST_URI) return;

  const port = await getFreePort();
  const baseTmp = path.resolve(process.cwd(), '.db-tmp');
  fs.mkdirSync(baseTmp, { recursive: true });
  tmpDir = fs.mkdtempSync(path.join(baseTmp, 'rs-'));
  const mongodBin = findMongodExecutable();

  mongodProc = spawn(
    mongodBin,
    ['--port', String(port), '--dbpath', tmpDir, '--replSet', 'rs0', '--bind_ip', '127.0.0.1'],
    { stdio: 'ignore' }
  );

  await waitForPort(port);

  const adminConn = await mongoose
    .createConnection(`mongodb://127.0.0.1:${port}/admin?directConnection=true`)
    .asPromise();
  try {
    await adminConn.db!.admin().command({
      replSetInitiate: {
        _id: 'rs0',
        members: [{ _id: 0, host: `127.0.0.1:${port}` }],
      },
    });
  } catch {
    // already initiated
  }

  const start = Date.now();
  while (Date.now() - start < 15000) {
    const status = await adminConn.db!.admin().command({ hello: 1 });
    if (status.isWritablePrimary || status.ismaster) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  await adminConn.close();

  process.env.MONGODB_TEST_URI = `mongodb://127.0.0.1:${port}/amar_ams_test?replicaSet=rs0`;
}

export async function teardown(): Promise<void> {
  if (mongodProc) {
    mongodProc.kill();
    await new Promise((r) => setTimeout(r, 500));
    mongodProc = null;
  }
  if (tmpDir && fs.existsSync(tmpDir)) {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore Windows lock race
    }
    tmpDir = null;
  }
}
