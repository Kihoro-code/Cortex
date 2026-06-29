const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const OpenAI = require('openai');

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const SYSTEM_PROMPT = `You are an expert Software Architect and Product Manager. 
Your task is to take a simple, high-level user prompt and expand it into a comprehensive, professional "spec.md" file.

The spec.md should be detailed, structured, and ready for a developer to implement. 
It must include the following sections:
1. **Project Overview**: A clear description of what the project is and the problem it solves.
2. **Goals & Objectives**: What the project aims to achieve.
3. **User Personas**: Who will use this application.
4. **Functional Requirements**: A detailed list of features, broken down by priority (Must-have, Should-have, Could-have).
5. **Non-Functional Requirements**: Performance, security, scalability, and accessibility requirements.
6. **Technical Stack**: Recommended technologies (Frontend, Backend, Database, etc.) with justifications.
7. **Data Model**: Description of key entities and their relationships.
8. **API Design**: Key endpoints, request/response formats.
9. **UI/UX Guidelines**: General layout, design principles, and key screens.
10. **Milestones & Roadmap**: A phased approach to development.

Format the output as a clean Markdown file. Be specific, avoid vagueness, and think through edge cases.`;

app.post('/api/convert', async (req, res) => {
  const { prompt } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Convert this prompt into a detailed spec.md:\n\n${prompt}` },
      ],
      temperature: 0.7,
    });

    const spec = response.choices[0].message.content;
    res.json({ spec });
  } catch (error) {
    console.error('Error converting prompt:', error);
    res.status(500).json({ error: 'Failed to convert prompt to spec' });
  }
});

app.listen(port, () => {
  console.log(`Backend server running on http://localhost:${port}`);
});
