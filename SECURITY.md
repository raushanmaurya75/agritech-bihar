# Security Policy

## Reporting a vulnerability
This is a student challenge project, but reports are welcome: open a GitHub issue on
https://github.com/raushanmaurya75/agritech-bihar/issues with a description and a way to
reproduce it. Please do not include personal data in reports.

## What this project does to stay safe
- No secrets, tokens or credentials in the repository; the only dependency is Express, pinned by `package-lock.json` and checked with `npm audit`.
- Strict Content-Security-Policy on both the server (header) and the static site (meta tag), plus HSTS, `nosniff`, frame denial, referrer and permissions lockdown.
- Every input is cleaned and validated on the server and in the shared logic module; the page renders only through `textContent`, never `innerHTML`, so stored or reflected XSS has no sink.
- API bodies are capped at 10 kb and rate-limited per IP; query answers are marked `no-store`.
- The container runs as a non-root user.
