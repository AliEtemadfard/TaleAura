import { mkdir, readFile, writeFile, rename, chmod, unlink } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

// OAuth credentials never enter the web app, .env examples or content journals.
// Windows encrypts the complete record for the current OS user using DPAPI.
async function dpapi(value, decrypt) {
  const script = `Add-Type -AssemblyName System.Security; $v=[Console]::In.ReadToEnd(); $b=[Convert]::FromBase64String($v); $r=[Security.Cryptography.ProtectedData]::${decrypt ? 'Unprotect' : 'Protect'}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($r))`;
  return new Promise((accept, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '', size = 0;
    const timer = setTimeout(() => child.kill(), 15_000);
    child.stdout.on('data', chunk => { size += chunk.length; if (size > 2_000_000) child.kill(); else output += chunk; });
    child.stderr.resume(); // Never forward PowerShell errors containing credential input.
    child.on('error', () => { clearTimeout(timer); reject(new Error('credential-storage')); });
    child.on('close', code => { clearTimeout(timer); code === 0 && /^[A-Za-z0-9+/=\r\n]+$/.test(output) ? accept(Buffer.from(output.trim(), 'base64')) : reject(new Error('credential-storage')); });
    child.stdin.on('error', () => {});
    child.stdin.end(Buffer.from(value).toString('base64'));
  });
}

export function credentialStorage(directory) {
  const path = resolve(directory, 'chatgpt-auth.json');
  return {
    async read() {
      try {
        const saved = await readFile(path, 'utf8');
        if (Buffer.byteLength(saved) > 2_000_000) throw new Error('credential-storage');
        const envelope = JSON.parse(saved);
        if (process.platform === 'win32') {
          if (envelope.protection !== 'windows-dpapi-user' || typeof envelope.data !== 'string') throw new Error('credential-storage');
          return JSON.parse((await dpapi(Buffer.from(envelope.data, 'base64'), true)).toString('utf8'));
        }
        await chmod(path, 0o600);
        if (envelope.protection !== 'owner-file') throw new Error('credential-storage');
        return envelope.data;
      } catch (error) { if (error.code === 'ENOENT') return null; throw new Error('credential-storage'); }
    },
    async write(data) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const envelope = process.platform === 'win32'
        ? { protection: 'windows-dpapi-user', data: (await dpapi(Buffer.from(JSON.stringify(data)), false)).toString('base64') }
        : { protection: 'owner-file', data };
      const temporary = `${path}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(envelope) + '\n', { encoding: 'utf8', mode: 0o600, flag: 'wx' });
        await rename(temporary, path);
      } finally { await unlink(temporary).catch(() => {}); }
    },
  };
}
