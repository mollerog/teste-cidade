# Versão do jogo

Toda publicação (pull request para a `main`) que mexe em `fonte/` sobe a `version` de `fonte/package.json`, no formato `A.B.C`:

- `A`: fase (0 alfa, 1 beta). Só muda quando a Milena pedir.
- `B`: mudança significativa (zera `C`).
- `C`: mudança muito pequena.

Antes do build: junte a `main`, rode `npm version X.Y.Z --no-git-tag-version` em `fonte/` e depois `npm run build`.
