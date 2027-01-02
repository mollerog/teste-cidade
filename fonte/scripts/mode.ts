// Escolhe o mapa antes de o jogo carregar, como o endereço faz no navegador.
declare const process: { argv: string[] };
Object.assign(globalThis, { location: { hash: `#${process.argv[2] ?? "facil"}` } });
