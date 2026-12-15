import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { verifyFirebaseIdToken } from './src/verifyFirebaseToken.js';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

const uploadsDir = path.join(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function detectImageExtension(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'png';
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return 'gif';
  }
  // WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

app.use(express.json());
app.use(express.static(path.join(process.cwd(), 'public')));
app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, siteName: 'Solvex Cybersecurity', version: '1.0' });
});

app.post('/api/upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Autenticação obrigatória para enviar arquivos.' });
      return;
    }

    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({ error: 'E-mail verificado obrigatório para enviar arquivos.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Nenhum arquivo de imagem enviado.' });
      return;
    }

    const ext = detectImageExtension(req.file.buffer);
    if (!ext) {
      res.status(400).json({ error: 'Formato inválido. Utilize apenas PNG, JPG, GIF ou WEBP.' });
      return;
    }

    const filename = `${crypto.randomUUID()}.${ext}`;
    const destPath = path.join(uploadsDir, filename);
    fs.writeFileSync(destPath, req.file.buffer);
    res.json({ url: `/uploads/${filename}` });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Erro ao processar envio.';
    res.status(401).json({ error: msg });
  }
});

app.all('/api/{*splat}', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Rota da API não encontrada.' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'A imagem excede o limite máximo de 10 MB.' });
      return;
    }
    res.status(400).json({ error: `Erro no envio do arquivo: ${err.message}` });
    return;
  }
  const msg = err instanceof Error ? err.message : 'Erro interno do servidor.';
  res.status(500).json({ error: msg });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distClientDir = path.join(process.cwd(), 'dist', 'client');
    app.use(express.static(distClientDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distClientDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Solvex Cybersecurity server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Solvex server:', err);
  process.exit(1);
});
