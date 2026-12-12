// Character voice lines (ElevenLabs) — voices/voices.json theke load hoy.
// Manifest load na holeo embedded fallback text/file diye kotha cholbe.
import { playVoiceAudio, preloadVoiceAudio } from './audio.js';

const FALLBACK_LINES = {
  hero: [
    { file: 'hero-1.mp3', text: 'আরে বাহ! এই টাউনটা তো দারুণ! চলো, আজকে পুরো শহরটা ঘুরে দেখি!' },
    { file: 'hero-2.mp3', text: 'ওই দেখো, সোনালি তারাটা ঝলমল করছে! ওটা আমারই হবে!' },
  ],
  dadi: [
    { file: 'dadi-1.mp3', text: 'ওরে আমার সোনা মানিক, এদিকে আয় তো! গরম গরম পিঠা বানিয়েছি, খেয়ে যা।' },
    { file: 'dadi-2.mp3', text: 'সাবধানে চলিস বাবা, রাত হলে টাউনে অন্ধকার হয়ে যায়।' },
  ],
  mayor: [
    { file: 'mayor-1.mp3', text: 'আসসালামু আলাইকুম! আমি এই টাউনের মেয়র। আমাদের শহরে তোমাকে স্বাগতম!' },
    { file: 'mayor-2.mp3', text: 'শহরের পাঁচটা সোনালি তারা খুঁজে পেলেই তুমি হবে আমাদের হিরো!' },
  ],
  baker: [
    { file: 'baker-1.mp3', text: 'এসো এসো! আজকের রুটিটা একদম তাজা, গরম গরম। একটা খেয়ে দেখো!' },
    { file: 'baker-2.mp3', text: 'কেক লাগবে? জন্মদিনের কেক বানাতে আমি সেরা!' },
  ],
  teacher: [
    { file: 'teacher-1.mp3', text: 'বাচ্চারা, মন দিয়ে পড়ো। জ্ঞানই হলো সবচেয়ে বড় সম্পদ।' },
    { file: 'teacher-2.mp3', text: 'তুমি খুব ভালো ছেলে। স্কুলের পাশের বাগানে একটা তারা লুকানো আছে, জানো?' },
  ],
  sumi: [
    { file: 'sumi-1.mp3', text: 'হাই! তুমি নতুন এসেছো বুঝি? আমি সুমি, চলো তোমাকে টাউনটা ঘুরিয়ে দেখাই!' },
    { file: 'sumi-2.mp3', text: 'ফোয়ারার পাশে মাছ ধরতে যাবে? আমি কিন্তু খুব ভালো মাছ ধরতে পারি!' },
  ],
};

let voiceLines = FALLBACK_LINES;
let manifestPromise = null;
const audioCache = new Map();

function normalizeManifest(rows) {
  const grouped = {};
  for (const row of rows || []) {
    const key = String(row.character || '').trim().toLowerCase();
    if (!key || !row.file || !row.text) continue;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push({ file: row.file, text: row.text });
  }
  for (const key of Object.keys(grouped)) {
    grouped[key].sort((a, b) => a.file.localeCompare(b.file));
  }
  return Object.keys(grouped).length ? grouped : FALLBACK_LINES;
}

export function loadVoiceManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch('voices/voices.json')
      .then((r) => {
        if (!r.ok) throw new Error('voices.json ' + r.status);
        return r.json();
      })
      .then((rows) => { voiceLines = normalizeManifest(rows); return voiceLines; })
      .catch(() => { voiceLines = FALLBACK_LINES; return voiceLines; });
  }
  return manifestPromise;
}

function cachedAudio(file) {
  const url = 'voices/' + file;
  if (!audioCache.has(url)) audioCache.set(url, preloadVoiceAudio(url));
  return audioCache.get(url);
}

// Game shuru howar pore background-e preload — start block kore na.
export function preloadVoices() {
  loadVoiceManifest().then(() => {
    const preload = () => {
      for (const lines of Object.values(voiceLines)) {
        for (const line of lines) cachedAudio(line.file);
      }
    };
    if ('requestIdleCallback' in window) requestIdleCallback(preload, { timeout: 2500 });
    else setTimeout(preload, 600);
  }).catch(() => { /* voice na thakleo text dialogue cholbe */ });
}

export function getVoiceLine(character, index = 0) {
  const lines = voiceLines[String(character || '').toLowerCase()];
  if (!lines || !lines.length) return null;
  const line = lines[Math.abs(index) % lines.length];
  return { character, file: line.file, text: line.text, url: 'voices/' + line.file };
}

export function playVoiceLine(character, index = 0) {
  const line = getVoiceLine(character, index);
  if (!line) return null;
  // Manifest ekhono load na hole pore text update hote pare, kintu fallback
  // text manifest-er shathe miliye rakha ache bole dialogue thik thakbe.
  loadVoiceManifest();
  let duration = null;
  try {
    const audio = cachedAudio(line.file);
    if (audio && isFinite(audio.duration) && audio.duration > 0) duration = audio.duration;
    playVoiceAudio(audio);
  } catch (e) {
    // Audio fail holeo dialogue text dekhabe — game thambe na.
  }
  return { ...line, duration };
}

// NPC-r porer line (1, 2, 1, 2... alternate) play kore text return kore.
export function playNextNpcVoice(npc) {
  if (!npc || !npc.voice) return null;
  const index = npc.voiceIdx || 0;
  npc.voiceIdx = index + 1;
  return playVoiceLine(npc.voice, index);
}
