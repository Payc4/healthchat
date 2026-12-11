# Build decisions (alpha v1)

Decisions made while building, on top of the owner's settled decisions in `open_questions.md`.

| Topic | Decision | Why |
|---|---|---|
| Channel | **Website** (mobile-first, installable) instead of Telegram + n8n | Requested by the team. One small service on Coolify, no workflow tool to host. |
| Model | `claude-sonnet-5-5` for replies, profile updates and summaries | Requested. Override with `CLAUDE_MODEL`. |
| System prompt | Owner's v1 `system_prompt.md` used **verbatim** | Signed off. Not the later Poe "v2" rewrite. |
| Personas | Chosen by code from the profile and appended as "MODE" blocks | Matches `personas.md`. ED-safe is exclusive and overrides everything. |
| Q0 age gate | **Buttons** (18+ / under 18) with the disclosure text, before any data is stored | Reliable, no AI judgement needed. Under 18 → nothing stored. |
| Onboarding Q1–Q8 | Asked conversationally; the code tells the coach which questions are still open | Follows `onboarding_flow.md`; Q1 + Q2 required before coaching. |
| Photos / PDFs | Sent to Claude, **not stored** | Less sensitive data held. Only extracted values (lab markers, meal estimates) are kept. |
| Access | One-time invite links, then a 1-year login cookie; admin can issue login links | Closed alpha, trusted circle only. |
| Cost control | Daily message limit per tester (default 60) + prompt caching of the system prompt | Plus the monthly spend limit on the Anthropic workspace. |
| Data rights | Tester can download and delete their data from the menu | Basic GDPR hygiene for the alpha. |

| Accounts (2026-11-14) | Email + password accounts, created only from an invite link; the AYW app's landing/login/profile pages used as the template, in the coach's own green design | Log in on any device. Passwords are hashed with scrypt; 8 failed logins per 15 min are blocked. |
| Forgot password | No email yet: the admin's one-time login link also opens a 1-hour "set a new password" window | Avoids an email provider for the alpha; add SMTP later for self-service resets. |
| Dashboard edits | People can remove items the coach saved (health notes, supplements, labs, meals, notes) and change goal and coaching style | Their data, their call. The eating-disorder flag is never shown or editable. |

| Onboarding quiz (2026-12-11) | The owner's AYWA onboarding quiz (16 questions, wording verbatim) runs inside the invite flow: age gate → quiz → "Your plan is ready" account form → coach. Not public. | Answers stay in the browser until the account is created (nothing stored for people who stop, or for under-18s). They're saved as `profile.onboarding_quiz` and fill the onboarding fields they cover (goal, activity level, sleep, tracking, "no supplements"); the health-constraints question (Q2) is still asked first in chat. |

## Still needs the owner

- **Onboarding quiz** (`lib/quiz.js`, 2026-12-11): (1) the coach now gets one extra context line telling it to use the quiz answers and not re-ask them, and its first message thanks the person and asks Q2 (health constraints) instead of Q1 — please confirm. (2) The quiz's second info screen says "Your coach checks in each day": proactive check-ins are out of scope for v1 (decision #7), so the coach won't do that yet. (3) Mapping used: goal → category (Weight & body composition → weight loss, Strength & fitness → performance, Longevity → longevity/mobility, the rest → general wellness); movement → activity level (Most days → moderate, A few times a week → light, Rarely/Almost never → sedentary).

- **Landing page wording** (`public/landing.html`, 2026-11-16): now based on the owner's *AI Wellness Coach overview* PDF, for both users and partners. Per the owner, it uses the PDF's claims as written, including ones not built yet in this app: daily reminders and streaks, before-and-after views, and branded (white-label) versions. Proactive messages were out of scope for v1 (`open_questions.md`), so check these before the page goes to partners. Set `PARTNER_EMAIL` for the "Book a demo" button.

- **Data retention**: how long to keep inactive testers (nothing is auto-deleted now).
- **Monitoring**: the admin page can now show each tester's chat and the coach's memory (**View chat**), added for debugging on 2026-11-13. The owner should confirm who may use it, and testers should be told their chats can be read by the team. `ADMIN_READ_CHATS=off` hides it.
- **Languages**: the coach answers in the user's language (LT/EN). Confirm this is wanted.
- **Crisis lines**: still the placeholder plus findahelpline.com. Fill in Lithuanian numbers before a wider release.
- **Consent / DPA**: required before anyone outside the trusted circle joins.
