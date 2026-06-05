const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';

app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SUPPORTED_MODELS = ['gemma4:e4b', 'qwen3.5:9b'];

app.post('/ask', async (req, res) => {
  const { imageBase64, prompt, model } = req.body;

  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: 'Prompt is required.' });
  }
  if (!imageBase64) {
    return res.status(400).json({ error: 'Image is required. Draw something or upload an image first.' });
  }
  if (!model) {
    return res.status(400).json({ error: 'Model selection is required.' });
  }
  if (!SUPPORTED_MODELS.includes(model)) {
    return res.status(400).json({ error: `Unsupported model: ${model}. Supported models: ${SUPPORTED_MODELS.join(', ')}` });
  }

  let cleanBase64 = imageBase64;
  const commaIndex = cleanBase64.indexOf(',');
  if (commaIndex !== -1) {
    cleanBase64 = cleanBase64.substring(commaIndex + 1);
  }

  try {
    console.log(`[ask] model=${model} prompt="${prompt.substring(0, 80)}..." image_len=${cleanBase64.length}`);

    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        images: [cleanBase64],
        stream: false
      }),
      signal: AbortSignal.timeout(180000)
    });

    if (!response.ok) {
      const errorText = await response.text();
      let errorJson;
      try { errorJson = JSON.parse(errorText); } catch { errorJson = { error: errorText }; }

      if (errorJson.error && /not found|not exist/i.test(errorJson.error)) {
        return res.status(404).json({
          error: `Model '${model}' not found locally. Pull it first:\n\n  ollama pull ${model}`
        });
      }
      if (errorJson.error && /unexpectedly stopped|resource limit/i.test(errorJson.error)) {
        return res.status(502).json({
          error: `Model '${model}' crashed while processing the image. This model may not support vision input. Try switching to gemma4:e4b which fully supports images.`
        });
      }
      return res.status(502).json({
        error: `Ollama error: ${errorJson.error || errorText}`
      });
    }

    const data = await response.json();
    console.log(`[ask] response_len=${data.response ? data.response.length : 0}`);
    res.json({ response: data.response || '(empty response from model)' });

  } catch (error) {
    console.error('[ask] error:', error.message);

    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return res.status(504).json({
        error: 'Request timed out after 3 minutes. The model may be loading or the query is too complex. Try again.'
      });
    }

    if (error.cause && (error.cause.code === 'ECONNREFUSED' || error.cause.code === 'ENOTFOUND')) {
      return res.status(503).json({
        error: 'Cannot connect to Ollama at ' + OLLAMA_URL + '. Make sure Ollama is running.\n\nStart it with: ollama serve'
      });
    }

    return res.status(500).json({
      error: `Failed to communicate with Ollama: ${error.message}`
    });
  }
});

app.get('/health', async (req, res) => {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const data = await response.json();
      const models = (data.models || []).map(m => m.name);
      const available = SUPPORTED_MODELS.filter(m => models.includes(m));
      return res.json({ status: 'ok', available, configured: SUPPORTED_MODELS });
    }
    res.json({ status: 'degraded', error: 'Ollama responded but returned an error.' });
  } catch {
    res.json({ status: 'unavailable', error: 'Cannot reach Ollama at ' + OLLAMA_URL });
  }
});

app.post('/ask-stream', async (req, res) => {
  const { imageBase64, prompt, model } = req.body;

  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: 'Prompt is required.' });
  }
  if (!imageBase64) {
    return res.status(400).json({ error: 'Image is required. Draw something or upload an image first.' });
  }
  if (!model) {
    return res.status(400).json({ error: 'Model selection is required.' });
  }
  if (!SUPPORTED_MODELS.includes(model)) {
    return res.status(400).json({ error: `Unsupported model: ${model}. Supported models: ${SUPPORTED_MODELS.join(', ')}` });
  }

  let cleanBase64 = imageBase64;
  if (typeof cleanBase64 !== 'string' || cleanBase64.length === 0) {
    return res.status(400).json({ error: 'Invalid image data.' });
  }
  const commaIndex = cleanBase64.indexOf(',');
  if (commaIndex !== -1) {
    cleanBase64 = cleanBase64.substring(commaIndex + 1);
  }
  if (cleanBase64.length < 100) {
    return res.status(400).json({ error: 'Image data too small or corrupted.' });
  }

  const mimeMatch = imageBase64.match(/^data:(image\/\w+);/);
  const detectedFormat = mimeMatch ? mimeMatch[1] : 'unknown';

  console.log(`[ask-stream] model=${model} prompt="${prompt.substring(0, 80)}..." image_len=${cleanBase64.length} format=${detectedFormat}`);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });

  let ollamaResponse;
  try {
    ollamaResponse = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        images: [cleanBase64],
        stream: true
      }),
      signal: AbortSignal.timeout(180000)
    });
  } catch (error) {
    console.error('[ask-stream] connection error:', error.message);
    if (error.cause && (error.cause.code === 'ECONNREFUSED' || error.cause.code === 'ENOTFOUND')) {
      res.write(`data: ${JSON.stringify({ error: 'Cannot connect to Ollama at ' + OLLAMA_URL + '. Make sure Ollama is running.\\n\\nStart it with: ollama serve' })}\n\n`);
    } else if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      res.write(`data: ${JSON.stringify({ error: 'Request timed out after 3 minutes. Try again.' })}\n\n`);
    } else {
      res.write(`data: ${JSON.stringify({ error: `Failed to communicate with Ollama: ${error.message}` })}\n\n`);
    }
    res.write('data: [DONE]\n\n');
    return res.end();
  }

  if (!ollamaResponse.ok) {
    const errorText = await ollamaResponse.text();
    let errorJson;
    try { errorJson = JSON.parse(errorText); } catch { errorJson = { error: errorText }; }

    if (errorJson.error && /not found|not exist/i.test(errorJson.error)) {
      res.write(`data: ${JSON.stringify({ error: `Model '${model}' not found locally. Pull it first:\\n\\n  ollama pull ${model}` })}\n\n`);
    } else if (errorJson.error && /unexpectedly stopped|resource limit/i.test(errorJson.error)) {
      res.write(`data: ${JSON.stringify({ error: `Model '${model}' crashed while processing the image. This model may not support vision input. Try switching to gemma4:e4b.` })}\n\n`);
    } else {
      res.write(`data: ${JSON.stringify({ error: `Ollama error: ${errorJson.error || errorText}` })}\n\n`);
    }
    res.write('data: [DONE]\n\n');
    return res.end();
  }

  const reader = ollamaResponse.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line);
          if (parsed.error) {
            res.write(`data: ${JSON.stringify({ error: parsed.error })}\n\n`);
            res.write('data: [DONE]\n\n');
            return res.end();
          }
          if (parsed.response) {
            res.write(`data: ${JSON.stringify({ token: parsed.response })}\n\n`);
          }
          if (parsed.done) {
            res.write('data: [DONE]\n\n');
            return res.end();
          }
        } catch (parseErr) {
          console.warn('[ask-stream] failed to parse line:', line.substring(0, 100));
        }
      }
    }
  } catch (streamErr) {
    console.error('[ask-stream] stream error:', streamErr.message);
    res.write(`data: ${JSON.stringify({ error: 'Stream interrupted: ' + streamErr.message })}\n\n`);
  }

  res.write('data: [DONE]\n\n');
  res.end();
});

app.listen(PORT, () => {
  console.log('');
  console.log('  Vision VLM - Local Vision Language Model Demo');
  console.log('  ==============================================');
  console.log(`  Server : http://localhost:${PORT}`);
  console.log(`  Ollama : ${OLLAMA_URL}`);
  console.log('');
  console.log('  Supported models:');
  console.log('    gemma4:e4b   – ollama pull gemma4:e4b');
  console.log('    qwen3.5:9b   – ollama pull qwen3.5:9b');
  console.log('');
});
