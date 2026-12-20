import fs from 'fs';
import path from 'path';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GMAIL_USER = process.env.GMAIL_USER || ''; // e.g. your@gmail.com
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD || ''; // Gmail App Password
const OUTAGE_CONTACTS = process.env.OUTAGE_CONTACTS || 'scripts/outage-contacts.json';
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || '';
const TWILIO_FROM = process.env.TWILIO_FROM || '';
const TEAMS_WEBHOOK_URL = process.env.TEAMS_WEBHOOK_URL || '';
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || '';
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL || '';

const args = process.argv.slice(2);
const getArg = (name, def='') => { const i=args.indexOf(name); return i>=0 ? (args[i+1] ?? def) : def; };
const has = (name) => args.includes(name);

const status = getArg('--status', 'OUTAGE / SHUTDOWN');
const reason = getArg('--reason', 'We are experiencing an outage. PlayForge services are currently unavailable.');
const eta = getArg('--eta', 'Please check back later.');
const outAudio = getArg('--audio', 'outage-message.wav');
const meeting = getArg('--meeting', '') || getArg('--google-meet', '') || getArg('--teams-meeting', '');

const message = `Hello. This is the PlayForge outage alert from GoSo Softweres. ${status}. ${reason} ${eta} ${meeting ? 'Join the Teams meeting: ' + meeting + '. ' : ''}For updates, please check PlayForge. Thank you.`;

async function generateVoice() {
  if (!GROQ_API_KEY) throw new Error('Missing GROQ_API_KEY');
  const res = await fetch('https://api.groq.com/openai/v1/audio/speech', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'canopylabs/orpheus-v1-english', voice: 'troy', input: message, response_format: 'wav' })
  });
  if (!res.ok) { const t = await res.text().catch(()=> ''); throw new Error(`Groq TTS failed (${res.status}): ${t.slice(0,300)}`); }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outAudio, buf);
  console.log('Voice saved:', outAudio);
}

function loadContacts() {
  const p = path.resolve(OUTAGE_CONTACTS);
  if (!fs.existsSync(p)) return [];
  const data = JSON.parse(fs.readFileSync(p,'utf8'));
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.contacts)) return data.contacts;
  // support {"Name":"email@example.com"}
  return Object.entries(data).map(([name,email]) => ({ name, email: String(email) }));
}

async function sendGmail({ to, subject, text, attachmentPath }) {
  let nodemailer;
  try { nodemailer = (await import('nodemailer')).default; } catch {}
  if (!nodemailer || !GMAIL_USER || !GMAIL_APP_PASSWORD) {
    const eml = [`From: PlayForge Outage AI <${GMAIL_USER || 'no-reply@playforge.local'}>`,`To: ${to}`,`Subject: ${subject}`,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','',text,'',attachmentPath ? `[Voice attachment generated: ${attachmentPath}]` : ''].join('\r\n');
    const file = `outage-email-${to.replace(/[^a-z0-9@._-]/gi,'_')}.eml`;
    fs.writeFileSync(file, eml);
    console.log('Gmail not configured / nodemailer missing. Saved draft:', file);
    return { ok:false, draft:file };
  }
  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });
  const info = await transporter.sendMail({ from: `"PlayForge Outage AI (GoSo Softweres)" <${GMAIL_USER}>`, to, subject, text, attachments: attachmentPath && fs.existsSync(attachmentPath) ? [{ filename: path.basename(attachmentPath), path: attachmentPath }] : [] });
  console.log('Email sent:', to, info.messageId);
  return { ok:true, id: info.messageId };
}

async function callByTwilio(toPhone) {
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM) {
    console.log('Twilio not configured. Skipping real call for', toPhone);
    console.log('Call script message:', message);
    return { ok:false, skipped:true };
  }
  const url = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Calls.json`;
  const body = new URLSearchParams({ To: toPhone, From: TWILIO_FROM, Twiml: `<Response><Say voice="alice">${message.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</Say></Response>` });
  const res = await fetch(url, { method:'POST', headers:{ 'Authorization': 'Basic ' + Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64'), 'Content-Type':'application/x-www-form-urlencoded' }, body });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(`Twilio call failed (${res.status}): ${JSON.stringify(data).slice(0,300)}`);
  console.log('Call placed:', toPhone, data.sid);
  return { ok:true, sid:data.sid };
}

async function sendTeams() {
  if (!TEAMS_WEBHOOK_URL) { console.log('Teams webhook not configured.'); return { ok:false, skipped:true }; }
  const payload = {
    "@type": "MessageCard",
    "@context": "https://schema.org/extensions",
    "summary": `PlayForge Outage Alert - ${status}`,
    "themeColor": "D13438",
    "title": `PlayForge Outage Alert — ${status}`,
    "sections": [{ "facts": [
      { "name": "Status", "value": status },
      { "name": "Reason", "value": reason },
      { "name": "ETA", "value": eta },
      { "name": "From", "value": "PlayForge Outage AI (GoSo Softweres)" },
      { "name": "Meeting", "value": meeting || "N/A" }
    ], "text": message }]
  };
  const res = await fetch(TEAMS_WEBHOOK_URL, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
  const text = await res.text().catch(()=> '');
  if (!res.ok) throw new Error(`Teams webhook failed (${res.status}): ${text.slice(0,300)}`);
  console.log('Teams alert sent.');
  return { ok:true };
}

async function sendDiscord() {
  if (!DISCORD_WEBHOOK_URL) return { ok:false, skipped:true };
  const res = await fetch(DISCORD_WEBHOOK_URL, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ content: `**PlayForge Outage Alert — ${status}**\n${message}` }) });
  if (!res.ok) throw new Error(`Discord webhook failed (${res.status})`);
  console.log('Discord alert sent.');
  return { ok:true };
}

async function sendTelegram() {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return { ok:false, skipped:true };
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: `PlayForge Outage Alert — ${status}\n\n${message}` }) });
  const data = await res.json().catch(()=>({}));
  if (!res.ok || !data.ok) throw new Error(`Telegram failed: ${JSON.stringify(data).slice(0,300)}`);
  console.log('Telegram alert sent.');
  return { ok:true };
}

async function sendSlack() {
  if (!SLACK_WEBHOOK_URL) return { ok:false, skipped:true };
  const res = await fetch(SLACK_WEBHOOK_URL, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text: `*PlayForge Outage Alert — ${status}*\n${message}` }) });
  const text = await res.text().catch(()=> '');
  if (!res.ok) throw new Error(`Slack webhook failed (${res.status}): ${text.slice(0,300)}`);
  console.log('Slack alert sent.');
  return { ok:true };
}

async function main() {
  console.log('PlayForge Outage AI (GoSo Softweres)');
  console.log('Message:', message);
  if (!has('--no-voice')) {
    try { await generateVoice(); } catch (e) { console.error('Voice error:', e.message || e); }
  }
  if (has('--teams') || TEAMS_WEBHOOK_URL) await sendTeams().catch(e=>console.error(e.message||e));
  if (has('--discord') || DISCORD_WEBHOOK_URL) await sendDiscord().catch(e=>console.error(e.message||e));
  if (has('--telegram') || TELEGRAM_BOT_TOKEN) await sendTelegram().catch(e=>console.error(e.message||e));
  if (has('--slack') || SLACK_WEBHOOK_URL) await sendSlack().catch(e=>console.error(e.message||e));

  const contacts = loadContacts();
  if (!contacts.length) {
    console.log('No email/phone contacts found in', OUTAGE_CONTACTS);
    console.log('For Teams, set TEAMS_WEBHOOK_URL and run with --teams.');
    return;
  }
  for (const c of contacts) {
    const name = c.name || 'there';
    const subject = `PlayForge Outage Alert — ${status}`;
    const text = `Hi ${name},\n\n${message}\n\n— PlayForge Outage AI\nGoSo Softweres`;
    if (c.email) await sendGmail({ to: c.email, subject, text, attachmentPath: outAudio });
    if (c.phone && has('--call')) await callByTwilio(c.phone);
  }
}

main().catch(e => { console.error(e.message || e); process.exit(1); });
