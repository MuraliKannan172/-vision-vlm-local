# Vision VLM — Local Vision-Language Model Demo

> Draw or upload images on a canvas, then ask questions to **local** AI vision models.  
> No cloud APIs. No data leaves your machine. 100% offline.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Ollama](https://img.shields.io/badge/Ollama-required-black?logo=ollama)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## What It Does

- **Draw** on a canvas with your mouse or touchscreen
- **Upload** any PNG/JPG image and annotate it
- **Ask** a question like *"What is in this image?"* or *"Describe the diagram"*
- The selected local VLM responds in real-time via token streaming — no internet required

---

## Supported Models

| Model | Ollama Tag | Size | Strengths |
|-------|-----------|------|-----------|
| **Gemma 4 E4B** | `gemma4:e4b` | ~9.6 GB | Native multimodal vision, 128K context |
| **Qwen 3.5 9B** | `qwen3.5:9b` | ~6.6 GB | Multilingual (201 languages), strong reasoning |

---

## Prerequisites

| Requirement | Version |
|-------------|---------|
| [Node.js](https://nodejs.org) | 18 or higher |
| [Ollama](https://ollama.com) | Latest |
| RAM | 8 GB minimum (16 GB recommended) |

---

## Quick Start

### 1. Install Ollama

Download and install from **[ollama.com](https://ollama.com)**.  
Verify it's working:

```bash
ollama --version
```

### 2. Pull a vision model

```bash
# Recommended (full vision support)
ollama pull gemma4:e4b

# Optional (multilingual)
ollama pull qwen3.5:9b
```

> Each model is 6–10 GB. This is a one-time download.

### 3. Clone and run

```bash
git clone https://github.com/YOUR_USERNAME/vision-vlm-local.git
cd vision-vlm-local
npm install
node server.js
```

Open **http://localhost:3000** in your browser.

**Windows users:** double-click `run.bat` instead of step 3.

---

## How to Use

1. Draw on the canvas **or** click **Upload Image** to load a photo
2. Select a model from the dropdown in the top-right
3. Type your question in the prompt box (e.g. *"What shapes are in this drawing?"*)
4. Click **Ask** — the response streams in real-time

### Canvas Controls

| Control | Action |
|---------|--------|
| `Ctrl+Z` | Undo last stroke |
| **Back** | Revert to uploaded image / blank canvas |
| **Clear All** | Erase drawings, keep uploaded image |
| **New Image** | Reset to blank white canvas |
| **Upload Image** | Load a PNG/JPG onto the canvas |
| Color picker | Change brush color |
| Size slider | Brush width (1–24 px) |

---

## Architecture

```
Browser (canvas + chat UI)
      │
      │  POST /ask         { imageBase64, prompt, model }  → full JSON response
      │  POST /ask-stream  { imageBase64, prompt, model }  → SSE token stream
      ▼
Express server (server.js, port 3000)
      │
      │  POST /api/generate { model, prompt, images: [base64], stream: true }
      ▼
Ollama (http://localhost:11434)
      │
      ▼
Local VLM  (Gemma 4 E4B  or  Qwen 3.5 9B)
```

- Canvas images are capped at **1024×1024** before sending
- `/ask-stream` uses **Server-Sent Events** for real-time token delivery
- Zero external network calls — everything runs locally

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Web server port |
| `OLLAMA_URL` | `http://localhost:11434` | Ollama API endpoint |

Example — run on a different port:

```bash
PORT=3001 node server.js
```

Example — connect to Ollama on another machine:

```bash
OLLAMA_URL=http://192.168.1.50:11434 node server.js
```

---

## Project Structure

```
vision-vlm-local/
├── server.js          # Express API server
├── public/
│   └── index.html     # Single-page frontend (canvas + chat UI)
├── run.bat            # Windows one-click launcher
├── package.json
└── .gitignore
```

---

## Troubleshooting

**"Cannot connect to Ollama"**  
→ Start Ollama: `ollama serve`  
→ Check the status indicator in the top-right corner of the UI

**"Model not found"**  
→ Pull the model first: `ollama pull gemma4:e4b`

**Response times out**  
→ The first request loads the model into RAM — this takes 30–60 s  
→ Subsequent requests are much faster

**Port already in use**  
→ `PORT=3001 node server.js`

**Qwen 3.5 crashes on images**  
→ Switch to `gemma4:e4b` — it has full native vision support

---

## License

MIT — free to use, modify, and distribute.
