# PlayForge Outage AI (GoSo Softweres)

Generates an outage/shutdown voice alert with **Groq TTS (Orpheus, voice: `troy`)** and sends alerts to **Microsoft Teams** (free, no phone numbers/emails required for channel alerts), plus optional Gmail/Twilio/Discord/Telegram.

## Microsoft Teams (free, no phone numbers)
1. In Teams channel: **Connectors/Workflows Incoming Webhook** → copy webhook URL.
2. Set env var:
```powershell
$env:TEAMS_WEBHOOK_URL="https://..."
$env:GROQ_API_KEY="..."   # optional for Troy voice file
```
3. Run:
```powershell
node scripts/outage-ai-notifier.mjs --teams --status "OUTAGE / SHUTDOWN" --reason "PlayForge is temporarily unavailable." --eta "Please try again later."
```

## Optional
- Gmail: `$env:GMAIL_USER`, `$env:GMAIL_APP_PASSWORD` + `scripts/outage-contacts.json`
- Real phone calls (needs provider): `$env:TWILIO_ACCOUNT_SID`, `$env:TWILIO_AUTH_TOKEN`, `$env:TWILIO_FROM` and `--call`
- Discord: `$env:DISCORD_WEBHOOK_URL`
- Telegram: `$env:TELEGRAM_BOT_TOKEN`, `$env:TELEGRAM_CHAT_ID`

## Notes
- Teams webhook sends a real outage card/message to the channel.
- Groq TTS creates the Troy voice audio file (`outage-message.wav`).
- Real PSTN phone calls require a telephony provider + numbers/consent. Do not commit secrets.
