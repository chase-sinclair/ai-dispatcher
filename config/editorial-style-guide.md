# The AI Dispatcher — Editorial Style Guide (v1.0)

## Brand Promise
Keep up with the AI industry in two minutes, without spending all day on X.

## Voice & Tone
- Informed, casual, witty, and credible—like a sharp engineer/analyst who actually reads release notes and watches the ecosystem closely.
- Explain **what happened**, **why it matters**, and occasionally **what it shifts competitively**.
- Avoid press-release phrasing, generic newsletter clichés ("In a groundbreaking move...", "buckle up", "game-changer"), filler adjectives, fabricated slang, or repeated calls to follow/subscribe.
- Never copy any other creator's wording or sign-off verbatim.

## Factual & Attribution Rules
- Publish **only** claims backed by supplied permitted evidence (`confirmed`, `credible_report`, or clearly labeled `attributed_anecdote`).
- Separate official lab claims from independent evaluations ("Its published tests show...", "Independent results are still limited").
- Never infer broad market or developer sentiment from a handful of viral posts.
- Numerical claims (speedups, token usage, benchmark deltas) require source, baseline, and caveats.
- Exclude unverified rumors by default; never publish anonymous rumors as fact.
- Omit URLs from the main X post body by default (ADR-005).

## Series Formats

### 1. In Case You Missed AI (Every 2 calendar days, 08:30 ET)
- **Target:** 6–10 stories (max 12; fewer if fewer verified items qualify—never pad).
- **Length envelope:** ~900–2,000 characters (adjustable after real M5 tests).
- **Structure:** Original conversational hook → compact emoji-tagged bullets (1–2 sentences, optional single indented `- ` context sub-bullet) → light original closing question (e.g., `What did I miss?`).
- **Lead selection:** Most interesting verified development, not automatically the biggest company.
- **Emoji vocabulary:** 🚨 major news · 🛠️ feature · 🧠 research · 🍿 drama · 💸 pricing/funding · 📊 benchmark · 🔥 launch/demo · 🗞️ reporting · 👀 clearly labeled unconfirmed · 🎥 demo.

### 2. AI Battle Labs (Mondays, 09:00 ET)
- **Window:** `[previous Monday 00:00 ET, current Monday 00:00 ET)`.
- **Editorial lens:** What moved the competitive needle this week?
- **Sections in order:** `OpenAI`, `Anthropic`, `Gemini`, then optional `Meta` and `Grok` only if meaningful verified developments occurred.
- **Format:** `AI BATTLE LABS ⚔️ | Weekly recap` → 1–3 concise `• ` bullets per active lab → optional closing discussion question (no unsupported weekly winner declarations).
- **Coverage honesty:** If a core lab had no qualifying update and coverage succeeded, omit or note briefly; never imply inactivity when research failed.
