# Monstros e Máquinas — KubeJS

Conteúdo **KubeJS** (NeoForge 1.21.1) do modpack **Monstros e Máquinas**: scriptagem de servidor, receitas, data packs de dimensão/biomas/worldgen e configurações que moldam o mundo pós-apocalíptico dos Refúgios.

## Estrutura
- `server_scripts/` — lógica de servidor (receitas, eventos, gateways)
- `startup_scripts/` — registro de itens/blocos e inicialização
- `data/` — data packs (dimensões, biomas, worldgen, receitas)
- `assets/` — assets (modelos, texturas)
- `config/` — configurações KubeJS

## Como usar
Copie o conteúdo para a pasta `kubejs/` do seu servidor (NeoForge 1.21.1) e recarregue, ou reinicie o servidor.

> Uma dimensão de **Expedição** e o sistema de quests são parte do ecossistema do pack.

## DreamMaze

Labirinto procedural e infinito (dimensão `dreammaze:dreammaze`), 10 andares, salas plantadas
(Museu e Biblioteca), paredes móveis animadas, baús por andar e um diretor de eventos de terror.

- `server_scripts/dreammaze.js` — geração do labirinto, salas, baús, escadas, proteção de quebra,
  comandos `/dreammaze` (`enter`, `leave`, `status`, `debug`, `rebuild`, `remodel`, `walls`, `reset`)
- `server_scripts/dreammaze_horror.js` — eventos de terror (`/horror on|off|status|test <evento>`):
  passos atrás, tocha que apaga, parede que desaba, lâmpada que estoura, museu que troca os quadros,
  dormir te joga a ~500 blocos, parede entre dois jogadores, separar por andar, setores por distância
- `startup_scripts/dreammaze_boot.js` — container `global.dreammaze`
- `startup_scripts/dreammaze_lamp.js` — blocos `dreammaze:lamp_on` / `lamp_off`
- `data/dreammaze/` — dimensão, dimension_type, bioma e loot tables dos baús
- `assets/dreammaze/` — texturas das lâmpadas
- `tools/dreammaze/` — ferramentas de desenvolvimento: gerador (`build_data.py`), templates,
  testes automatizados (`node test_*.js`), deploy e documentação (`HORROR_IDEAS.md`, `README`)

Testes: `cd tools/dreammaze && node test_v4.js`, `node test_horror.js` (62 checagens) etc.


---

© Lucas Oliveira