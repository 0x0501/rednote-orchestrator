# Rednote Orchestrator

Use [MediaCrawler](https://github.com/NanmiCoder/MediaCrawler) and an LLM to search Rednote (小红书) for trending posts in real-time, generating viral note titles, content, and tags based on them.

> It use `qwen3-max` as default model, you can change this in `app/api/chat/route.ts` file.


## Getting Started

First, add your Dashscope API key to `.env.local` file:

```
DASHSCOPE_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

MEDIA_CRAWLER_API=http://localhost:8080
```

Second, install [MediaCrawler](https://github.com/NanmiCoder/MediaCrawler) following its instructions and start the local server by running this command below:

```bash
uv run uvicorn api.main:app --port 8080 --reload
```

Then, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.
