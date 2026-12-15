# Folio · Hybrid PDF search with Groq

Folio answers questions about a text-based PDF. It displays the passages used for each answer with their page numbers, so a reader can check the evidence. Use **Compare** to see how keyword matching changes the results of semantic search.

## Try the sample

Open a configured deployment and select **Compare**. Ask “How do I book a study room?” The included fictional campus handbook describes the booking process on page 2. Expand a passage to read it or choose **Export** to save the results as JSON.

Search works without a Groq account. To generate answers in your browser session, select **Connect Groq** and enter a [Groq API key](https://console.groq.com/keys). Choose GPT-OSS 20B, GPT-OSS 120B or Llama 3.3 70B, subject to the models available to your Groq project.

## Retrieval

1. PDF.js extracts each page in the browser. The reader creates 160-word passages with 32 words of overlap, preserving the PDF page number.
2. **Semantic** embeds passages and the question with a quantized MiniLM model in ONNX Runtime Web. It ranks the normalized vectors by cosine similarity.
3. **Hybrid** combines the top ten semantic results and up to ten BM25 keyword matches. Each list contributes `1 / (60 + rank)` for every passage it contains. The three highest-scoring passages become the context.
4. **Compare** shares the semantic computation across both methods. If both return the same passages in the same order, Folio reuses the generated answer. Otherwise it can make two Groq requests. Search timing excludes the initial document indexing.
5. Groq receives the question and up to three excerpts per request. The answer prompt asks for numbered citations and an explicit acknowledgement when the evidence is insufficient.


## Deploy on Vercel

1. Extract the ZIP and put the contents of its project folder at the root of a new GitHub repository. Check that package.json, vercel.json, api, scripts and public appear there. Keep the two apps in separate projects.
2. Open [Vercel New Project](https://vercel.com/new) and import the GitHub repository. Select **Other**. The root must contain `vercel.json`, which sets the build command to `npm run build` and output directory to `public`.
3. In a terminal with Node installed, generate a unique encryption secret for this deployment.

~~~sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
~~~

4. In Vercel's Environment Variables section create `SESSION_SECRET` with the 64-character output. Keep it private, use a different value for each app, and include it for Production. Preview deployments need a separate secret if you want Groq there. A change to this setting requires a new deployment.
5. Click **Deploy**. Open the resulting HTTPS address. Test a sample question, then select **Connect Groq** and enter your [Groq API key](https://console.groq.com/keys) in the app. Ask the question again for an AI answer. A Groq key is optional for search.

### What is different in this edition?

The frontend runs as static assets and the API is a Node.js Vercel Function. No D1 instance, Cloudflare binding, ChatGPT identity header or Vinext CLI is required. The site does not include a sign-in gate. Anyone who can open it can use search. Each visitor supplies a separate key. Use Vercel access protection if you need to restrict visitors.

A validated Groq key is encrypted by the server with AES-256-GCM. The browser holds the encrypted value in a Secure, HttpOnly, SameSite=Strict cookie for up to 12 hours. Treat this cookie as sensitive. **Remove key** clears this browser's cookie. Revoke the key at Groq for global invalidation. Changing SESSION_SECRET invalidates existing sessions. There is no shared API key or key database. Avoid entering credentials on a deployment you do not trust.

PDF files are parsed in the browser. When generation is enabled, the question and up to three selected excerpts per request go through the server to Groq. Short documents may fit entirely in the selected evidence. JSON exports include excerpts. Always verify citations against the PDF. Scans need OCR first.

## Optional local preview

Use Node.js 22 or newer. No additional runtime packages are required. A first build requires network access to download the assets pinned by SHA-256 in scripts/checksums.json.

~~~sh
npm ci
npm test
npm run build
npm start
~~~

Open http://localhost:3000 in a current browser. The preview uses an ephemeral server secret and restarting invalidates local sessions. Tests simulate Groq responses. If a browser blocks secure cookies over HTTP, use the HTTPS deployment for generated answers.

## Code map

- `public/index.html`, `public/globals.css` and `public/app.js` implement the interface.
- `api/folio.js` handles Groq requests and session cookies.
- `scripts/assets.mjs` downloads and verifies the reader assets.
- `scripts/server.mjs` runs the optional local preview.
- `tests/` contains offline checks.

See `public/search.js` for the MiniLM, BM25 and rank fusion implementation. The browser loads the ONNX model on first search.

## Credits

Built from Folio with [PDF.js](https://github.com/mozilla/pdf.js) and [Groq](https://console.groq.com/docs). Uses [ONNX Runtime](https://github.com/microsoft/onnxruntime) and [MiniLM](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2). The original retrieval comparison was inspired by [Hybrid-RAG](https://github.com/sufyan26053/Hybrid-RAG).
