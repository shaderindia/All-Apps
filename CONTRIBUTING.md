# Contributing to Shader7

Thanks for helping improve Shader7! Bug reports, tool ideas and fixes are all welcome.

## Reporting a bug or suggesting a tool

Open an [issue](https://github.com/shaderindia/All-Apps/issues/new/choose) and pick a template. For bugs, include the tool's page URL, your browser and device, and steps to reproduce.

## Making a change

1. Fork the repo and create a branch from `main`.
2. Run the site locally (see the [README](README.md#-run-locally)).
3. Keep it simple: plain HTML, CSS and vanilla JavaScript, no frameworks.
4. Keep tools client-side. User data (photos, resumes, numbers) must never be sent to a server.
5. CNC tools are metric-only.
6. If you change calculation logic, add or update a test in `tests/` and run:
   ```bash
   node --test tests/*.test.cjs
   ```
7. Open a pull request describing what changed and why.
