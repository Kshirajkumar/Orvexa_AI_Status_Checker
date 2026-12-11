# Repository Instructions

Before committing or pushing, inspect the GitHub Actions workflows and run the applicable checks locally with the repository's declared Node version: install dependencies using the Render build command, run `npm run lint`, and run `npm run build`. Do not commit while a reproducible check is failing. If a GitHub-only check cannot run locally, push only to a non-deployment branch and wait for it to pass before merging; report any limitation clearly.
