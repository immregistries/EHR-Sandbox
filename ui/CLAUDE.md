# CLAUDE.md

## Node Version

Always use the Node version specified in the `.nvmrc` present in the project (`v24.16.0`).

Run `nvm use` (or `source ~/.nvm/nvm.sh && nvm use`) before any `node`/`npm`/`ng` command to ensure the correct version is active. Do not use the system default Node.

```bash
nvm use        # picks up .nvmrc → v24.16.0
node -v        # should match .nvmrc
npm start      # then run commands
```
