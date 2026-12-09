import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

const MAX_SAVE_BODY_BYTES = 5 * 1024 * 1024; // 5 MB 上限

function isLocalhostOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return true;
  try {
    const parsed = new URL(originHeader);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function atomicWriteJson(targetPath: string, value: unknown): void {
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(value, null, 2)}\n`, 'utf-8');
  fs.renameSync(tmpPath, targetPath);
}

// Custom plugin to handle local data saving via POST /api/save-data
function localSavePlugin() {
  return {
    name: 'local-save-plugin',
    apply: 'serve' as const,
    configureServer(server: any) {
      server.middlewares.use((req: any, res: any, next: any) => {
        if (req.url === '/api/save-data' && req.method === 'POST') {
          const contentType = String(req.headers['content-type'] || '');
          if (!contentType.includes('application/json')) {
            res.statusCode = 415;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: 'Unsupported Media Type: expected application/json' }));
            return;
          }

          if (!isLocalhostOrigin(typeof req.headers.origin === 'string' ? req.headers.origin : undefined)) {
            res.statusCode = 403;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: 'Forbidden origin' }));
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;
          let aborted = false;

          req.on('data', (chunk: Buffer | string) => {
            if (aborted) return;
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buf.byteLength;
            if (totalBytes > MAX_SAVE_BODY_BYTES) {
              aborted = true;
              res.statusCode = 413;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, error: 'Payload too large (max 5MB)' }));
              req.destroy();
              return;
            }
            chunks.push(buf);
          });

          req.on('end', () => {
            if (aborted) return;
            res.setHeader('Content-Type', 'application/json');
            try {
              const body = Buffer.concat(chunks).toString('utf-8');
              const data = JSON.parse(body);
              if (!data || typeof data !== 'object' || Array.isArray(data)) {
                res.statusCode = 400;
                res.end(JSON.stringify({ success: false, error: 'Invalid payload: expected JSON object' }));
                return;
              }

              const arrayKeys = ['machines', 'items', 'intermediateRecipes', 'recipes'] as const;
              for (const key of arrayKeys) {
                if (data[key] !== undefined && !Array.isArray(data[key])) {
                  res.statusCode = 400;
                  res.end(JSON.stringify({ success: false, error: `Invalid ${key}: expected array` }));
                  return;
                }
              }
              if (
                data.calculatorDb !== undefined &&
                (!data.calculatorDb ||
                  typeof data.calculatorDb !== 'object' ||
                  !Array.isArray(data.calculatorDb.processes) ||
                  !Array.isArray(data.calculatorDb.materials))
              ) {
                res.statusCode = 400;
                res.end(JSON.stringify({ success: false, error: 'Invalid calculatorDb: expected processes and materials arrays' }));
                return;
              }

              const dataDir = path.resolve(__dirname, 'src/data');
              if (data.machines) {
                atomicWriteJson(path.join(dataDir, 'machines.json'), data.machines);
              }
              if (data.items) {
                atomicWriteJson(path.join(dataDir, 'items.json'), data.items);
              }
              if (data.intermediateRecipes) {
                atomicWriteJson(path.join(dataDir, 'intermediateRecipes.json'), data.intermediateRecipes);
              }
              if (data.recipes) {
                atomicWriteJson(path.join(dataDir, 'recipes.json'), data.recipes);
              }
              if (data.calculatorDb) {
                atomicWriteJson(path.join(dataDir, 'calculatorDb.json'), data.calculatorDb);
              }
              res.end(JSON.stringify({ success: true, message: 'Local files updated successfully!' }));
            } catch (err: any) {
              res.statusCode = err instanceof SyntaxError ? 400 : 500;
              res.end(JSON.stringify({ success: false, error: err.message }));
            }
          });
          return;
        }
        next();
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), localSavePlugin()],
  base: './', // Relative base for GitHub Pages support
  server: {
    port: 3000,
    open: true
  }
});
