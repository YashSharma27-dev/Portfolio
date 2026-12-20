# Yash Sharma — Developer Portfolio (`yash.dev`)

A minimal, dynamic, interactive developer portfolio for **Yash Sharma** (Final-year B.Tech CSE, NIT Delhi), built with zero external build dependencies and ready for GitHub Pages.

## Highlights

- **Minimal Editorial Design** — Four themes (*Paper*, *Obsidian*, *Warm*, *Slate*) with smooth scroll reveals, subtle floating code tokens, custom spring cursor ring, radial card spotlight, subtle 3D tilt, scroll progress bar, and 3 randomized developer entry animations (**Replay Intro** / `⌘K`).
- **Flagship Engineering Projects** — Focused showcase of 5 core systems, backend, cloud, and ML builds (*Cloud Medical Diagnosis — Serverless FaaS*, *Distributed Weather Data Analytics*, *HTTP Load Balancer & Live Dashboard*, *Me-API Playground*, and *Mess Food Suggestion System (ML)*).
- **Combined DSA Activity (`644` Solved)** — Interactive switcher across **Combined (`644`)**, **LeetCode (`374`)** with real 20-week submission heatmap, and **NxtWave Launchpad (`270`)** with course progress bars and top DSA topic tags.
- **Interactive System Design Lab** — Educational simulations built directly around Yash's backend & distributed systems work:
  - **HTTP Load Balancer Simulator**: live *Weighted / Round Robin / IP Hash* routing, clickable server health failover, sliding-window `429` rate limiting, and request log.
  - **Architecture Explorer**: interactive **LRU Cache-Aside** simulator (capacity 4, MRU → LRU eviction, hit rate & latency) and a 5-stage **Big Data Pipeline Tracer** (*Kafka → HDFS → PySpark → MLlib → Streamlit*).
- **Resume & Highlights** — Direct one-click download of [`assets/Yash_Sharma_Resume.pdf`](assets/Yash_Sharma_Resume.pdf), crisp built-in HTML CV preview modal, Education, Certifications, Hackathon, and Activities.
- **Command Console & Portfolio Assistant** — Keyboard shell (`help`, `whoami`, `skills`, `courses`, `projects`, `lab`, `pitch`), `⌘K` quick actions, and a local Q&A assistant (optional session-only LLM API hook).

## Run Locally

Open `index.html` or run:

```bash
python3 -m http.server 8000
```

## Deploy to GitHub Pages

1. Push this folder to your GitHub repository (`main` branch).
2. In **Settings → Pages → Deploy from a branch**, pick `main` and `/ (root)`, then click **Save**.
