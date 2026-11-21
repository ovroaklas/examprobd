import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

interface BatchQuestionInput {
  id: string;
  question: string;
  options?: { A?: string; B?: string; C?: string; D?: string };
  correctAnswer?: string;
  examName?: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'job-exam-pro', hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/ai/explain-batch', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'GEMINI_API_KEY কনফিগার করা নেই। AI Studio Settings > Secrets থেকে GEMINI_API_KEY যুক্ত করুন।',
        });
        return;
      }

      const rawQuestions = Array.isArray(req.body?.questions) ? (req.body.questions as BatchQuestionInput[]) : [];
      if (!rawQuestions.length) {
        res.status(400).json({ error: 'কোনো প্রশ্ন পাওয়া যায়নি।' });
        return;
      }

      const batch = rawQuestions.slice(0, 15).map((q, idx) => ({
        id: String(q.id || `q-${idx}`),
        question: String(q.question || '').slice(0, 1000),
        options: {
          A: String(q.options?.A || '-').slice(0, 300),
          B: String(q.options?.B || '-').slice(0, 300),
          C: String(q.options?.C || '-').slice(0, 300),
          D: String(q.options?.D || '-').slice(0, 300),
        },
        correctAnswer: String(q.correctAnswer || 'A').slice(0, 4),
        examName: String(q.examName || '').slice(0, 200),
      }));

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `You are an expert competitive job examination tutor (BCS, Primary Teacher, NTRCA, Bangladesh Bank, Govt Jobs).
For each MCQ below, write a clear, accurate, and concise 1-3 sentence explanation justifying the correct answer.
- If the question is in Bengali, write the explanation in natural, crisp Bengali.
- If the question is in English, write the explanation in clear English (or concise Bengali if examName is Bengali).
- For Math/Quantitative questions, include the short formula or step-by-step calculation.
- Return ONLY a JSON object matching the schema.

Questions:
${JSON.stringify(batch)}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Provide accurate, concise, exam-ready explanations for multiple-choice questions. Never invent fake citations.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              explanations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['id', 'explanation'],
                },
              },
            },
            required: ['explanations'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({
        explanations: Array.isArray(parsed?.explanations) ? parsed.explanations : [],
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI explanation generation failed.';
      console.error('Gemini API Error:', msg);
      res.status(502).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JOB EXAM PRO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
