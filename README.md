# O Barulho é Este? — Especial Natal

Jogo local em HTML/CSS/JS **100% offline** (sem dependências externas de rede, sem CDNs e sem fontes externas) para jogar em família ou com amigos na noite de Natal.

## Como usar

O repositório já inclui **20 efeitos sonoros natalícios em MP3** (`./audio/01.mp3` a `./audio/20.mp3`, sintetizados offline e livres de direitos de autor) e o ficheiro portátil **`jogo.html`** pronto a abrir!

- **Opção rápida (um só ficheiro):** descarregue [`jogo.html`](jogo.html) e abra-o diretamente no navegador — os 20 sons já estão embutidos.
- **Opção modular:** abra [`index.html`](index.html) na pasta do projeto (lê os ficheiros `01.mp3` a `20.mp3` de `./audio/`, ou sirva com `python3 -m http.server 8000`).
- **Substituir ou regenerar sons:** pode substituir qualquer MP3 em `./audio/` pelos seus próprios áudios (se faltar algum, o jogo faz fallback gracioso com as 3 dicas progressivas e permite carregar MP3s manualmente), ou regenerar os 20 efeitos sintetizados com [`generate_audio.py`](generate_audio.py) (requer `numpy` e `ffmpeg`).
  - Veja a lista dos 20 sons em [`audio/README.txt`](audio/README.txt).

## Fluxo de cada ronda (2 passos)

1. **Passo 1 — Ouvir e Adivinhar**
   - Reproduza o som (com visualizador animado, barra de progresso, repetir e controlo de volume).
   - Utilize o temporizador configurável (`20s`, `30s`, `45s`, `60s` ou `Sem limite`).
   - Liberte até **3 dicas progressivas** (manualmente ou de forma automática conforme o temporizador avança).
2. **Passo 2 — Revelar e Explicar**
   - Mostra a resposta em destaque com uma breve explicação/curiosidade natalícia.
   - Permite voltar a ouvir o som, regressar às dicas ou registar opcionalmente se alguém acertou.

## Controlos por teclado

| Tecla | Ação |
| --- | --- |
| `Espaço` / `P` | Reproduzir ou pausar o som |
| `R` | Recomeçar o som do início |
| `M` | Silenciar ou repor o som |
| `D` | Revelar a próxima dica progressiva |
| `1`, `2`, `3` | Revelar diretamente a dica 1, 2 ou 3 |
| `T` | Iniciar ou pausar o temporizador |
| `0` | Reiniciar o temporizador |
| `Enter` / `V` | Passo 1: revelar resposta · Passo 2: próxima ronda |
| `B` | Passo 2: voltar às dicas |
| `←` / `→` | Ronda anterior / seguinte |
| `F` | Entrar ou sair do modo ecrã inteiro |
| `A` | Abrir o estado dos 20 ficheiros de áudio |
| `?` / `H` | Mostrar a tabela de atalhos |
| `Esc` | Fechar janelas abertas ou sair do ecrã inteiro |

## Personalizar as rondas

Edite o ficheiro [`rounds.js`](rounds.js) para alterar textos, categorias, dificuldades, dicas ou explicações. Cada ronda usa a propriedade `file` (`01.mp3` a `20.mp3`).

## Gerar um único ficheiro portátil (`jogo.html`)

O script opcional [`build.py`](build.py) (apenas Python 3 padrão, sem bibliotecas externas) embute o CSS, o JavaScript e todos os MP3s encontrados em `./audio/` num único ficheiro `jogo.html` fácil de partilhar por pen USB ou email:

```bash
python3 build.py
```

Opções úteis:

```bash
# Especificar outra pasta de áudios e nome de saída
python3 build.py --audio-dir ./meus-sons --output natal-2026.html

# Falhar com código 1 se faltar algum dos 20 ficheiros MP3
python3 build.py --strict
```
