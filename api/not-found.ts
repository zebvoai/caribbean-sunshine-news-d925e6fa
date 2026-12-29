import type { VercelRequest, VercelResponse } from "@vercel/node";

const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, follow" />
    <title>Page Not Found | Dominica News</title>
    <style>
      :root { color-scheme: light; font-family: Arial, Helvetica, sans-serif; background: #faf9f6; color: #1f2937; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; }
      main { width: min(42rem, calc(100% - 2rem)); padding: 3rem 0; text-align: center; }
      .code { color: #16734b; font: 700 clamp(5rem, 18vw, 9rem)/1 Georgia, serif; letter-spacing: -.06em; }
      h1 { margin: 1rem 0 .75rem; font: 600 2rem/1.2 Georgia, serif; }
      p { color: #64748b; line-height: 1.7; }
      nav { display: flex; flex-wrap: wrap; justify-content: center; gap: .75rem; margin-top: 2rem; }
      a { border-radius: 999px; padding: .8rem 1.2rem; text-decoration: none; font-weight: 600; }
      .primary { background: #16734b; color: white; }
      .secondary { background: #e8eee9; color: #1f2937; }
      a:focus-visible { outline: 3px solid #b45309; outline-offset: 3px; }
    </style>
  </head>
  <body>
    <main>
      <div class="code" aria-hidden="true">404</div>
      <h1>Page not found</h1>
      <p>The article or page you requested may have moved or no longer exists. Continue browsing Dominica News below.</p>
      <nav aria-label="Continue browsing">
        <a class="primary" href="/">Latest news</a>
        <a class="secondary" href="/category/news">News categories</a>
        <a class="secondary" href="/live">Live updates</a>
        <a class="secondary" href="/search">Search stories</a>
      </nav>
    </main>
  </body>
</html>`;

export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, follow");
  res.status(404).send(page);
}
