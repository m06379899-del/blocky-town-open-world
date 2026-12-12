// NPC proximity voice trigger — pure logic (unit-testable, no DOM/THREE).
// NPC-r kache gelei (E na chapleo) voice dialogue auto bajbe.
export const PROX_TRIGGER_RADIUS = 3.5; // meter — er bhetore ele trigger
export const PROX_RESET_RADIUS = 6;     // meter — er baire gele re-arm hote pare
export const PROX_COOLDOWN_MS = 15000;  // ekbar bolar pore ontoto 15s gap

export function createAutoVoiceState() {
  return { armed: true, lastTriggerAt: -Infinity };
}

// Manual E-talk ba auto-trigger — dutotei cooldown reset hoy.
export function markNpcTalked(npc, now) {
  if (!npc) return;
  if (!npc.autoVoice) npc.autoVoice = createAutoVoiceState();
  npc.autoVoice.armed = false;
  npc.autoVoice.lastTriggerAt = now;
}

// candidates: [{ npc, dist }] — voiced NPC-gula hero theke kotodure.
// Voice bajte thakle trigger hobe na (queue: porer frame-e abar check hobe,
// totokkhoneo kache thakle nearest NPC-i age bolbe).
// Return: trigger korar NPC ba null. Trigger hole state consume kore.
export function evaluateProximity(candidates, now, voicePlaying) {
  let best = null;
  let bestDist = Infinity;
  for (const { npc, dist } of candidates || []) {
    if (!npc || !npc.voice) continue;
    if (!npc.autoVoice) npc.autoVoice = createAutoVoiceState();
    const st = npc.autoVoice;
    // Re-arm: dure geche + cooldown shesh — tobei abar auto bolbe.
    if (!st.armed && dist > PROX_RESET_RADIUS && now - st.lastTriggerAt >= PROX_COOLDOWN_MS) {
      st.armed = true;
    }
    if (st.armed && dist <= PROX_TRIGGER_RADIUS && dist < bestDist) {
      best = npc;
      bestDist = dist;
    }
  }
  if (!best || voicePlaying) return null;
  markNpcTalked(best, now);
  return best;
}
