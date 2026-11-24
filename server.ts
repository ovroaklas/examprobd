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
  app.use(express.json({ limit: '25mb' }));

  // Serve local pdfjs-dist CMaps, standard fonts, and WASM decoders (no external CDN dependency)
  app.use('/pdfjs/cmaps', express.static(path.resolve(__dirname, 'node_modules/pdfjs-dist/cmaps')));
  app.use('/pdfjs/standard_fonts', express.static(path.resolve(__dirname, 'node_modules/pdfjs-dist/standard_fonts')));
  app.use('/pdfjs/wasm', express.static(path.resolve(__dirname, 'node_modules/pdfjs-dist/wasm')));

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

  app.post('/api/ai/extract-mcqs', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'GEMINI_API_KEY কনফিগার করা নেই।',
        });
        return;
      }

      const rawTextInput = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64.trim() : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'application/pdf';
      const examNameHint = typeof req.body?.examName === 'string' ? req.body.examName.trim() : '';

      if (!rawTextInput && !fileBase64) {
        res.status(400).json({ error: 'PDF ফাইল বা টেক্সট প্রদান করা হয়নি।' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const instructionPrompt = `Extract ALL Multiple Choice Questions (MCQs) from the provided ${fileBase64 ? 'document/image' : 'text'}.
Rules:
1. Preserve exact Unicode Bengali, English questions/options, mathematical equations, numbers, and symbols (e.g. √, ∑, π, θ, °, ×, ÷, ±, ≤, ≥, ≠, ², ³, ½, α, β, Δ, %, $, =) WORD-FOR-WORD VERBATIM without rewording, summarizing, correcting grammar, or translating (only fix broken Bijoy/spaced Bengali characters into proper Unicode Bengali). Keep multi-line statements cleanly separated with line breaks.
2. Map Bengali options ক/খ/গ/ঘ or English A/B/C/D (or a/b/c/d) into fields A, B, C, D verbatim.
3. Determine correctAnswer as strictly one of "A", "B", "C", or "D" (from answer key/markers if present, or your expert knowledge).
4. If an explanation/solution/note (e.g. ব্যাখ্যা, সমাধান, বিস্তারিত, Explanation, Solution, Sol, Details, Hint, Note) is present for a question in the input, copy that solution/explanation WORD-FOR-WORD VERBATIM and completely (including all steps, formulas, and English/math wording) into the "explanation" field. Otherwise provide a brief, accurate 1-2 sentence explanation in the same language as the question.
5. Also detect examName (fallback: "${examNameHint || 'চাকরি পরীক্ষার প্রশ্নপত্র'}"), durationMinutes (number, default 60), and negativeMark (number, default 0.25).${
        fileBase64 ? '\n6. In rawText, output a clean plain-text transcript of the extracted MCQs.' : ''
      }`;

      const contents: unknown = fileBase64
        ? [
            {
              inlineData: {
                mimeType: mimeType || 'application/pdf',
                data: fileBase64,
              },
            },
            instructionPrompt,
          ]
        : `${instructionPrompt}\n\nTEXT:\n${rawTextInput.slice(0, 60000)}`;

      const schemaProps: Record<string, unknown> = {
        examName: { type: Type.STRING },
        durationMinutes: { type: Type.NUMBER },
        negativeMark: { type: Type.NUMBER },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              A: { type: Type.STRING },
              B: { type: Type.STRING },
              C: { type: Type.STRING },
              D: { type: Type.STRING },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: ['question', 'A', 'B', 'C', 'D', 'correctAnswer'],
          },
        },
      };
      if (fileBase64) {
        schemaProps.rawText = { type: Type.STRING };
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: contents as string,
        config: {
          maxOutputTokens: 65536,
          systemInstruction:
            'You are an expert OCR and MCQ parser for Bangladeshi job exam question papers (BCS, Primary, NTRCA, Bank, Govt) supporting Bengali, English, and Mathematics. Return strictly valid JSON matching the schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: schemaProps,
            required: ['questions'],
          },
        },
      });

      const outText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(outText);
      res.json({
        examName: String(parsed?.examName || examNameHint || 'চাকরি পরীক্ষার প্রশ্নপত্র'),
        durationMinutes: Number(parsed?.durationMinutes) || 60,
        negativeMark: Number(parsed?.negativeMark ?? 0.25),
        rawText: String(parsed?.rawText || rawTextInput || ''),
        questions: Array.isArray(parsed?.questions) ? parsed.questions : [],
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI PDF extraction failed.';
      console.error('Gemini PDF Extract Error:', msg);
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
