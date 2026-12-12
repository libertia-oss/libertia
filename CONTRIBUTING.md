# Contributing to Libertia

Thank you for your interest in contributing to **Libertia**!

## How to Contribute

1. **Fork** the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Keep client (`villa-client/`), server (`villa-serveur/`), and shared rules (`lib/`) cleanly separated.
3. **Never commit secrets, API keys, `.env`, `.dev.vars`, or real Cloudflare D1 database IDs.**
4. Run the relevant headless test suites before opening a Pull Request:
   ```bash
   npm run test:networking
   npm run test:cities
   npm run test:vehicles
   npm run test:economy
   npm run test:sports
   ```
5. Open a clear Pull Request describing what changed, why, and how it was verified.

## Areas Where Help Is Welcome
- **Networking & Performance**: WebGL draw-call reduction, mobile battery/thermal optimization, WebSocket packet compression.
- **3D Procedural Avatars**: CC0/Apache-2.0 hairstyles, facial animations, glTF/KTX2/meshopt optimization.
- **Automated Testing & Security**: Fuzzing economy endpoints, collision audits, cross-browser tests.
- **Documentation**: Translating inline comments and architecture docs into English.
