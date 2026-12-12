# 🌈 Super Duper Open World

Shesh nai emon boro 3D duniya — browser-e chole, install lage na! Ghor-bari, dokan,
school, bakery, bondhu, kukur Boltu, cycle, gari, balloon — shob ache.

## ▶️ Kivabe chalaba

Folder-ta ekta local server diye kholo (file double-click korle module load hobe na):

```bash
cd super-open-world
python3 -m http.server 8000
# browser-e kholo: http://localhost:8000
```

Internet lagbe (Three.js CDN theke ashe). `assets/*.glb` na thakleo game cholbe —
tokhon code nijei sundor 3D model baniye nibe (fallback).

## 🎮 Controls

| Key | Kaj |
|---|---|
| W A S D / Arrow | Hata (gari chalano-o) |
| Mouse | Screen-e click kore camera ghurao (drag-o chole, wheel = zoom) |
| Space | Laf |
| Shift | Jore dour |
| E | Kotha bola / ghore dhoka / mach dhora / chash / dokan |
| F | Cycle, gari, balloon-e otho-namo |
| G | Kukur Boltu: bosho → ball ano (fetch) → pichone asho |
| 1 2 3 4 | Emote: nach, haat nara, hashi, bosha |
| B | Block building mode (E/click = block, Q = bhango, C = rong) |
| T | Shirt-er rong bodlao |
| X | Fireworks (shudhu raate) |
| M / I / P | Map (teleport) / Bag / Photo (PNG save) |
| Mobile | Joystick + LAF/E/F button, screen drag = camera |

## ✨ Feature

- **Endless duniya** — joto dur jaba toto notun gram, rasta, ghor, gach, pukur (chunk system, seeded)
- **Town center** — fountain plaza, dokan, school, bakery, bench, lamp, 8 jon bondhu (Bangla naam + kotha)
- **Ghore dhoka jay** — dorjay E chaple bhitore jaba; dokan-e counter theke topi/balloon/snacks/shirt rongo kena jay, bag (I) theke pora/khawa jay
- **Quest** — packet delivery, lukochuri (3 bondhu khujo), tara ⭐ + coin 🪙 collect, achievement badge
- **Pet dog Boltu** — pichone ghore, lej nare, G chaple boshe/ball ane
- **Cycle + gari** — chalano jay, chaka ghore, cycle hele, raate garir headlight jole
- **Din-raat** — 4 minute-e ek din, surjo-chand, raate lamp/janala jole, akashe tara
- **Weather** — rod / brishti / borof / kuasha (uporer button)
- **Mach dhora** — pukure/fountain-e timing mini-game, mach = coin
- **Chash** — bij lagao → pani dao → foshul tolo → coin
- **Hot air balloon** — chore akash theke gram dekho
- **Block building** — rongin block diye ja iccha banao (save thake)
- **Map + minimap** — landmark-e click kore teleport
- **Character voice** — Hero, Dadi, Mayor, Baker Bhai, Teacher Apu ar Sumi sotti sotti Bangla kotha bole (ElevenLabs voice, protteker 2ta dialogue, NPC-r kache gelei auto baje (E na chapleo hobe, E chapleo aro kotha bola jay), alternate kore baje; dialogue box-e eki lekha dekha jay). Hero game shurute ar prothom tara pele kotha bole. Voice cholar somoy music halka kome jay, mute button-e voice-o bondho hoy
- **Music + sound** — WebAudio diye banano, mute button ache
- **Speed / Quality mode** — mobile-e Speed default (fast), Quality-te sundor shadow
- **Save** — coin, tara, bag, achievement, block, position — browser-e save thake

## 📁 File

- `index.html` — UI, CSS, importmap (Three.js 0.160, jsDelivr CDN)
- `js/main.js` — game logic (world, hero, NPC, quest, vehicle…)
- `js/assets.js` — GLB loader + procedural fallback model
- `js/audio.js` — music + sound effect (WebAudio) + voice channel (ducking/mute)
- `js/voices.js` — character voice manifest load, lazy preload, line select
- `voices/*.mp3` + `voices/voices.json` — 6 character-er 12ta Bangla dialogue (Hero/Binod, Dadi/Jahanara, Mayor/Hamim, Baker/Muzahidul Islam, Teacher/Mahika M, Sumi/Parnita)
- `js/utils.js` — seeded RNG, helper
- `assets/*.glb` — 3D model (na thakle fallback cholbe)

Moja kore khelo! 🎉
