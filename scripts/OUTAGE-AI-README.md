# PlayForge Outage AI (GoSo Softweres)

Generates an outage/shutdown voice alert with **Groq TTS (Orpheus, voice: `troy`)** and sends Gmail alerts (or saves `.eml` drafts). Optional real phone calls via Twilio if configured.

## Setup
1. Copy `scripts/outage-contacts.example.json` to `scripts/outage-contacts.json` and fill contacts.
2. Set env vars (PowerShell):
   - `$env:GROQ_API_KEY="..."` (required for voice)
   - `$env:GMAIL_USER="you@gmail.com"` (optional for real Gmail send)
   - `$env:GMAIL_APP_PASSWORD="..."` (optional Gmail App Password)
   - Optional calls: `$env:TWILIO_ACCOUNT_SID`, `$env:TWILIO_AUTH_TOKEN`, `$env:TWILIO_FROM`

## Run
```powershell
node scripts/outage-ai-notifier.mjs --status "OUTAGE / SHUTDOWN" --reason "PlayForge is temporarily unavailable." --eta "Please try again later."
```
Add `--call` to place real calls (Twilio required). Add `--no-voice` to skip TTS.

## Notes
- This creates real voice audio via Groq and real emails via Gmail when configured.
- Real phone calling requires a telephony provider (Twilio) + phone numbers/consent.
- Do not commit secrets.
