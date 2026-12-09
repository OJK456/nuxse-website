# NUXSE BOOSTER Website

Responsive product landing page for NUXSE BOOSTER with feature sections, download area, Discord community links and an AI support chat endpoint.

## Requirements
- Node.js 20 or newer
- An OpenAI API key for live AI support (optional while designing)

## Run locally
```powershell
npm start
```
Open http://localhost:3000

## Configure before publishing
1. Edit `public/config.js`.
2. Replace `discordInvite` with your real permanent Discord invite URL.
3. Set `downloadUrl` to the installer path you will upload.
4. Copy your final installer into `public/downloads/` using the exact filename in `downloadUrl` (default: `NUXSE-BOOSTER-Setup-1.2.4.exe`).
5. Update `version` and `releaseDate` when releasing a new build.

The download button checks whether the installer exists. Until you upload it, it remains unavailable rather than pretending a download exists.

## Enable the AI support agent
The chat UI is included. To enable real model replies, set `OPENAI_API_KEY` in the hosting provider's server environment. Do not place API keys in `public/` or commit them to Git.

PowerShell for a local session:
```powershell
$env:OPENAI_API_KEY="YOUR_KEY_HERE"
$env:OPENAI_MODEL="gpt-6.2-sol"
npm start
```

The server calls the OpenAI Responses API from the backend. The browser never receives the secret key. The API account must have access to the selected model and billing configured. The server applies basic per-IP rate limiting and request-size limits; for a public production launch, add persistent rate limiting, HTTPS, monitoring, abuse protection and a privacy policy before collecting user data.

## Deploy
Deploy the Node app to a Node.js host that supports a persistent server process and environment variables (for example, a Node-capable VPS or app host). A static-only host cannot run `server.js` or the AI endpoint. Configure `PORT` if your host requires it.

## Branding and content notes
- Current displayed app version is 1.2.4, based on the project information supplied in the conversation.
- Pro is described as planned / coming soon; this site does not collect payments.
- The website does not claim guaranteed FPS gains.
- Replace the example contact email and add your real support details before launch.
