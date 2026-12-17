import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import * as webpush from 'web-push';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Mendukung ukuran unggahan foto struk beresolusi tinggi (maks 25MB base64)
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // ============================================================================
  // Pembatasan Percobaan Kata Sandi Bertingkat (10x -> 1m, 5x -> 1j -> 24j)
  // ============================================================================
  interface ServerLoginRateRecord {
    stage: number;
    failedAttempts: number;
    lockedUntil: number;
    updatedAt: number;
  }

  const LOGIN_LIMIT_INITIAL_MAX = 10;
  const LOGIN_LIMIT_SUBSEQUENT_MAX = 5;
  const LOGIN_LOCKOUT_TIERS_MS = [60_000, 3_600_000, 86_400_000];
  const loginRateStore = new Map<string, ServerLoginRateRecord>();

  const getClientIpKey = (req: express.Request): string => {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return forwarded || req.ip || 'unknown-ip';
  };

  const getLoginKeys = (req: express.Request, rawEmail: unknown): string[] => {
    const ipKey = `ip:${getClientIpKey(req)}`;
    const cleanEmail = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase().slice(0, 200) : '';
    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return [ipKey, `email:${cleanEmail}`];
    }
    return [ipKey];
  };

  const readEffectiveServerRate = (keys: string[], now = Date.now()): ServerLoginRateRecord => {
    let best: ServerLoginRateRecord = { stage: 0, failedAttempts: 0, lockedUntil: 0, updatedAt: now };
    for (const k of keys) {
      const rec = loginRateStore.get(k);
      if (!rec) continue;
      if (rec.lockedUntil > 0 && rec.lockedUntil <= now) {
        const unlocked: ServerLoginRateRecord = {
          stage: rec.stage,
          failedAttempts: 0,
          lockedUntil: 0,
          updatedAt: now,
        };
        loginRateStore.set(k, unlocked);
      }
      const normalized = loginRateStore.get(k)!;
      const bestLocked = best.lockedUntil > now ? best.lockedUntil : 0;
      const normLocked = normalized.lockedUntil > now ? normalized.lockedUntil : 0;
      if (
        normLocked > bestLocked ||
        (normLocked === bestLocked && normalized.stage > best.stage) ||
        (normLocked === bestLocked && normalized.stage === best.stage && normalized.failedAttempts > best.failedAttempts)
      ) {
        best = normalized;
      }
    }
    return best;
  };

  const pruneLoginRateStore = (now: number) => {
    if (loginRateStore.size <= 4000) return;
    const staleCutoff = now - 48 * 3_600_000;
    for (const [k, rec] of loginRateStore.entries()) {
      if (rec.updatedAt < staleCutoff && rec.lockedUntil <= now) {
        loginRateStore.delete(k);
      }
    }
  };

  app.get('/api/auth/login-limit', (req, res) => {
    const now = Date.now();
    const keys = getLoginKeys(req, req.query?.email);
    const state = readEffectiveServerRate(keys, now);
    const remainingMs = state.lockedUntil > now ? state.lockedUntil - now : 0;
    const maxAttempts = state.stage <= 0 ? LOGIN_LIMIT_INITIAL_MAX : LOGIN_LIMIT_SUBSEQUENT_MAX;
    const nextLockoutMs =
      LOGIN_LOCKOUT_TIERS_MS[Math.min(state.stage, LOGIN_LOCKOUT_TIERS_MS.length - 1)];

    return res.json({
      success: true,
      stage: state.stage,
      failedAttempts: state.failedAttempts,
      maxAttempts,
      remainingMs,
      nextLockoutMs,
    });
  });

  app.post('/api/auth/login-attempt', async (req, res) => {
    const now = Date.now();
    pruneLoginRateStore(now);

    const { email, outcome } = req.body || {};
    if (outcome !== 'failure' && outcome !== 'success') {
      return res.status(400).json({ success: false, error: 'Status percobaan tidak valid.' });
    }

    const keys = getLoginKeys(req, email);

    if (outcome === 'success') {
      const authHeader = String(req.headers.authorization || '').trim();
      const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : '';
      const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
      const supabaseKey = (
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.SUPABASE_ANON_KEY ||
        process.env.VITE_SUPABASE_ANON_KEY ||
        ''
      ).trim();

      if (supabaseUrl && supabaseKey) {
        if (!bearerToken) {
          return res.status(401).json({ success: false, error: 'Token sesi diperlukan.' });
        }
        try {
          const verifier = createClient(supabaseUrl, supabaseKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data, error } = await verifier.auth.getUser(bearerToken);
          if (error || !data?.user) {
            return res.status(401).json({ success: false, error: 'Sesi tidak valid.' });
          }
        } catch {
          return res.status(401).json({ success: false, error: 'Gagal memverifikasi sesi.' });
        }
      }

      for (const k of keys) {
        loginRateStore.delete(k);
      }

      return res.json({
        success: true,
        stage: 0,
        failedAttempts: 0,
        maxAttempts: LOGIN_LIMIT_INITIAL_MAX,
        remainingMs: 0,
        nextLockoutMs: LOGIN_LOCKOUT_TIERS_MS[0],
      });
    }

    const current = readEffectiveServerRate(keys, now);
    if (current.lockedUntil > now) {
      return res.status(429).json({
        success: true,
        stage: current.stage,
        failedAttempts: current.failedAttempts,
        maxAttempts: LOGIN_LIMIT_SUBSEQUENT_MAX,
        remainingMs: current.lockedUntil - now,
        nextLockoutMs:
          LOGIN_LOCKOUT_TIERS_MS[Math.min(current.stage, LOGIN_LOCKOUT_TIERS_MS.length - 1)],
      });
    }

    const maxAttempts = current.stage <= 0 ? LOGIN_LIMIT_INITIAL_MAX : LOGIN_LIMIT_SUBSEQUENT_MAX;
    const nextFailed = current.failedAttempts + 1;
    let updated: ServerLoginRateRecord;

    if (nextFailed >= maxAttempts) {
      const lockoutMs =
        LOGIN_LOCKOUT_TIERS_MS[Math.min(current.stage, LOGIN_LOCKOUT_TIERS_MS.length - 1)];
      updated = {
        stage: current.stage + 1,
        failedAttempts: 0,
        lockedUntil: now + lockoutMs,
        updatedAt: now,
      };
    } else {
      updated = {
        stage: current.stage,
        failedAttempts: nextFailed,
        lockedUntil: 0,
        updatedAt: now,
      };
    }

    for (const k of keys) {
      loginRateStore.set(k, updated);
    }

    return res.json({
      success: true,
      stage: updated.stage,
      failedAttempts: updated.failedAttempts,
      maxAttempts: updated.stage <= 0 ? LOGIN_LIMIT_INITIAL_MAX : LOGIN_LIMIT_SUBSEQUENT_MAX,
      remainingMs: updated.lockedUntil > now ? updated.lockedUntil - now : 0,
      nextLockoutMs:
        LOGIN_LOCKOUT_TIERS_MS[Math.min(updated.stage, LOGIN_LOCKOUT_TIERS_MS.length - 1)],
    });
  });

  // API Route: Migrasi Supabase
  app.post('/api/run-migration', async (req, res) => {
    try {
      const { connectionString, password } = req.body || {};
      const param = connectionString || password;
      const { runSupabaseMigration } = await import('./scripts/migrate.ts');
      const result = await runSupabaseMigration(param);
      res.status(result.success ? 200 : 400).json(result);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err?.message || 'Gagal menjalankan migrasi' });
    }
  });

  const VALID_CATEGORIES = [
    'Makanan & Minuman',
    'Kebutuhan Sehari-hari',
    'Belanja',
    'Transportasi',
    'Tagihan & Utilitas',
    'Kesehatan',
    'Pendidikan',
    'Hiburan',
    'Lainnya',
  ];

  const normalizeReceiptCategory = (rawCat: any): string => {
    const val = String(rawCat || '').trim();
    if (VALID_CATEGORIES.includes(val)) return val;
    const lower = val.toLowerCase();
    if (lower.includes('makan') || lower.includes('minum') || lower.includes('food') || lower.includes('drink') || lower.includes('cafe') || lower.includes('restoran')) return 'Makanan & Minuman';
    if (lower.includes('hari') || lower.includes('grocer') || lower.includes('mart') || lower.includes('supermarket') || lower.includes('kebutuhan')) return 'Kebutuhan Sehari-hari';
    if (lower.includes('belanja') || lower.includes('shop') || lower.includes('retail') || lower.includes('pakaian') || lower.includes('elektronik')) return 'Belanja';
    if (lower.includes('transport') || lower.includes('bensin') || lower.includes('ojek') || lower.includes('parkir') || lower.includes('tol') || lower.includes('travel')) return 'Transportasi';
    if (lower.includes('tagih') || lower.includes('listrik') || lower.includes('air') || lower.includes('internet') || lower.includes('pulsa') || lower.includes('utilit')) return 'Tagihan & Utilitas';
    if (lower.includes('sehat') || lower.includes('apotek') || lower.includes('obat') || lower.includes('klinik') || lower.includes('health') || lower.includes('medical')) return 'Kesehatan';
    if (lower.includes('didik') || lower.includes('buku') || lower.includes('kursus') || lower.includes('edu')) return 'Pendidikan';
    if (lower.includes('hibur') || lower.includes('bioskop') || lower.includes('game') || lower.includes('entertain')) return 'Hiburan';
    return 'Belanja';
  };

  // API Route: Scan Struk Belanja / Receipt OCR dengan Gemini AI
  app.post('/api/scan-receipt', async (req, res) => {
    try {
      const { image, mimeType } = req.body || {};

      if (!image || typeof image !== 'string') {
        return res.status(400).json({
          success: false,
          error: 'Foto struk tidak ditemukan. Silakan ambil atau unggah foto struk belanja Anda.',
        });
      }

      // Bersihkan format base64 jika membawa header data:image/*;base64,
      const headerMatch = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      const cleanBase64 = image.includes('base64,') ? image.split('base64,')[1] : image;
      const cleanMimeType = mimeType || headerMatch?.[1] || 'image/jpeg';

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        return res.status(503).json({
          success: false,
          error: 'Kunci API Gemini (GEMINI_API_KEY) belum dikonfigurasi di server.',
        });
      }

      const promptText = `Anda adalah pakar pembaca struk kasir, nota belanja, dan tanda terima pembayaran otomatis (Receipt Scanner OCR).
Teliti foto struk belanja atau nota pembayaran ini dengan cermat dan ekstrak datanya:
- "amount": Total akhir / grand total pembayaran dalam angka numerik murni tanpa pemisah ribuan (contoh: 72000). Abaikan uang tunai bayar / kembalian; ambil total tagihan/belanja yang dibayar.
- "description": Keterangan singkat nama toko dan barang utama dalam bahasa Indonesia, contoh "Alfamart - Air Mineral & Roti".
- "category": Pilih TEPAT SATU dari daftar berikut (harus sama persis): "Makanan & Minuman", "Kebutuhan Sehari-hari", "Belanja", "Transportasi", "Tagihan & Utilitas", "Kesehatan", "Pendidikan", "Hiburan", "Lainnya".
- "date": Tanggal transaksi format YYYY-MM-DD jika terbaca jelas pada struk, atau string kosong "" jika tidak terbaca.
- "merchant": Nama toko/kasir/gerai jika terbaca.
- "items": Daftar maksimal 6 item barang yang dibeli beserta harganya jika terbaca.
- "rawTotalText": Teks nominal total asli yang tercetak pada struk (misal "Rp 72.000").
- "confidence": "high", "medium", atau "low".`;

      const modelCandidates: Array<{ model: string; timeoutMs: number; thinkingLevel: ThinkingLevel }> = [
        { model: 'gemini-3.1-flash-lite', timeoutMs: 12000, thinkingLevel: ThinkingLevel.MINIMAL },
        { model: 'gemini-4-hydrogen', timeoutMs: 12000, thinkingLevel: ThinkingLevel.LOW },
      ];

      let lastError: any = null;
      for (const candidate of modelCandidates) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
              timeout: candidate.timeoutMs,
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const response = await ai.models.generateContent({
            model: candidate.model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMimeType,
                    data: cleanBase64,
                  },
                },
                {
                  text: promptText,
                },
              ],
            },
            config: {
              thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  amount: { type: Type.NUMBER, description: 'Total akhir pembayaran dalam angka murni.' },
                  description: { type: Type.STRING, description: 'Ringkasan nama toko dan barang utama.' },
                  category: { type: Type.STRING, description: 'Kategori pengeluaran paling sesuai.' },
                  date: { type: Type.STRING, description: 'Tanggal format YYYY-MM-DD atau kosong jika tidak terbaca.' },
                  merchant: { type: Type.STRING, description: 'Nama toko atau merchant.' },
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Daftar item barang yang terbaca.',
                  },
                  rawTotalText: { type: Type.STRING, description: 'Teks total asli seperti di struk.' },
                  confidence: { type: Type.STRING, description: 'Tingkat keyakinan: high, medium, atau low.' },
                },
              },
            },
          });

          const textOutput = (response.text ?? '').trim();
          if (!textOutput) {
            throw new Error('AI tidak mengembalikan hasil pembacaan struk.');
          }

          let parsedData: any;
          try {
            parsedData = JSON.parse(textOutput);
          } catch {
            const cleaned = textOutput.replace(/```json/gi, '').replace(/```/g, '').trim();
            parsedData = JSON.parse(cleaned);
          }

          if (typeof parsedData.amount === 'string') {
            const num = parseFloat(parsedData.amount.replace(/[^0-9.]/g, ''));
            parsedData.amount = isNaN(num) ? 0 : num;
          }
          parsedData.category = normalizeReceiptCategory(parsedData.category);
          if (!parsedData.date) {
            parsedData.date = null;
          }

          return res.json({
            success: true,
            data: parsedData,
          });
        } catch (geminiError: any) {
          lastError = geminiError;
          const status = Number(geminiError?.status || geminiError?.code || 0);
          const msgLower = String(geminiError?.message || '').toLowerCase();
          const isKeyError =
            status === 401 ||
            status === 403 ||
            msgLower.includes('api_key') ||
            msgLower.includes('api key');
          if (isKeyError) {
            break;
          }
        }
      }

      const statusCode = Number(lastError?.status) || 502;
      const errMsgLower = String(lastError?.message || '').toLowerCase();
      const isApiKeyIssue =
        statusCode === 403 ||
        statusCode === 401 ||
        errMsgLower.includes('api_key') ||
        errMsgLower.includes('api key');

      let userError = 'Gagal menganalisis foto struk dengan AI.';
      if (isApiKeyIssue) {
        userError = 'Konfigurasi kunci API Gemini belum valid. Periksa GEMINI_API_KEY pada pengaturan Secrets.';
      } else if (statusCode === 429) {
        userError = 'Permintaan AI sedang padat (batas kuota tercapai). Silakan coba sesaat lagi.';
      } else if (statusCode === 503 || statusCode === 504) {
        userError = 'Server AI sedang sibuk atau lambat merespons. Silakan klik Pindai Ulang beberapa saat lagi.';
      } else if (lastError?.message) {
        userError = `Gagal menganalisis struk: ${lastError.message}`;
      }

      console.error('[scan-receipt] Gemini API error:', lastError?.message || lastError);
      return res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 502).json({
        success: false,
        error: userError,
      });
    } catch (error: any) {
      console.error('Error scanning receipt:', error);
      return res.status(500).json({
        success: false,
        error: error?.message || 'Gagal memproses dan menganalisis foto struk.',
      });
    }
  });

  // API Route: Transkripsi Catatan Suara (Speech-to-Text fallback untuk HP / browser seluler)
  app.post('/api/transcribe-audio', async (req, res) => {
    try {
      const { audio, mimeType } = req.body || {};
      if (!audio || typeof audio !== 'string') {
        return res.status(400).json({
          success: false,
          error: 'Data audio tidak ditemukan.',
        });
      }

      const headerMatch = audio.match(/^data:((?:audio|video|application)\/[a-zA-Z0-9.+-]+)(?:;[^,]*)?;base64,/i);
      const cleanBase64 = audio.includes('base64,') ? audio.split('base64,')[1] : audio;
      const rawMime = String(mimeType || headerMatch?.[1] || 'audio/webm');
      // Gemini inlineData expects clean audio/* base MIME type without ';codecs=...'
      let cleanMimeType = rawMime.split(';')[0].trim().toLowerCase() || 'audio/webm';
      if (cleanMimeType.startsWith('video/')) {
        cleanMimeType = cleanMimeType.replace(/^video\//, 'audio/');
      } else if (!cleanMimeType.startsWith('audio/')) {
        cleanMimeType = 'audio/webm';
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        return res.status(503).json({
          success: false,
          error: 'Kunci API Gemini (GEMINI_API_KEY) belum dikonfigurasi di server.',
        });
      }

      const promptText =
        'Dengarkan rekaman suara ini dengan saksama dan transkripsikan seluruh ucapan menjadi teks bahasa Indonesia (atau sesuai bahasa yang diucapkan) secara akurat dan rapi dengan tanda baca yang baik. Kembalikan HANYA teks hasil transkripsinya saja tanpa tanda kutip, label, atau penjelasan tambahan. Jika benar-benar hening tanpa ucapan, kembalikan string kosong.';

      const modelCandidates = ['gemini-3.5-transcribe', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
      let lastError: any = null;
      let anySuccessEmpty = false;

      for (const model of modelCandidates) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
              timeout: 12000,
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const response = await ai.models.generateContent({
            model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMimeType,
                    data: cleanBase64,
                  },
                },
                { text: promptText },
              ],
            },
          });

          const transcript = (response.text ?? '').trim();
          if (transcript) {
            return res.json({
              success: true,
              transcript,
            });
          }
          anySuccessEmpty = true;
        } catch (err: any) {
          lastError = err;
          const status = Number(err?.status || err?.code || 0);
          const msgLower = String(err?.message || '').toLowerCase();
          if (status === 401 || status === 403 || msgLower.includes('api_key') || msgLower.includes('api key')) {
            break;
          }
        }
      }

      if (anySuccessEmpty) {
        return res.json({
          success: true,
          transcript: '',
        });
      }

      console.error('[transcribe-audio] Gemini API error:', lastError?.message || lastError);
      return res.status(Number(lastError?.status) || 502).json({
        success: false,
        error: lastError?.message || 'Gagal mentranskripsikan rekaman suara.',
      });
    } catch (error: any) {
      console.error('Error transcribing audio:', error);
      return res.status(500).json({
        success: false,
        error: error?.message || 'Gagal memproses rekaman audio.',
      });
    }
  });

  // ============================================================================
  // Web Push VAPID API Routes (web-push + Supabase push_subscriptions)
  // ============================================================================

  const sanitizeVapidKey = (rawKey: unknown): string => {
    if (typeof rawKey !== 'string') return '';
    return rawKey
      .trim()
      .replace(/^['"`]+|['"`]+$/g, '')
      .replace(/\s+/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  };

  const buildDeterministicPushId = (endpoint: string): string =>
    `push_${crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32)}`;

  const getVapidConfig = () => {
    const publicKey = sanitizeVapidKey(process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '');
    const privateKey = sanitizeVapidKey(process.env.VAPID_PRIVATE_KEY || '');
    const rawSubject = (process.env.VAPID_SUBJECT || 'mailto:admin@ascendjournal.app').trim();
    const subject =
      rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://')
        ? rawSubject
        : `mailto:${rawSubject}`;
    return { publicKey, privateKey, subject };
  };

  const ensureVapidConfigured = (): { ok: true; publicKey: string } | { ok: false; error: string } => {
    const { publicKey, privateKey, subject } = getVapidConfig();
    if (!publicKey || !privateKey) {
      return {
        ok: false,
        error:
          'Environment variable VAPID_PUBLIC_KEY dan VAPID_PRIVATE_KEY belum dikonfigurasi di server.',
      };
    }
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      return { ok: true, publicKey };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Konfigurasi VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT tidak valid.',
      };
    }
  };

  const isBlockedHostname = (hostname: string): boolean => {
    const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return true;
    }
    // IPv4 private / loopback / link-local ranges
    const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
      const [, a, b] = ipv4Match.map(Number);
      if (
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      ) {
        return true;
      }
    }
    // IPv6 loopback / ULA / link-local
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
      return true;
    }
    return false;
  };

  const isValidPushEndpoint = (endpoint: unknown): endpoint is string => {
    if (typeof endpoint !== 'string') return false;
    const trimmed = endpoint.trim();
    if (trimmed.length < 16 || trimmed.length > 2048) return false;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return false;
      if (!parsed.hostname || isBlockedHostname(parsed.hostname)) return false;
      return true;
    } catch {
      return false;
    }
  };

  interface ValidatedPushSubscription {
    endpoint: string;
    expirationTime: number | null;
    keys: {
      p256dh: string;
      auth: string;
    };
  }

  const validatePushSubscription = (raw: any): ValidatedPushSubscription | null => {
    if (!raw || typeof raw !== 'object') return null;
    if (!isValidPushEndpoint(raw.endpoint)) return null;
    const p256dh = sanitizeVapidKey(raw.keys?.p256dh);
    const authKey = sanitizeVapidKey(raw.keys?.auth);
    const base64UrlRegex = /^[A-Za-z0-9_-]+$/;
    if (
      p256dh.length < 20 ||
      p256dh.length > 512 ||
      !base64UrlRegex.test(p256dh) ||
      authKey.length < 10 ||
      authKey.length > 256 ||
      !base64UrlRegex.test(authKey)
    ) {
      return null;
    }
    return {
      endpoint: raw.endpoint.trim(),
      expirationTime: typeof raw.expirationTime === 'number' ? raw.expirationTime : null,
      keys: {
        p256dh,
        auth: authKey,
      },
    };
  };

  const sanitizeNotificationPath = (rawUrl: unknown): string => {
    if (typeof rawUrl !== 'string') return '/';
    const trimmed = rawUrl.trim().slice(0, 300);
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      return trimmed;
    }
    return '/';
  };

  const getServerSupabaseEnv = () => {
    const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    return { url, anonKey, serviceRoleKey };
  };

  const createSupabaseAdminClient = (): SupabaseClient | null => {
    const { url, serviceRoleKey } = getServerSupabaseEnv();
    if (!url || !serviceRoleKey) return null;
    return createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  };

  const createSupabaseUserClient = (accessToken: string): SupabaseClient | null => {
    const { url, anonKey } = getServerSupabaseEnv();
    if (!url || !anonKey || !accessToken) return null;
    return createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });
  };

  const safeCompareSecret = (provided: string, expected: string): boolean => {
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  };

  type PushCaller =
    | { kind: 'cron' }
    | { kind: 'user'; userId: string; email: string | null; isAdmin: boolean; token: string };

  const authenticatePushCaller = async (req: express.Request): Promise<PushCaller | null> => {
    const pushSecret = (process.env.PUSH_API_SECRET || '').trim();
    const authHeader = String(req.headers.authorization || '').trim();
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const headerSecret = String(req.headers['x-push-secret'] || '').trim();

    if (pushSecret && ((headerSecret && safeCompareSecret(headerSecret, pushSecret)) || (bearerToken && safeCompareSecret(bearerToken, pushSecret)))) {
      return { kind: 'cron' };
    }

    if (!bearerToken) {
      return null;
    }

    const { url, anonKey, serviceRoleKey } = getServerSupabaseEnv();
    const verifyKey = serviceRoleKey || anonKey;
    if (!url || !verifyKey) {
      return null;
    }

    try {
      const verifier = createClient(url, verifyKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await verifier.auth.getUser(bearerToken);
      if (error || !data?.user) {
        return null;
      }

      const user = data.user;
      let isAdmin = user.app_metadata?.role === 'admin';

      if (!isAdmin) {
        const dbClient = createSupabaseAdminClient() || createSupabaseUserClient(bearerToken);
        if (dbClient) {
          const { data: profileRow } = await dbClient
            .from('user_profiles')
            .select('role')
            .eq('id', user.id)
            .maybeSingle();
          if (profileRow?.role === 'admin') {
            isAdmin = true;
          }
        }
      }

      return {
        kind: 'user',
        userId: user.id,
        email: user.email || null,
        isAdmin,
        token: bearerToken,
      };
    } catch {
      return null;
    }
  };

  const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];

  const sanitizeTimeZone = (rawTz: unknown): string => {
    const candidate = typeof rawTz === 'string' ? rawTz.trim().slice(0, 80) : '';
    if (!candidate) return 'Asia/Jakarta';
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
      return candidate;
    } catch {
      return 'Asia/Jakarta';
    }
  };

  const sanitizeNotificationPrefs = (raw: any): Record<string, any> => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, any> = {};
    if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled;
    if (typeof raw.agendaReminders === 'boolean') out.agendaReminders = raw.agendaReminders;
    if (typeof raw.agendaPreCutoffReminder === 'boolean') {
      out.agendaPreCutoffReminder = raw.agendaPreCutoffReminder;
    }
    if (typeof raw.agendaReminderHour === 'number' && Number.isFinite(raw.agendaReminderHour)) {
      out.agendaReminderHour = Math.max(0, Math.min(23, Math.floor(raw.agendaReminderHour)));
    }
    if (typeof raw.calendarReminders === 'boolean') out.calendarReminders = raw.calendarReminders;
    if (typeof raw.habitReminders === 'boolean') out.habitReminders = raw.habitReminders;
    if (typeof raw.habitReminderHour === 'number' && Number.isFinite(raw.habitReminderHour)) {
      out.habitReminderHour = Math.max(0, Math.min(23, Math.floor(raw.habitReminderHour)));
    }
    if (Array.isArray(raw.closedMonthKeys)) {
      out.closedMonthKeys = Array.from(
        new Set(
          raw.closedMonthKeys.filter(
            (item: unknown): item is string =>
              typeof item === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(item)
          )
        )
      ).slice(-24);
    }
    return out;
  };

  const getLocalClockParts = (now: Date, timeZone: string) => {
    const tz = sanitizeTimeZone(timeZone);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    const year = Number(map.year) || now.getUTCFullYear();
    const month = Number(map.month) || now.getUTCMonth() + 1;
    const monthIndex = month - 1;
    const day = Number(map.day) || now.getUTCDate();
    let hour = Number(map.hour);
    if (!Number.isFinite(hour) || hour === 24) hour = 0;
    const minute = Number(map.minute) || 0;
    const second = Number(map.second) || 0;
    const todayStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const nowMinutes = hour * 60 + minute;
    const remainingSecToday = Math.max(0, 24 * 3600 - (hour * 3600 + minute * 60 + second));
    const remainingHoursTotal = remainingSecToday / 3600;
    const remH = Math.floor(remainingSecToday / 3600);
    const remM = Math.floor((remainingSecToday % 3600) / 60);
    const remS = remainingSecToday % 60;
    const countdownDetailed = `${String(remH).padStart(2, '0')}j ${String(remM).padStart(2, '0')}m ${String(remS).padStart(2, '0')}d`;
    const totalDaysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const daysRemainingInMonth = Math.max(0, totalDaysInMonth - day);

    return {
      tz,
      year,
      monthIndex,
      monthName: MONTH_NAMES_ID[monthIndex] || 'Bulan Ini',
      day,
      hour,
      minute,
      second,
      todayStr,
      nowMinutes,
      remainingHoursTotal,
      countdownDetailed,
      totalDaysInMonth,
      daysRemainingInMonth,
    };
  };

  const sentPushDedupCache = new Map<string, number>();
  let isSchedulerRunning = false;
  let lastSchedulerRunAt: string | null = null;
  let schedulerActive = false;

  const runScheduledPushNotifications = async (): Promise<{
    ran: boolean;
    reason?: string;
    usersChecked: number;
    notificationsSent: number;
    failed: number;
  }> => {
    if (isSchedulerRunning) {
      return { ran: false, reason: 'already-running', usersChecked: 0, notificationsSent: 0, failed: 0 };
    }

    const vapidStatus = ensureVapidConfigured();
    if (vapidStatus.ok === false) {
      return { ran: false, reason: 'vapid-not-configured', usersChecked: 0, notificationsSent: 0, failed: 0 };
    }

    const adminDb = createSupabaseAdminClient();
    if (!adminDb) {
      return { ran: false, reason: 'supabase-admin-not-configured', usersChecked: 0, notificationsSent: 0, failed: 0 };
    }

    isSchedulerRunning = true;
    lastSchedulerRunAt = new Date().toISOString();
    let usersChecked = 0;
    let notificationsSent = 0;
    let failed = 0;

    try {
      // Bersihkan cache memori dedup > 48 jam
      const cutoffMs = Date.now() - 48 * 3600 * 1000;
      for (const [k, ts] of sentPushDedupCache.entries()) {
        if (ts < cutoffMs) sentPushDedupCache.delete(k);
      }

      // 1. Ambil seluruh push_subscriptions aktif
      let subRows: any[] = [];
      const subQueryFull = await adminDb
        .from('push_subscriptions')
        .select('id, user_id, endpoint, p256dh, auth, subscription, timezone, notification_prefs, updated_at')
        .eq('is_active', true);

      if (
        subQueryFull.error &&
        (subQueryFull.error.code === '42703' ||
          subQueryFull.error.message?.includes('timezone') ||
          subQueryFull.error.message?.includes('notification_prefs'))
      ) {
        const subQueryBasic = await adminDb
          .from('push_subscriptions')
          .select('id, user_id, endpoint, p256dh, auth, subscription, updated_at')
          .eq('is_active', true);
        subRows = Array.isArray(subQueryBasic.data) ? subQueryBasic.data : [];
      } else {
        subRows = Array.isArray(subQueryFull.data) ? subQueryFull.data : [];
      }

      if (subRows.length === 0) {
        return { ran: true, usersChecked: 0, notificationsSent: 0, failed: 0 };
      }

      const subsByUser = new Map<string, any[]>();
      for (const row of subRows) {
        if (!row?.user_id) continue;
        const list = subsByUser.get(row.user_id) || [];
        list.push(row);
        subsByUser.set(row.user_id, list);
      }

      const userIds = Array.from(subsByUser.keys());
      usersChecked = userIds.length;

      // 2. Ambil agendas, habits, dan log dedup secara batch
      const agendasPromise = adminDb
        .from('agendas')
        .select('id, user_id, title, date, days, created_at')
        .in('user_id', userIds);

      const habitsPromise = (async () => {
        const full = await adminDb
          .from('habits')
          .select('id, user_id, title, completed_today, last_completed_date, completed_dates')
          .in('user_id', userIds);
        if (full.error && (full.error.code === '42703' || full.error.message?.includes('completed_dates'))) {
          return adminDb
            .from('habits')
            .select('id, user_id, title, completed_today, last_completed_date')
            .in('user_id', userIds);
        }
        return full;
      })();

      const logsSinceIso = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
      const logsPromise = adminDb
        .from('push_notification_logs')
        .select('user_id, dedup_key')
        .in('user_id', userIds)
        .gte('sent_at', logsSinceIso);

      const pdfReportsPromise = (async () => {
        try {
          return await adminDb
            .from('pdf_reports')
            .select('user_id, period_year, period_month')
            .in('user_id', userIds);
        } catch {
          return { data: [], error: null };
        }
      })();

      const calendarEventsPromise = (async () => {
        try {
          return await adminDb
            .from('calendar_events')
            .select('id, user_id, title, event_date, event_time, completed')
            .in('user_id', userIds)
            .eq('completed', false);
        } catch {
          return { data: [], error: null };
        }
      })();

      const [agendasRes, habitsRes, logsRes, pdfReportsRes, calendarEventsRes] = await Promise.all([
        agendasPromise,
        habitsPromise,
        logsPromise,
        pdfReportsPromise,
        calendarEventsPromise,
      ]);

      const agendasByUser = new Map<string, any[]>();
      for (const a of agendasRes.data || []) {
        const list = agendasByUser.get(a.user_id) || [];
        list.push(a);
        agendasByUser.set(a.user_id, list);
      }

      const habitsByUser = new Map<string, any[]>();
      for (const h of habitsRes.data || []) {
        const list = habitsByUser.get(h.user_id) || [];
        list.push(h);
        habitsByUser.set(h.user_id, list);
      }

      const calendarEventsByUser = new Map<string, any[]>();
      if (!calendarEventsRes.error && Array.isArray(calendarEventsRes.data)) {
        for (const ev of calendarEventsRes.data) {
          const list = calendarEventsByUser.get(ev.user_id) || [];
          list.push(ev);
          calendarEventsByUser.set(ev.user_id, list);
        }
      }

      const dbSentLogsAvailable = !logsRes.error;
      const dbSentByUser = new Map<string, Set<string>>();
      if (dbSentLogsAvailable && Array.isArray(logsRes.data)) {
        for (const l of logsRes.data) {
          const set = dbSentByUser.get(l.user_id) || new Set<string>();
          set.add(l.dedup_key);
          dbSentByUser.set(l.user_id, set);
        }
      }

      const closedPeriodsByUser = new Map<string, Set<string>>();
      if (!pdfReportsRes.error && Array.isArray(pdfReportsRes.data)) {
        for (const rep of pdfReportsRes.data) {
          if (!rep?.user_id || !rep?.period_year || !rep?.period_month) continue;
          const periodKey = `${Number(rep.period_year)}-${String(Number(rep.period_month)).padStart(2, '0')}`;
          const set = closedPeriodsByUser.get(rep.user_id) || new Set<string>();
          set.add(periodKey);
          closedPeriodsByUser.set(rep.user_id, set);
        }
      }

      const now = new Date();
      const expiredEndpoints: string[] = [];

      for (const userId of userIds) {
        const userSubs = subsByUser.get(userId) || [];
        if (userSubs.length === 0) continue;

        const sortedSubs = [...userSubs].sort(
          (a, b) => new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime()
        );
        const primarySub = sortedSubs[0];
        const rawPrefs =
          primarySub.notification_prefs && typeof primarySub.notification_prefs === 'object'
            ? primarySub.notification_prefs
            : {};

        if (rawPrefs.enabled === false) continue;

        const calendarReminders = rawPrefs.calendarReminders !== false;
        const habitReminders = rawPrefs.habitReminders === true;

        const clock = getLocalClockParts(now, primarySub.timezone);
        const userHabits = habitsByUser.get(userId) || [];
        const userCalendarEvents = calendarEventsByUser.get(userId) || [];
        const userSentKeys = dbSentByUser.get(userId) || new Set<string>();

        interface ScheduledNotifCandidate {
          dedupKey: string;
          type: string;
          title: string;
          body: string;
          tag: string;
          url: string;
        }
        const candidates: ScheduledNotifCandidate[] = [];

        // 1. Pengingat Agenda Harian & Sebelum Pukul 22.00 khusus muncul di dalam aplikasi saja
        // (tidak dikirim sebagai push notification ke perangkat pengguna).

        // 1B. Pengingat Agenda Kalender (1 jam sebelum jam agenda dimulai, tepat sekali per jadwal)
        if (calendarReminders && userCalendarEvents.length > 0) {
          const clockLocalMs = Date.UTC(
            clock.year,
            clock.monthIndex,
            clock.day,
            clock.hour,
            clock.minute,
            clock.second
          );

          for (const ev of userCalendarEvents) {
            if (!ev || ev.completed) continue;
            const dateStr = String(ev.event_date || '').slice(0, 10);
            const dateMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (!dateMatch) continue;

            const timeRaw = String(ev.event_time || '').trim();
            const timeMatch = timeRaw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
            if (!timeMatch) continue;

            const ey = Number(dateMatch[1]);
            const em = Number(dateMatch[2]);
            const ed = Number(dateMatch[3]);
            const eh = Number(timeMatch[1]);
            const eMin = Number(timeMatch[2]);
            if (
              em < 1 || em > 12 ||
              ed < 1 || ed > 31 ||
              eh < 0 || eh > 23 ||
              eMin < 0 || eMin > 59
            ) {
              continue;
            }

            const normalizedTime = `${String(eh).padStart(2, '0')}:${String(eMin).padStart(2, '0')}`;
            const eventStartLocalMs = Date.UTC(ey, em - 1, ed, eh, eMin, 0);
            const remindStartLocalMs = eventStartLocalMs - 60 * 60 * 1000;

            if (clockLocalMs >= remindStartLocalMs && clockLocalMs < eventStartLocalMs) {
              const titleText = String(ev.title || 'Jadwal Kalender').trim();
              candidates.push({
                dedupKey: `calendar_event_1h:${ev.id}:${dateStr}:${normalizedTime}`,
                type: 'calendar_event_1h',
                title: `📅 Pengingat Jadwal: ${titleText}`,
                body: `Hari ini kamu memiliki jadwal "${titleText}" pada jam ${normalizedTime}, apakah kamu sudah siap untuk melaksanakan jadwal tersebut?`,
                tag: `ascend-calendar-1h-${ev.id}-${dateStr}-${normalizedTime}`,
                url: '/?open=calendar',
              });
            }
          }
        }

        // 2. Pengingat Kebiasaan & Streak (5 jam & 3 jam sebelum jam 12 malam)
        if (habitReminders && clock.remainingHoursTotal > 0 && clock.remainingHoursTotal <= 5) {
          for (const habit of userHabits) {
            const completedDates = Array.isArray(habit.completed_dates) ? habit.completed_dates : [];
            const isDone =
              habit.last_completed_date === clock.todayStr ||
              completedDates.includes(clock.todayStr) ||
              (Boolean(habit.completed_today) && !habit.last_completed_date);
            if (isDone) continue;

            if (clock.remainingHoursTotal <= 3) {
              candidates.push({
                dedupKey: `habit_3h:${habit.id}:${clock.todayStr}`,
                type: 'habit_3h',
                title: `⏰ Pengingat: ${habit.title}`,
                body: `Ayo lakukan kebiasaan ${habit.title}, masih ada waktu! (Tersisa ${clock.countdownDetailed} menuju jam 12 malam)`,
                tag: `habit-deadline-3h-${habit.id}-${clock.todayStr}`,
                url: '/',
              });
            } else if (clock.remainingHoursTotal <= 5 && clock.remainingHoursTotal > 3) {
              candidates.push({
                dedupKey: `habit_5h:${habit.id}:${clock.todayStr}`,
                type: 'habit_5h',
                title: `⏰ Pengingat: ${habit.title}`,
                body: `Ayo lakukan kebiasaan ${habit.title}, masih ada waktu! (Tersisa ${clock.countdownDetailed} menuju jam 12 malam)`,
                tag: `habit-deadline-5h-${habit.id}-${clock.todayStr}`,
                url: '/',
              });
            }
          }
        }

        // 4. Pengingat Akhir Bulan / Tutup Bulan (hanya 2 kali pada 2 hari terakhir & berhenti jika sudah tutup bulan)
        const currentPeriodKey = `${clock.year}-${String(clock.monthIndex + 1).padStart(2, '0')}`;
        const prefClosedKeys = Array.isArray(rawPrefs.closedMonthKeys) ? rawPrefs.closedMonthKeys : [];
        const dbClosedKeys = closedPeriodsByUser.get(userId);
        const isMonthClosed =
          prefClosedKeys.includes(currentPeriodKey) || Boolean(dbClosedKeys?.has(currentPeriodKey));

        if (!isMonthClosed) {
          if (clock.daysRemainingInMonth === 1 && clock.hour >= 12) {
            candidates.push({
              dedupKey: `month_closing:${clock.year}-${clock.monthIndex}:day1`,
              type: 'month_closing',
              title: `📅 Pengingat Tutup Bulan ${clock.monthName} (1/2)`,
              body: `2 hari sebelum bulan ${clock.monthName} ${clock.year} berakhir! Ketuk notifikasi ini untuk langsung masuk ke halaman Tutup Bulan & Arsip PDF.`,
              tag: `ascend-month-closing-${clock.year}-${clock.monthIndex}-day1`,
              url: '/?open=close-month',
            });
          } else if (clock.daysRemainingInMonth === 0 && clock.hour >= 19) {
            candidates.push({
              dedupKey: `month_closing:${clock.year}-${clock.monthIndex}:day2`,
              type: 'month_closing',
              title: `⏳ Pengingat Terakhir Tutup Bulan ${clock.monthName} (2/2)`,
              body: `Hari terakhir bulan ${clock.monthName} ${clock.year} pukul 19.00. Ketuk notifikasi ini untuk langsung masuk ke halaman Tutup Bulan & Arsip PDF.`,
              tag: `ascend-month-closing-${clock.year}-${clock.monthIndex}-day2`,
              url: '/?open=close-month',
            });
          }
        }

        // Kirim kandidat yang belum pernah dikirim hari ini
        const validSubs = userSubs
          .map((row) =>
            validatePushSubscription(
              row.subscription || {
                endpoint: row.endpoint,
                keys: { p256dh: row.p256dh, auth: row.auth },
              }
            )
          )
          .filter((s): s is ValidatedPushSubscription => Boolean(s));

        if (validSubs.length === 0) continue;

        for (const item of candidates) {
          const cacheKey = `${userId}::${item.dedupKey}`;
          if (sentPushDedupCache.has(cacheKey) || userSentKeys.has(item.dedupKey)) {
            continue;
          }

          const payloadStr = JSON.stringify({
            title: item.title,
            body: item.body,
            url: item.url,
            dedupKey: item.dedupKey,
            tag: item.tag,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
          });

          let sentForItem = 0;
          await Promise.allSettled(
            validSubs.map(async (sub) => {
              try {
                await webpush.sendNotification(sub, payloadStr, {
                  TTL: 43200,
                  urgency: 'high',
                });
                sentForItem += 1;
              } catch (pushErr: any) {
                failed += 1;
                const statusCode = Number(pushErr?.statusCode || 0);
                if (statusCode === 404 || statusCode === 410) {
                  expiredEndpoints.push(sub.endpoint);
                } else {
                  console.warn('[push/scheduler] web-push error:', pushErr?.message || pushErr);
                }
              }
            })
          );

          if (sentForItem > 0) {
            notificationsSent += sentForItem;
            sentPushDedupCache.set(cacheKey, Date.now());
            userSentKeys.add(item.dedupKey);
            if (dbSentLogsAvailable) {
              const logId = `plog_${crypto
                .createHash('sha256')
                .update(`${userId}:${item.dedupKey}`)
                .digest('hex')
                .slice(0, 32)}`;
              try {
                await adminDb
                  .from('push_notification_logs')
                  .upsert(
                    {
                      id: logId,
                      user_id: userId,
                      dedup_key: item.dedupKey,
                      notification_type: item.type,
                      sent_at: new Date().toISOString(),
                    },
                    { onConflict: 'user_id,dedup_key' }
                  );
              } catch {}
            }
          }
        }
      }

      if (expiredEndpoints.length > 0) {
        try {
          await adminDb
            .from('push_subscriptions')
            .delete()
            .in('endpoint', Array.from(new Set(expiredEndpoints)));
        } catch {}
      }

      return { ran: true, usersChecked, notificationsSent, failed };
    } catch (err: any) {
      console.warn('[push/scheduler] error:', err?.message || err);
      return { ran: false, reason: err?.message || 'scheduler-error', usersChecked, notificationsSent, failed };
    } finally {
      isSchedulerRunning = false;
    }
  };

  // Endpoint publik aman untuk membaca VAPID Public Key (tidak pernah membocorkan private key)
  app.get('/api/push/vapid-public-key', (_req, res) => {
    const { publicKey } = getVapidConfig();
    return res.json({
      success: true,
      configured: Boolean(publicKey),
      publicKey: publicKey || null,
    });
  });

  // Endpoint status kesiapan Push VAPID & penjadwal otomatis (digunakan UI untuk cek di dalam aplikasi)
  app.get('/api/push/status', async (req, res) => {
    try {
      const vapidStatus = ensureVapidConfigured();
      const { url, anonKey, serviceRoleKey } = getServerSupabaseEnv();
      const supabaseConfigured = Boolean(url && (anonKey || serviceRoleKey));
      const supabaseAdminConfigured = Boolean(url && serviceRoleKey);

      const caller = await authenticatePushCaller(req).catch(() => null);
      let userSubscribed = false;
      let userSubscriptionCount = 0;

      if (caller && caller.kind === 'user') {
        const dbClient = createSupabaseAdminClient() || createSupabaseUserClient(caller.token);
        if (dbClient) {
          const { count } = await dbClient
            .from('push_subscriptions')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', caller.userId)
            .eq('is_active', true);
          userSubscriptionCount = typeof count === 'number' ? count : 0;
          userSubscribed = userSubscriptionCount > 0;
        }
      }

      return res.json({
        success: true,
        vapidConfigured: vapidStatus.ok,
        supabaseConfigured,
        supabaseAdminConfigured,
        schedulerActive: schedulerActive && vapidStatus.ok && supabaseAdminConfigured,
        lastSchedulerRunAt,
        userSubscribed,
        userSubscriptionCount,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Gagal memeriksa status push server.',
      });
    }
  });

  // Simpan / perbarui data langganan PushSubscription, timezone, & preferensi ke Supabase push_subscriptions
  app.post('/api/push/subscribe', async (req, res) => {
    try {
      const caller = await authenticatePushCaller(req);
      if (!caller || caller.kind !== 'user') {
        return res.status(401).json({
          success: false,
          error: 'Sesi pengguna diperlukan untuk menyimpan langganan push notification.',
        });
      }

      const validatedSub = validatePushSubscription(req.body?.subscription ?? req.body);
      if (!validatedSub) {
        return res.status(400).json({
          success: false,
          error: 'Format PushSubscription tidak valid.',
        });
      }

      const adminDb = createSupabaseAdminClient();
      const dbClient = adminDb || createSupabaseUserClient(caller.token);
      if (!dbClient) {
        return res.status(503).json({
          success: false,
          error: 'Konfigurasi Supabase di server belum lengkap (SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY).',
        });
      }

      const nowIso = new Date().toISOString();
      const userAgent = String(req.headers['user-agent'] || '').slice(0, 250) || null;
      const timezone = sanitizeTimeZone(req.body?.timezone);
      const notificationPrefs = sanitizeNotificationPrefs(req.body?.notificationPrefs);

      const { data: existingRows } = await dbClient
        .from('push_subscriptions')
        .select('id, user_id, created_at, updated_at')
        .eq('endpoint', validatedSub.endpoint)
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false });

      const existingPrimary = Array.isArray(existingRows) && existingRows.length > 0 ? existingRows[0] : null;
      const duplicateIds = Array.isArray(existingRows)
        ? existingRows
            .slice(1)
            .map((row: any) => row?.id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [];

      if (duplicateIds.length > 0) {
        await dbClient.from('push_subscriptions').delete().in('id', duplicateIds);
      }

      let action: 'created' | 'updated' = existingPrimary ? 'updated' : 'created';
      let reassigned = Boolean(existingPrimary && existingPrimary.user_id !== caller.userId);
      let targetId: string = existingPrimary?.id || buildDeterministicPushId(validatedSub.endpoint);
      let dbError: any = null;

      if (existingPrimary) {
        const updatePayload: any = {
          user_id: caller.userId,
          endpoint: validatedSub.endpoint,
          p256dh: validatedSub.keys.p256dh,
          auth: validatedSub.keys.auth,
          subscription: validatedSub,
          user_agent: userAgent,
          timezone,
          notification_prefs: notificationPrefs,
          is_active: true,
          updated_at: nowIso,
        };

        let { error } = await dbClient
          .from('push_subscriptions')
          .update(updatePayload)
          .eq('id', existingPrimary.id);

        if (
          error &&
          (error.code === '42703' ||
            error.message?.includes('timezone') ||
            error.message?.includes('notification_prefs'))
        ) {
          delete updatePayload.timezone;
          delete updatePayload.notification_prefs;
          const retry = await dbClient
            .from('push_subscriptions')
            .update(updatePayload)
            .eq('id', existingPrimary.id);
          error = retry.error;
        }
        dbError = error;
      } else {
        const upsertPayload: any = {
          id: targetId,
          user_id: caller.userId,
          endpoint: validatedSub.endpoint,
          p256dh: validatedSub.keys.p256dh,
          auth: validatedSub.keys.auth,
          subscription: validatedSub,
          user_agent: userAgent,
          timezone,
          notification_prefs: notificationPrefs,
          is_active: true,
          updated_at: nowIso,
        };

        let { data: upsertedRow, error } = await dbClient
          .from('push_subscriptions')
          .upsert(upsertPayload, { onConflict: 'endpoint' })
          .select('id, user_id')
          .maybeSingle();

        if (
          error &&
          (error.code === '42703' ||
            error.message?.includes('timezone') ||
            error.message?.includes('notification_prefs'))
        ) {
          delete upsertPayload.timezone;
          delete upsertPayload.notification_prefs;
          const retry = await dbClient
            .from('push_subscriptions')
            .upsert(upsertPayload, { onConflict: 'endpoint' })
            .select('id, user_id')
            .maybeSingle();
          upsertedRow = retry.data;
          error = retry.error;
        }

        // Jika server tidak memiliki service_role key dan endpoint sebelumnya dimiliki user_id lain,
        // fallback ke fungsi SECURITY DEFINER upsert_my_push_subscription di Supabase.
        if (
          error &&
          !adminDb &&
          (error.code === '42501' || error.message?.toLowerCase().includes('row-level security'))
        ) {
          const { data: rpcData, error: rpcError } = await dbClient.rpc('upsert_my_push_subscription', {
            p_endpoint: validatedSub.endpoint,
            p_p256dh: validatedSub.keys.p256dh,
            p_auth: validatedSub.keys.auth,
            p_subscription: validatedSub,
            p_user_agent: userAgent,
            p_timezone: timezone,
            p_notification_prefs: notificationPrefs,
          });
          if (!rpcError && rpcData) {
            error = null;
            if (typeof rpcData.id === 'string') targetId = rpcData.id;
            if (rpcData.action === 'updated' || rpcData.action === 'created') {
              action = rpcData.action;
            }
            reassigned = Boolean(rpcData.reassigned);
          } else if (rpcError) {
            error = rpcError;
          }
        } else if (!error && upsertedRow?.id) {
          targetId = upsertedRow.id;
        }

        dbError = error;
      }

      if (dbError) {
        return res.status(500).json({
          success: false,
          error: `Gagal menyimpan subscription ke Supabase: ${dbError.message}`,
        });
      }

      return res.json({
        success: true,
        action,
        reassigned,
        id: targetId,
        endpoint: validatedSub.endpoint,
        message:
          action === 'updated'
            ? 'Langganan notifikasi perangkat berhasil diperbarui tanpa duplikasi data.'
            : 'Langganan notifikasi perangkat berhasil disimpan.',
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Gagal memproses pendaftaran push notification.',
      });
    }
  });

  // Perbarui zona waktu & toggle preferensi notifikasi pengguna pada subscription aktif
  app.post('/api/push/preferences', async (req, res) => {
    try {
      const caller = await authenticatePushCaller(req);
      if (!caller || caller.kind !== 'user') {
        return res.status(401).json({
          success: false,
          error: 'Autentikasi diperlukan.',
        });
      }

      const dbClient = createSupabaseAdminClient() || createSupabaseUserClient(caller.token);
      if (!dbClient) {
        return res.status(503).json({
          success: false,
          error: 'Konfigurasi Supabase di server belum lengkap.',
        });
      }

      const timezone = sanitizeTimeZone(req.body?.timezone);
      const notificationPrefs = sanitizeNotificationPrefs(req.body?.notificationPrefs);

      const { error } = await dbClient
        .from('push_subscriptions')
        .update({
          timezone,
          notification_prefs: notificationPrefs,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', caller.userId)
        .eq('is_active', true);

      if (error && error.code !== '42703') {
        return res.status(500).json({ success: false, error: error.message });
      }

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Gagal memperbarui preferensi notifikasi.',
      });
    }
  });

  // Endpoint terjadwal manual/cron untuk memicu pemeriksaan & pengiriman seluruh pengingat otomatis
  app.post('/api/push/run-scheduled', async (req, res) => {
    try {
      const caller = await authenticatePushCaller(req);
      const isAuthorized =
        caller && (caller.kind === 'cron' || (caller.kind === 'user' && caller.isAdmin));
      if (!isAuthorized) {
        return res.status(403).json({
          success: false,
          error: 'Akses ditolak: hanya cron secret atau administrator yang dapat menjalankan scheduler push.',
        });
      }

      const result = await runScheduledPushNotifications();
      return res.json({
        success: true,
        ...result,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Gagal menjalankan penjadwal push notification.',
      });
    }
  });

  // Hapus langganan PushSubscription milik pengguna dari Supabase
  app.post('/api/push/unsubscribe', async (req, res) => {
    try {
      const caller = await authenticatePushCaller(req);
      if (!caller || caller.kind !== 'user') {
        return res.status(401).json({
          success: false,
          error: 'Autentikasi diperlukan.',
        });
      }

      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
      if (!isValidPushEndpoint(endpoint)) {
        return res.status(400).json({
          success: false,
          error: 'Endpoint subscription tidak valid.',
        });
      }

      const dbClient = createSupabaseAdminClient() || createSupabaseUserClient(caller.token);
      if (!dbClient) {
        return res.status(503).json({
          success: false,
          error: 'Konfigurasi Supabase di server belum lengkap.',
        });
      }

      const { error } = await dbClient
        .from('push_subscriptions')
        .delete()
        .eq('user_id', caller.userId)
        .eq('endpoint', endpoint);

      if (error) {
        return res.status(500).json({ success: false, error: error.message });
      }

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Gagal menghapus langganan push.',
      });
    }
  });

  // Kirim Push Notification via web-push & VAPID ke subscription di database Supabase
  app.post('/api/push/send', async (req, res) => {
    try {
      const vapidStatus = ensureVapidConfigured();
      if (vapidStatus.ok === false) {
        return res.status(503).json({
          success: false,
          error: vapidStatus.error,
        });
      }

      const caller = await authenticatePushCaller(req);
      if (!caller) {
        return res.status(401).json({
          success: false,
          error: 'Autentikasi diperlukan untuk mengirim push notification.',
        });
      }

      const bodyData = req.body || {};
      const title = String(bodyData.title || 'Ascend Journal').trim().slice(0, 160) || 'Ascend Journal';
      const body = String(bodyData.body || bodyData.message || 'Pengingat harian Ascend Journal.').trim().slice(0, 500);
      const url = sanitizeNotificationPath(bodyData.url);
      const tag = String(bodyData.tag || 'ascend-push-alert').trim().slice(0, 100);
      const broadcast = Boolean(bodyData.broadcast);
      const requestedTargetUserId =
        typeof bodyData.targetUserId === 'string' && bodyData.targetUserId.trim()
          ? bodyData.targetUserId.trim()
          : null;

      // Kontrol akses: hanya admin atau cron secret yang boleh broadcast atau mengirim ke user lain
      const isTargetingOthers =
        broadcast ||
        (requestedTargetUserId !== null &&
          (caller.kind !== 'user' || requestedTargetUserId !== caller.userId));

      if (isTargetingOthers) {
        const isAuthorizedBroadcaster =
          caller.kind === 'cron' || (caller.kind === 'user' && caller.isAdmin);
        if (!isAuthorizedBroadcaster) {
          return res.status(403).json({
            success: false,
            error: 'Akses ditolak: hanya administrator atau layanan terjadwal yang dapat menyiarkan push notification.',
          });
        }
      }

      const adminDb = createSupabaseAdminClient();
      const callerDb = caller.kind === 'user' ? createSupabaseUserClient(caller.token) : null;
      const dbClient = adminDb || callerDb;

      if (!dbClient) {
        return res.status(503).json({
          success: false,
          error:
            'Konfigurasi Supabase di server belum lengkap (tambahkan SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY atau VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY).',
        });
      }

      interface SubRow {
        id?: string;
        endpoint: string;
        p256dh?: string;
        auth?: string;
        subscription?: any;
      }

      let rows: SubRow[] = [];

      let query = dbClient
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth, subscription')
        .eq('is_active', true);

      if (!broadcast) {
        const targetUid = requestedTargetUserId || (caller.kind === 'user' ? caller.userId : null);
        if (!targetUid) {
          return res.status(400).json({
            success: false,
            error: 'targetUserId wajib disertakan jika tidak dalam mode broadcast.',
          });
        }
        query = query.eq('user_id', targetUid);
      }

      const { data: fetchedRows, error: fetchError } = await query;
      if (fetchError) {
        return res.status(500).json({
          success: false,
          error: `Gagal membaca data push_subscriptions dari Supabase: ${fetchError.message}`,
        });
      }

      rows = Array.isArray(fetchedRows) ? fetchedRows : [];

      // Jika pengguna mengirim test push untuk dirinya sendiri & subscription baru saja dibuat, fallback ke subscription tervalidasi
      if (rows.length === 0 && !broadcast && caller.kind === 'user' && bodyData.subscription) {
        const fallbackSub = validatePushSubscription(bodyData.subscription);
        if (fallbackSub) {
          rows = [
            {
              endpoint: fallbackSub.endpoint,
              p256dh: fallbackSub.keys.p256dh,
              auth: fallbackSub.keys.auth,
              subscription: fallbackSub,
            },
          ];
          const deterministicId = `push_${crypto
            .createHash('sha256')
            .update(`${caller.userId}:${fallbackSub.endpoint}`)
            .digest('hex')
            .slice(0, 32)}`;
          try {
            await dbClient
              .from('push_subscriptions')
              .upsert(
                {
                  id: deterministicId,
                  user_id: caller.userId,
                  endpoint: fallbackSub.endpoint,
                  p256dh: fallbackSub.keys.p256dh,
                  auth: fallbackSub.keys.auth,
                  subscription: fallbackSub,
                  is_active: true,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'endpoint' }
              );
          } catch {}
        }
      }

      if (rows.length === 0) {
        return res.json({
          success: true,
          sent: 0,
          failed: 0,
          removedExpired: 0,
          total: 0,
        });
      }

      const pushPayload = JSON.stringify({
        title,
        body,
        url,
        tag,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
      });

      const expiredEndpoints: string[] = [];
      let sent = 0;
      let failed = 0;

      const results = await Promise.allSettled(
        rows.map(async (row) => {
          const candidateSub = validatePushSubscription(
            row.subscription || {
              endpoint: row.endpoint,
              keys: { p256dh: row.p256dh, auth: row.auth },
            }
          );
          if (!candidateSub) {
            failed += 1;
            return;
          }

          try {
            await webpush.sendNotification(candidateSub, pushPayload, {
              TTL: 86400,
              urgency: 'normal',
            });
            sent += 1;
          } catch (pushErr: any) {
            failed += 1;
            const statusCode = Number(pushErr?.statusCode || 0);
            if (statusCode === 404 || statusCode === 410) {
              expiredEndpoints.push(candidateSub.endpoint);
            } else {
              console.warn('[push/send] web-push error:', pushErr?.message || pushErr);
            }
          }
        })
      );

      void results;

      // Bersihkan subscription yang sudah kedaluwarsa (404 / 410) dari Supabase
      if (expiredEndpoints.length > 0) {
        try {
          await dbClient
            .from('push_subscriptions')
            .delete()
            .in('endpoint', expiredEndpoints);
        } catch {}
      }

      return res.json({
        success: true,
        sent,
        failed,
        removedExpired: expiredEndpoints.length,
        total: rows.length,
      });
    } catch (err: any) {
      console.error('Error sending web push notification:', err);
      return res.status(500).json({
        success: false,
        error: err?.message || 'Terjadi kesalahan saat mengirim push notification.',
      });
    }
  });

  // Route: Plain text robots.txt untuk search engine & crawler
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain; charset=utf-8').send(`User-agent: *
Allow: /

# Proteksi endpoint internal API
Disallow: /api/
`);
  });

  // Route: Plain text llms.txt untuk AI agents & crawlers
  app.get('/llms.txt', (_req, res) => {
    res.type('text/plain; charset=utf-8').send(`# Ascend Journal

> Ascend Journal adalah aplikasi web produktivitas harian komprehensif, pelacak kebiasaan (habit tracker), manajemen jadwal & agenda, pencatatan keuangan & tabungan, serta refleksi pertumbuhan diri.

## Modul & Fitur Utama

- [Dasbor Produktivitas](/): Ringkasan metrik harian, agenda aktif, dan tingkat konsistensi.
- [Agenda Harian](/): Manajemen tugas, prioritas jadwal, dan integrasi kalender interaktif.
- [Pelacak Kebiasaan](/): Pencatatan konsistensi kebiasaan dan penghitungan streak harian.
- [Manajemen Keuangan & Kas](/): Pencatatan kas masuk, keluar, tabungan, dan pembuatan kwitansi PDF serta OCR struk otomatis.
- [Target & Gol Hidup](/): Pelacakan sasaran jangka pendek dan jangka panjang dengan milestone terukur.
- [Catatan & Memo Cepat](/): Pencatatan ide instan dengan format refleksi terstruktur.
- [Arsip & Laporan Bulanan](/): Rekapitulasi perkembangan dan pengunduhan arsip laporan dokumen PDF.

## Spesifikasi & Infrastruktur

- Antarmuka: React 19, TypeScript, Tailwind CSS, Lucide Icons
- Sinkronisasi Cloud: Supabase (PostgreSQL, Realtime Channel, Auth)
- AI Scanner: Gemini API untuk ekstraksi data struk belanja kasir otomatis
`);
  });

  // Pastikan endpoint /api/* yang tidak ditemukan selalu mengembalikan JSON 404, bukan HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, error: 'Endpoint API tidak ditemukan.' });
  });

  // Pastikan semua error middleware /api/* (seperti payload terlalu besar) selalu mengembalikan JSON, bukan HTML
  app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err?.status || err?.statusCode || 500;
    const message =
      status === 413
        ? 'Ukuran foto terlalu besar. Silakan kompres atau gunakan foto yang lebih ringan.'
        : err?.message || 'Terjadi kesalahan pada server API.';
    res.status(status).json({ success: false, error: message });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server aktif berjalan di http://0.0.0.0:${PORT}`);

    const vapidCheck = ensureVapidConfigured();
    const adminClient = createSupabaseAdminClient();
    if (!vapidCheck.ok) {
      console.info('[push/scheduler] Nonaktif: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY belum dikonfigurasi.');
    } else if (!adminClient) {
      console.info(
        '[push/scheduler] Menunggu SUPABASE_SERVICE_ROLE_KEY agar pengingat otomatis background berjalan saat aplikasi ditutup.'
      );
    } else {
      schedulerActive = true;
      console.info('[push/scheduler] Aktif: memeriksa pengingat Agenda, Kebiasaan, Target & Akhir Bulan setiap 60 detik.');
      setTimeout(() => {
        void runScheduledPushNotifications();
      }, 8000);
      setInterval(() => {
        void runScheduledPushNotifications();
      }, 60_000);
    }
  });
}

startServer();
