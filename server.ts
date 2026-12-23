import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const VALID_SERVERS = new Set(['green-valley', 'sunny-farm', 'blue-lake', 'flower-town']);
const VALID_CHARACTERS = new Set(['gardener_green', 'botanist_amber', 'ranger_teal', 'scholar_berry']);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '16kb' }));

// Initialize Gemini client strictly on the server
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const PRIMARY_TEXT_MODEL = 'gemini-helium';
const FALLBACK_TEXT_MODEL = 'gemini-3.5-flash-lite';

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('rate limit');
}

async function createTextInteractionWithFallback(params: {
  system_instruction: string;
  input: string;
  thinkingLevel: 'minimal' | 'low';
  response_format: {
    type: 'text';
    mime_type: 'application/json';
    schema: Record<string, unknown>;
  };
}) {
  try {
    return await ai.interactions.create({
      model: PRIMARY_TEXT_MODEL,
      system_instruction: params.system_instruction,
      input: params.input,
      store: false,
      generation_config: {
        thinking_level: params.thinkingLevel,
      },
      response_format: params.response_format,
    });
  } catch (err) {
    if (!isRateLimitError(err)) throw err;
    console.warn(`[Gemini] ${PRIMARY_TEXT_MODEL} rate-limited (429); retrying with ${FALLBACK_TEXT_MODEL}`);
    return await ai.interactions.create({
      model: FALLBACK_TEXT_MODEL,
      system_instruction: params.system_instruction,
      input: params.input,
      store: false,
      generation_config: {
        thinking_level: 'minimal',
      },
      response_format: params.response_format,
    });
  }
}

// Simple sliding-window rate limiter per client key for /api/npc/chat
interface RateBucket {
  timestamps: number[];
}
const chatRateMap = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_MIN = 18;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = chatRateMap.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < RATE_WINDOW_MS);
  if (bucket.timestamps.length >= MAX_REQUESTS_PER_MIN) {
    chatRateMap.set(key, bucket);
    return false;
  }
  bucket.timestamps.push(now);
  chatRateMap.set(key, bucket);
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: Date.now() });
});

interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

app.post('/api/npc/chat', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  const clientKey = String(req.ip || 'anon');
  if (!checkRateLimit(clientKey)) {
    return res.status(429).json({
      error: 'You are chatting too quickly! Take a breath and try again in a few seconds.',
    });
  }

  const body = req.body ?? {};
  const npcName = typeof body.npcName === 'string' ? body.npcName.slice(0, 48).trim() : 'Gardener Rose';
  const npcRole = typeof body.npcRole === 'string' ? body.npcRole.slice(0, 80).trim() : 'Village Gardener';
  const topic = typeof body.topic === 'string' ? body.topic.slice(0, 60).trim() : 'Gardening & Daily English';
  const personality = typeof body.personality === 'string' ? body.personality.slice(0, 120).trim() : 'Warm, patient, encouraging';
  const playerLevelNum = Number(body.playerLevel);
  const playerLevel = Number.isFinite(playerLevelNum) ? Math.max(1, Math.min(100, Math.round(playerLevelNum))) : 1;
  const playerMessage = typeof body.playerMessage === 'string' ? body.playerMessage.slice(0, 320).trim() : '';
  const showVietnamese = Boolean(body.showVietnamese);
  const rawHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];

  if (!playerMessage) {
    return res.status(400).json({ error: 'Please enter a message to speak with the NPC.' });
  }

  const cefrBand =
    playerLevel <= 3
      ? 'Beginner (A1) - use very simple sentences, common words, and gentle encouragement'
      : playerLevel <= 7
        ? 'Elementary (A2) - use clear everyday sentences and basic gardening/topic vocabulary'
        : playerLevel <= 14
          ? 'Intermediate (B1) - use natural conversational English and richer phrasal verbs'
          : 'Upper-Intermediate/Advanced (B2+) - use expressive natural English and idioms';

  const historyLines: ChatHistoryTurn[] = rawHistory
    .filter((h: unknown): h is { role: string; text: string } => {
      return typeof h === 'object' && h !== null && 'role' in h && 'text' in h && typeof (h as { text: unknown }).text === 'string';
    })
    .map((h: { role: string; text: string }): ChatHistoryTurn => ({
      role: h.role === 'model' ? 'model' : 'user',
      text: h.text.slice(0, 240),
    }));

  const conversationTranscript = historyLines
    .map((h) => `${h.role === 'user' ? 'Player' : npcName}: ${h.text}`)
    .join('\n');

  const systemInstruction = `You are ${npcName}, the ${npcRole} in the 2D cozy game "English Garden – The World of Gardening".
Personality: ${personality}.
Focus Topic: ${topic}.
Player English Level: Level ${playerLevel} (${cefrBand}).
Vietnamese Support Enabled: ${showVietnamese ? 'Yes (include short helpful Vietnamese explanations when useful or requested)' : 'Only include Vietnamese if the player explicitly asks for a Vietnamese translation'}.

RULES:
1. Stay strictly in character inside English Garden and focused on "${topic}" and gardening life. Do not drift off-topic into unrelated internet topics.
2. Keep your main "reply" concise (1 to 3 short sentences, under 65 words).
3. If the player's English sentence has a grammar or phrasing mistake, gently provide a natural correction in "grammarCorrection" (example: "A more natural way to say that is: 'I am growing carrots.'"). Leave "grammarCorrection" empty string "" if the player's English is already natural or if they wrote in Vietnamese asking for help.
4. Always ask one short, engaging "followUpQuestion" related to ${topic} or their garden to keep them practicing English.
5. Optionally suggest 1 useful English vocabulary word in "bonusWord" (word, ipa, vietnamese, meaning).`;

  const promptInput = conversationTranscript
    ? `Recent conversation:\n${conversationTranscript}\n\nPlayer just said: "${playerMessage}"\nRespond as ${npcName}.`
    : `Player just said: "${playerMessage}"\nRespond as ${npcName}.`;

  try {
    const interaction = await createTextInteractionWithFallback({
      system_instruction: systemInstruction,
      input: promptInput,
      thinkingLevel: 'low',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string', description: 'Main conversational reply in English (1-3 concise sentences).' },
            grammarCorrection: { type: 'string', description: 'Gentle correction if player made a grammar error, else empty string.' },
            vietnameseHint: { type: 'string', description: 'Short Vietnamese explanation if helpful or requested, else empty string.' },
            followUpQuestion: { type: 'string', description: 'One short follow-up practice question for the player.' },
            bonusWord: {
              type: 'object',
              properties: {
                word: { type: 'string' },
                ipa: { type: 'string' },
                vietnamese: { type: 'string' },
              },
              required: ['word', 'ipa', 'vietnamese'],
            },
          },
          required: ['reply', 'grammarCorrection', 'vietnameseHint', 'followUpQuestion', 'bonusWord'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'The NPC had trouble thinking of a reply. Please try again.' });
    }

    const parsed = JSON.parse(rawText);
    return res.json({
      reply: String(parsed.reply || '').slice(0, 420),
      grammarCorrection: String(parsed.grammarCorrection || '').slice(0, 260),
      vietnameseHint: String(parsed.vietnameseHint || '').slice(0, 260),
      followUpQuestion: String(parsed.followUpQuestion || '').slice(0, 200),
      bonusWord: parsed.bonusWord && typeof parsed.bonusWord.word === 'string' ? parsed.bonusWord : null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
    console.error('[NPC Chat Error]', message);
    if (isRateLimitError(err)) {
      return res.status(429).json({
        error: 'AI tutor quota reached temporarily. Please wait a bit or switch to a billing-enabled API key in Settings > Secrets.',
      });
    }
    if (message.includes('403') || message.includes('API_KEY_INVALID') || message.includes('400')) {
      return res.status(502).json({ error: 'Please verify GEMINI_API_KEY in Settings > Secrets.' });
    }
    return res.status(500).json({ error: 'Could not reach the NPC tutor right now. Please try again.' });
  }
});

// Rate limit for Duel API (per IP)
const duelRateMap = new Map<string, RateBucket>();
const MAX_DUEL_REQUESTS_PER_MIN = 35;

function checkDuelRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = duelRateMap.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < RATE_WINDOW_MS);
  if (bucket.timestamps.length >= MAX_DUEL_REQUESTS_PER_MIN) {
    duelRateMap.set(key, bucket);
    return false;
  }
  bucket.timestamps.push(now);
  duelRateMap.set(key, bucket);
  return true;
}

app.post('/api/duel/generate', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  const clientKey = String(req.ip || 'anon');
  if (!checkDuelRateLimit(clientKey)) {
    return res.status(429).json({
      error: 'Too many duel requests! Please wait a few seconds before starting another round.',
    });
  }

  const body = req.body ?? {};
  const playerLevelNum = Number(body.playerLevel);
  const playerLevel = Number.isFinite(playerLevelNum) ? Math.max(1, Math.min(100, Math.round(playerLevelNum))) : 1;
  const direction =
    body.direction === 'en_to_vi' || body.direction === 'vi_to_en' ? body.direction : 'mixed';
  const topic =
    typeof body.topic === 'string' && body.topic.trim()
      ? body.topic.trim().slice(0, 60)
      : 'Gardening, Nature & Daily Life';

  const difficultyDesc =
    playerLevel <= 3
      ? 'Beginner (A1): simple everyday words and short 3-5 word phrases'
      : playerLevel <= 7
        ? 'Elementary (A2): practical gardening/village vocabulary and short sentences'
        : playerLevel <= 14
          ? 'Intermediate (B1): natural conversational sentences and useful expressions'
          : 'Upper-Intermediate (B2): richer idioms, nature descriptions, and nuanced phrasing';

  const directionDesc =
    direction === 'en_to_vi'
      ? 'All 5 questions MUST have direction "en_to_vi" (English prompt -> natural Vietnamese idealAnswer).'
      : direction === 'vi_to_en'
        ? 'All 5 questions MUST have direction "vi_to_en" (Vietnamese prompt -> natural English idealAnswer).'
        : 'Mix directions: include both "en_to_vi" and "vi_to_en" across the 5 questions.';

  const systemInstruction = `You generate translation competition challenges for the educational game "English Garden – The World of Gardening".
Difficulty: ${difficultyDesc}.
Topic focus: ${topic}.
Direction rule: ${directionDesc}
Requirements:
- Return exactly 5 distinct, fun, unambiguous translation prompts (mix of single words, collocations, and short natural sentences).
- For "en_to_vi", "prompt" is English, "ipa" is IPA pronunciation of the English prompt (e.g. "/ˈɡɑːr.dən/"), and "idealAnswer" is clear Vietnamese.
- For "vi_to_en", "prompt" is natural Vietnamese, "ipa" is "" (empty string), and "idealAnswer" is clear English.
- "hint" should be a short 2-5 word clue (e.g. part of speech or context, never revealing the full answer).`;

  try {
    const interaction = await createTextInteractionWithFallback({
      system_instruction: systemInstruction,
      input: `Generate 5 fresh translation competition questions on "${topic}" for Level ${playerLevel}. Seed nonce: ${Date.now()}.`,
      thinkingLevel: 'low',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  direction: { type: 'string' },
                  prompt: { type: 'string' },
                  ipa: { type: 'string' },
                  hint: { type: 'string' },
                  idealAnswer: { type: 'string' },
                  topic: { type: 'string' },
                },
                required: ['id', 'direction', 'prompt', 'ipa', 'hint', 'idealAnswer', 'topic'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'Gemini returned an empty challenge set. Please try again.' });
    }

    const parsed = JSON.parse(rawText);
    const rawList = Array.isArray(parsed?.questions) ? parsed.questions.slice(0, 5) : [];
    if (rawList.length === 0) {
      return res.status(502).json({ error: 'Could not generate translation questions. Please try again.' });
    }

    const questions = rawList.map((q: Record<string, unknown>, idx: number) => ({
      id: typeof q.id === 'string' && q.id.trim() ? q.id.slice(0, 40) : `q_${Date.now()}_${idx}`,
      direction:
        direction !== 'mixed'
          ? direction
          : q.direction === 'vi_to_en'
            ? 'vi_to_en'
            : 'en_to_vi',
      prompt: String(q.prompt || '').slice(0, 180).trim(),
      ipa: String(q.ipa || '').slice(0, 100).trim(),
      hint: String(q.hint || '').slice(0, 100).trim(),
      idealAnswer: String(q.idealAnswer || '').slice(0, 180).trim(),
      topic: String(q.topic || topic).slice(0, 50).trim(),
    }));

    return res.json({ questions });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
    console.error('[Duel Generate Error]', message);
    if (isRateLimitError(err)) {
      return res.status(429).json({
        error: 'Gemini quota limit reached temporarily. Please wait a bit or switch to a billing-enabled API key in Settings > Secrets.',
      });
    }
    if (message.includes('403') || message.includes('API_KEY_INVALID') || message.includes('400')) {
      return res.status(502).json({ error: 'Invalid or restricted GEMINI_API_KEY. Please check Settings > Secrets.' });
    }
    return res.status(500).json({ error: 'Failed to generate translation duel questions.' });
  }
});

app.post('/api/duel/judge', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  const clientKey = String(req.ip || 'anon');
  if (!checkDuelRateLimit(clientKey)) {
    return res.status(429).json({
      error: 'Grading requests are arriving too fast! Please wait a moment.',
    });
  }

  const body = req.body ?? {};
  const prompt = typeof body.prompt === 'string' ? body.prompt.slice(0, 220).trim() : '';
  const direction = body.direction === 'vi_to_en' ? 'vi_to_en' : 'en_to_vi';
  const userAnswer = typeof body.userAnswer === 'string' ? body.userAnswer.slice(0, 240).trim() : '';
  const idealAnswer = typeof body.idealAnswer === 'string' ? body.idealAnswer.slice(0, 220).trim() : '';

  if (!prompt || !userAnswer) {
    return res.status(400).json({ error: 'Please type your translation before submitting.' });
  }

  const systemInstruction = `You are a fair, encouraging bilingual English-Vietnamese judge for a fast-paced translation competition.
Evaluate the player's translation accurately:
- Accept valid synonyms, natural equivalents, minor punctuation differences, or omitted Vietnamese diacritics if meaning is unambiguous (score 75-95 for minor diacritic/article slips, 95-100 for accurate natural translation).
- Score 40-70 for partially correct translations that capture the core idea with grammar/word errors.
- Score 0-35 for wrong meaning, unrelated guesses, or untranslated copies.
- Mark "isCorrect": true whenever score >= 65.
- Give concise, helpful bilingual "feedback" (1 short sentence, under 28 words).
- Provide clean "idealTranslation".`;

  const inputPrompt = `Direction: ${direction === 'en_to_vi' ? 'English -> Vietnamese' : 'Vietnamese -> English'}
Source prompt: "${prompt}"
Reference translation: "${idealAnswer}"
Player's translation: "${userAnswer}"`;

  try {
    const interaction = await createTextInteractionWithFallback({
      system_instruction: systemInstruction,
      input: inputPrompt,
      thinkingLevel: 'minimal',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isCorrect: { type: 'boolean' },
            score: { type: 'number' },
            feedback: { type: 'string' },
            idealTranslation: { type: 'string' },
          },
          required: ['isCorrect', 'score', 'feedback', 'idealTranslation'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'Gemini judge failed to respond. Please try again.' });
    }

    const parsed = JSON.parse(rawText);
    const rawScore = Number(parsed?.score);
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 0;

    return res.json({
      isCorrect: Boolean(parsed?.isCorrect ?? score >= 65),
      score,
      feedback: String(parsed?.feedback || '').slice(0, 220),
      idealTranslation: String(parsed?.idealTranslation || idealAnswer).slice(0, 200),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
    console.error('[Duel Judge Error]', message);
    if (isRateLimitError(err)) {
      return res.status(429).json({
        error: 'Gemini quota limit reached temporarily. Please wait a bit or switch to a billing-enabled API key in Settings > Secrets.',
      });
    }
    if (message.includes('403') || message.includes('API_KEY_INVALID') || message.includes('400')) {
      return res.status(502).json({ error: 'Please verify GEMINI_API_KEY in Settings > Secrets.' });
    }
    return res.status(500).json({ error: 'Failed to grade translation.' });
  }
});

// Create HTTP server for Express + WebSocket multiplayer presence
const server = http.createServer(app);

interface OnlinePlayer {
  connId: string;
  uid: string;
  displayName: string;
  characterId: string;
  level: number;
  serverId: string;
  x: number;
  y: number;
  dir: 'up' | 'down' | 'left' | 'right';
  anim: string;
  inPrivateGarden: boolean;
  lastSeen: number;
  ws: WebSocket;
}

const onlinePlayers = new Map<string, OnlinePlayer>();

interface DuelQueueEntry {
  connId: string;
  uid: string;
  displayName: string;
  characterId: string;
  level: number;
  serverId: string;
  direction: string;
}

interface DuelRoom {
  roomId: string;
  serverId: string;
  playerConnIds: [string, string];
  scores: Record<string, { score: number; round: number; finished: boolean }>;
  questions?: unknown[];
}

const duelQueueByServer = new Map<string, DuelQueueEntry>();
const duelRooms = new Map<string, DuelRoom>();

function cleanupPlayerDuel(connId: string) {
  for (const [srvId, entry] of duelQueueByServer.entries()) {
    if (entry.connId === connId) {
      duelQueueByServer.delete(srvId);
    }
  }
  for (const [roomId, room] of duelRooms.entries()) {
    if (room.playerConnIds.includes(connId)) {
      const otherConnId = room.playerConnIds.find((id) => id !== connId);
      if (otherConnId) {
        const otherPlayer = onlinePlayers.get(otherConnId);
        if (otherPlayer && otherPlayer.ws.readyState === WebSocket.OPEN) {
          otherPlayer.ws.send(JSON.stringify({ type: 'duel:opponent_left', roomId }));
        }
      }
      duelRooms.delete(roomId);
    }
  }
}

function isInPrivateGardenBounds(x: number, y: number): boolean {
  return x >= 560 && x <= 1680 && y >= 1380 && y <= 2380;
}

function broadcastToServer(serverId: string, payload: unknown, excludeConnId?: string) {
  const msg = JSON.stringify(payload);
  for (const player of onlinePlayers.values()) {
    if (player.serverId === serverId && player.connId !== excludeConnId && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(msg);
    }
  }
}

function hasOtherConnection(uid: string, serverId: string, excludeConnId: string): boolean {
  for (const player of onlinePlayers.values()) {
    if (player.uid === uid && player.serverId === serverId && player.connId !== excludeConnId) {
      return true;
    }
  }
  return false;
}

function serializePublicPlayer(p: OnlinePlayer) {
  return {
    uid: p.uid,
    displayName: p.displayName,
    characterId: p.characterId,
    level: p.level,
    serverId: p.serverId,
    x: p.x,
    y: p.y,
    dir: p.dir,
    anim: p.anim,
    inPrivateGarden: p.inPrivateGarden,
  };
}

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const connId = crypto.randomUUID();

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'join') {
        const uid = typeof msg.uid === 'string' && /^[a-zA-Z0-9_\-]{1,128}$/.test(msg.uid) ? msg.uid : '';
        const serverId = typeof msg.serverId === 'string' && VALID_SERVERS.has(msg.serverId) ? msg.serverId : 'green-valley';
        const displayName = typeof msg.displayName === 'string' ? msg.displayName.slice(0, 28).trim() || 'Gardener' : 'Gardener';
        const characterId = typeof msg.characterId === 'string' && VALID_CHARACTERS.has(msg.characterId) ? msg.characterId : 'gardener_green';
        const level = Math.max(1, Math.min(200, Number(msg.level) || 1));
        const x = Math.max(0, Math.min(5200, Number(msg.x) || 880));
        const y = Math.max(0, Math.min(4000, Number(msg.y) || 1680));

        if (!uid) return;

        const playerObj: OnlinePlayer = {
          connId,
          uid,
          displayName,
          characterId,
          level,
          serverId,
          x,
          y,
          dir: 'down',
          anim: 'idle',
          inPrivateGarden: isInPrivateGardenBounds(x, y),
          lastSeen: Date.now(),
          ws,
        };
        onlinePlayers.set(connId, playerObj);

        const peers = Array.from(onlinePlayers.values())
          .filter((p) => p.serverId === serverId && p.connId !== connId && p.uid !== uid)
          .map(serializePublicPlayer);

        ws.send(JSON.stringify({ type: 'players:sync', players: peers }));
        broadcastToServer(serverId, { type: 'player:joined', player: serializePublicPlayer(playerObj) }, connId);
      } else if (msg.type === 'move') {
        const p = onlinePlayers.get(connId);
        if (!p) return;
        const x = Math.max(0, Math.min(5200, Number(msg.x) || p.x));
        const y = Math.max(0, Math.min(4000, Number(msg.y) || p.y));
        const dir = ['up', 'down', 'left', 'right'].includes(msg.dir) ? msg.dir : p.dir;
        const anim = typeof msg.anim === 'string' ? msg.anim.slice(0, 20) : 'idle';
        const level = Math.max(1, Math.min(200, Number(msg.level) || p.level));

        p.x = x;
        p.y = y;
        p.dir = dir;
        p.anim = anim;
        p.level = level;
        p.inPrivateGarden = isInPrivateGardenBounds(x, y);
        p.lastSeen = Date.now();

        broadcastToServer(p.serverId, { type: 'player:moved', player: serializePublicPlayer(p) }, connId);
      } else if (msg.type === 'chat') {
        const p = onlinePlayers.get(connId);
        if (!p) return;
        const text = typeof msg.text === 'string' ? msg.text.slice(0, 140).trim() : '';
        if (!text) return;
        broadcastToServer(p.serverId, {
          type: 'chat:public',
          uid: p.uid,
          displayName: p.displayName,
          text,
          timestamp: Date.now(),
        });
      } else if (msg.type === 'duel:queue') {
        const p = onlinePlayers.get(connId);
        if (!p) return;
        cleanupPlayerDuel(connId);
        const direction =
          msg.direction === 'en_to_vi' || msg.direction === 'vi_to_en' ? msg.direction : 'mixed';
        const waiting = duelQueueByServer.get(p.serverId);

        if (waiting && waiting.connId !== connId && waiting.uid !== p.uid) {
          const waitingPlayer = onlinePlayers.get(waiting.connId);
          if (waitingPlayer && waitingPlayer.ws.readyState === WebSocket.OPEN) {
            duelQueueByServer.delete(p.serverId);
            const roomId = `duel_${crypto.randomUUID().slice(0, 8)}`;
            const room: DuelRoom = {
              roomId,
              serverId: p.serverId,
              playerConnIds: [waiting.connId, connId],
              scores: {
                [waiting.connId]: { score: 0, round: 0, finished: false },
                [connId]: { score: 0, round: 0, finished: false },
              },
            };
            duelRooms.set(roomId, room);

            waitingPlayer.ws.send(
              JSON.stringify({
                type: 'duel:matched',
                roomId,
                isHost: true,
                direction: waiting.direction,
                opponent: {
                  uid: p.uid,
                  displayName: p.displayName,
                  characterId: p.characterId,
                  level: p.level,
                  score: 0,
                  round: 0,
                  finished: false,
                },
              })
            );

            ws.send(
              JSON.stringify({
                type: 'duel:matched',
                roomId,
                isHost: false,
                direction: waiting.direction,
                opponent: {
                  uid: waiting.uid,
                  displayName: waiting.displayName,
                  characterId: waiting.characterId,
                  level: waiting.level,
                  score: 0,
                  round: 0,
                  finished: false,
                },
              })
            );
            return;
          }
        }

        duelQueueByServer.set(p.serverId, {
          connId,
          uid: p.uid,
          displayName: p.displayName,
          characterId: p.characterId,
          level: p.level,
          serverId: p.serverId,
          direction,
        });
        ws.send(JSON.stringify({ type: 'duel:queued', serverId: p.serverId }));
      } else if (msg.type === 'duel:cancel') {
        cleanupPlayerDuel(connId);
      } else if (msg.type === 'duel:questions') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        const room = duelRooms.get(roomId);
        if (!room || !room.playerConnIds.includes(connId) || !Array.isArray(msg.questions)) return;
        room.questions = msg.questions.slice(0, 5);
        for (const targetConnId of room.playerConnIds) {
          const target = onlinePlayers.get(targetConnId);
          if (target && target.ws.readyState === WebSocket.OPEN) {
            target.ws.send(JSON.stringify({ type: 'duel:questions', roomId, questions: room.questions }));
          }
        }
      } else if (msg.type === 'duel:progress') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        const room = duelRooms.get(roomId);
        const p = onlinePlayers.get(connId);
        if (!room || !p || !room.playerConnIds.includes(connId)) return;
        const score = Math.max(0, Math.min(10000, Math.round(Number(msg.score) || 0)));
        const round = Math.max(0, Math.min(10, Math.round(Number(msg.round) || 0)));
        const finished = Boolean(msg.finished);
        room.scores[connId] = { score, round, finished };

        const otherConnId = room.playerConnIds.find((id) => id !== connId);
        if (otherConnId) {
          const other = onlinePlayers.get(otherConnId);
          if (other && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(
              JSON.stringify({
                type: 'duel:opponent_progress',
                roomId,
                uid: p.uid,
                score,
                round,
                finished,
              })
            );
          }
        }
      } else if (msg.type === 'duel:leave') {
        cleanupPlayerDuel(connId);
      }
    } catch {
      // Ignore malformed socket payloads
    }
  });

  ws.on('close', () => {
    cleanupPlayerDuel(connId);
    const p = onlinePlayers.get(connId);
    if (p) {
      onlinePlayers.delete(connId);
      if (!hasOtherConnection(p.uid, p.serverId, connId)) {
        broadcastToServer(p.serverId, { type: 'player:left', uid: p.uid }, connId);
      }
    }
  });
});

// Cleanup idle sockets every 30s
setInterval(() => {
  const cutoff = Date.now() - 120_000;
  for (const [id, p] of onlinePlayers.entries()) {
    if (p.lastSeen < cutoff || p.ws.readyState !== WebSocket.OPEN) {
      cleanupPlayerDuel(id);
      onlinePlayers.delete(id);
      if (!hasOtherConnection(p.uid, p.serverId, id)) {
        broadcastToServer(p.serverId, { type: 'player:left', uid: p.uid }, id);
      }
    }
  }
}, 30_000);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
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
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`English Garden server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
