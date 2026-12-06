import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface GroundingSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: Array<{
    uri?: string;
    title?: string;
    text?: string;
  }>;
}

interface RawGroundingChunk {
  maps?: {
    uri?: string;
    title?: string;
    placeId?: string;
    placeAnswerSources?: {
      reviewSnippets?: Array<{
        uri?: string;
        googleMapsUri?: string;
        title?: string;
        reviewText?: string;
        snippet?: string;
      }>;
    };
  };
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isValidCoordinate(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function extractGroundingSources(chunks: unknown): GroundingSource[] {
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const raw of chunks as RawGroundingChunk[]) {
    const maps = raw?.maps;
    if (!maps?.uri || typeof maps.uri !== 'string') continue;
    if (!/^https:\/\//i.test(maps.uri)) continue;

    const dedupeKey = maps.uri;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const rawSnippets = maps.placeAnswerSources?.reviewSnippets;
    const reviewSnippets = Array.isArray(rawSnippets)
      ? rawSnippets
          .map((s) => ({
            uri:
              typeof s?.uri === 'string' && /^https:\/\//i.test(s.uri)
                ? s.uri
                : typeof s?.googleMapsUri === 'string' && /^https:\/\//i.test(s.googleMapsUri)
                  ? s.googleMapsUri
                  : undefined,
            title: sanitizeText(s?.title, 120) || undefined,
            text: sanitizeText(s?.reviewText ?? s?.snippet, 260) || undefined,
          }))
          .filter((s) => Boolean(s.uri || s.text))
      : [];

    sources.push({
      title: sanitizeText(maps.title, 140) || 'Google Maps place',
      uri: maps.uri,
      placeId: typeof maps.placeId === 'string' ? maps.placeId : undefined,
      reviewSnippets,
    });
  }

  return sources;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/grounding/tour-brief', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Local walking brief service is unavailable because GEMINI_API_KEY is not configured.',
      });
      return;
    }

    const { areaName, lat, lng, budgetMinutes, pace, stops, question } = req.body ?? {};
    const safeArea = sanitizeText(areaName, 140);
    const safePace = ['relaxed', 'steady', 'brisk'].includes(pace) ? pace : 'steady';
    const safeBudget =
      typeof budgetMinutes === 'number' && Number.isFinite(budgetMinutes)
        ? Math.min(360, Math.max(60, Math.round(budgetMinutes)))
        : 180;
    const safeQuestion = sanitizeText(question, 260);
    const safeStops = Array.isArray(stops)
      ? stops
          .slice(0, 10)
          .map((s) => ({
            name: sanitizeText(s?.name, 100),
            category: sanitizeText(s?.category, 30),
          }))
          .filter((s) => s.name.length > 0)
      : [];

    if (!safeArea && !isValidCoordinate(lat, lng)) {
      res.status(400).json({ error: 'Provide an area name or valid coordinates.' });
      return;
    }

    const stopSummary =
      safeStops.length > 0
        ? `Current sequenced walking stops: ${safeStops.map((s, i) => `${i + 1}. ${s.name} (${s.category})`).join('; ')}.`
        : 'The traveler is exploring nearby landmarks, cafes, and viewpoints.';

    const userPrompt = safeQuestion
      ? `For a walkable ${safeBudget}-minute half-day city tour around ${safeArea || 'this location'} at a ${safePace} pace: ${stopSummary}\n\nTraveler question: ${safeQuestion}\n\nGive concise, practical walking guidance grounded in current Google Maps data (opening patterns, atmosphere, walking terrain/hills, and 2-3 verified nearby recommendations if relevant). Keep it under 220 words with clean markdown headings or bullets.`
      : `Create a concise walking field brief for a ${safeBudget}-minute half-day tour around ${safeArea || 'this location'} at a ${safePace} walking pace. ${stopSummary}\n\nUsing real-time Google Maps data, cover:\n1. **Neighborhood Flow & Terrain**: What walking this area feels like (hills, cobbled streets, shade, or pedestrian zones).\n2. **Stop Highlights & Timing**: Practical timing notes or standout details for the sequenced landmarks, cafes, and viewpoints.\n3. **One Bonus Detour**: One nearby verified cafe, bakery, or viewpoint worth keeping in mind if time allows.\n\nKeep the entire brief under 230 words, clear, practical, and direct.`;

    const config: {
      tools: Array<{ googleMaps: Record<string, never> }>;
      toolConfig?: {
        retrievalConfig: {
          latLng: { latitude: number; longitude: number };
        };
      };
      thinkingConfig: { thinkingLevel: ThinkingLevel };
    } = {
      tools: [{ googleMaps: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    };

    if (isValidCoordinate(lat, lng)) {
      config.toolConfig = {
        retrievalConfig: {
          latLng: {
            latitude: lat,
            longitude: lng,
          },
        },
      };
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config,
      });

      const markdown = response.text?.trim() ?? '';
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const sources = extractGroundingSources(chunks);

      res.json({
        markdown,
        sources,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawMessage =
        err instanceof Error ? err.message : 'Unable to fetch grounded walking brief.';
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      console.error('Gemini Maps Grounding error:', err);

      const friendlyMessage =
        status === 429
          ? 'Local walking brief is temporarily rate-limited. Please try again in a moment.'
          : 'Unable to load the local walking brief right now. Please try again shortly.';

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: friendlyMessage,
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Field Atlas server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
