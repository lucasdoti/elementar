# Elementar

Jogo de sobrevivência em mundo aberto sobre um jovem do **Povo do Sopro** que aprende a dominar o ar e, ao longo da jornada, a água, a terra e o fogo. Tem uma história principal para seguir e um mundo livre para explorar, com missões secundárias.

Este repositório tem o **protótipo jogável no navegador** (capítulo 1) e o documento de design do jogo completo.

## Como jogar

Jogue direto no navegador: **https://lucasdoti.github.io/elementar/** (versão 3D). A versão 2D original continua em `classico.html`.

Para rodar localmente, abra a pasta num servidor estático qualquer (`npx serve .` ou `python -m http.server`). O 3D usa Three.js carregado de CDN, então precisa de internet.

| | Computador | Celular |
|---|---|---|
| Andar | WASD ou setas | arraste no lado esquerdo da tela |
| Câmera | clique na tela e mova o mouse (roda = zoom) | arraste no lado direito da tela |
| Pular / Salto do Vento / planar | Espaço (de novo no ar; segure para planar) | botão **Pular** |
| Rajada | clique ou J | botão **Rajada** |
| Impulso (avanço rápido) | Shift ou botão direito | botão **Impulso** |
| Redemoinho (depois do capítulo 1) | Q | botão **Redemoinho** |
| Conversar / comer / chamar | E ou Enter | botão **Ação** |
| Pausar | Esc ou P | botão **II** |

O progresso é salvo automaticamente no navegador a cada 5 segundos.

## Visual 3D

Estilo desenho animado: Three.js com `MeshToonMaterial` (luz em 3 faixas), contorno preto por casca invertida em personagens, casas e árvores, céu em degradê com ciclo de dia e noite, nuvens fofas e sombras reais no computador (no celular, sombras simples para ficar leve). Árvores, pedras, grama e flores usam instâncias para rodar bem em celular.

## Deploy na Vercel

O projeto é um site estático, sem build. Na Vercel: **Add New → Project → importar este repositório → Framework Preset: Other → Deploy**. Não precisa de nenhuma configuração extra.

## O que tem no protótipo

- **Mundo aberto** de 3.200 × 3.200 com floresta, rochas, lagos, frutas silvestres e a Aldeia Vento-Alto no noroeste.
- **Sobrevivência:** vida, fôlego e fome. A fome cai com o tempo; frutas silvestres recuperam fome e um pouco de vida (e voltam a crescer). Com fome zerada você anda mais devagar e perde vida.
- **Ciclo de dia e noite** (um dia dura 5 minutos). À noite fica escuro, só a aldeia e o seu entorno ficam iluminados, e aparecem o dobro de inimigos, mais rápidos.
- **A aldeia é zona segura:** o vento dela repele os inimigos, e lá dentro o fôlego e a vida se recuperam mais rápido.
- **Habilidade de ar, a Rajada:** um cone de vento que empurra e fere inimigos. Gasta fôlego e tem um pequeno intervalo.
- **Inimigo, o Fumarento:** espírito de fumaça nascido da Névoa Cinza. Vaga pelo mapa, persegue quando você chega perto e causa dano ao encostar. Aguenta 3 Rajadas.
- **História, capítulo 1 "O Primeiro Sopro":** fale com a Mestra Nuvara, aprenda a Rajada, expulse 3 Fumarentos e volte para ouvir para onde a história segue.
- **Missão secundária "Cabras perdidas":** Seu Bento perdeu 3 cabras na névoa. Encontre cada uma (guardadas por Fumarentos), chame-a e leve-a até o cercado. Recompensa: o sino de vento, que fortalece a Rajada (mais alcance, menos fôlego).
- **Seta de objetivo** na borda da tela, com distância, apontando para a próxima coisa a fazer.
- Se a vida zerar, você acorda na aldeia.

## Design do jogo completo

### Mundo

As **Terras de Quatro Ventos** já foram equilibradas por quatro povos, cada um guardião de um elemento. Há uma geração, uma **Névoa Cinza** começou a subir do centro do mundo. Ela sufoca tudo que respira, apaga o fogo, turva a água e endurece a terra até virar pó. Dela nascem criaturas de fumaça.

| Povo | Elemento | Região | Estilo de dobra |
|---|---|---|---|
| Povo do Sopro | Ar | Planaltos e montanhas do norte (Aldeia Vento-Alto) | Mobilidade, empurrar, desviar |
| Povo da Maré | Água | Lago Espelhado e a costa leste | Cura, controle, congelar |
| Povo da Raiz | Terra | Cânions e florestas de pedra do sul | Defesa, construir, cavar |
| Povo da Brasa | Fogo | Ilhas vulcânicas do oeste | Dano, luz, forja |

### Protagonista

**Ari**, jovem do Povo do Sopro. Curioso, impaciente e leal. É o primeiro em muitas gerações a sentir os quatro elementos, mas cada povo só ensina quem conquista sua confiança.

### História principal (atos)

1. **O Primeiro Sopro** (ar): a névoa chega a Vento-Alto. Ari aprende a Rajada e descobre que a névoa vem do leste. *(protótipo)*
2. **O Lago Espelhado** (água): Ari encontra Lume, uma andarilha da Maré, e aprende a curar e a congelar. A névoa está envenenando o lago.
3. **As Raízes do Mundo** (terra): nos cânions, o Povo da Raiz se fechou em cidades subterrâneas. Ari precisa provar que não é um invasor.
4. **A Última Brasa** (fogo): o fogo é o elemento mais temido, e o que mais pode dissipar a névoa. Ari aprende a controlá-lo sem ser consumido.
5. **O Olho da Névoa**: com os quatro elementos, Ari enfrenta a origem da Névoa Cinza no centro do mapa.

### Progressão de habilidades

- **Ar:** Rajada → Salto do Vento (pular alto e planar) → Redemoinho (prende inimigos) → Passo Leve (correr sobre água por pouco tempo).
- **Água:** Jato → Cura → Gelo (congelar inimigos e criar pontes sobre lagos).
- **Terra:** Muralha (escudo) → Pilar (alcançar lugares altos) → Tremor (dano em área).
- **Fogo:** Chama → Tocha (luz contra a névoa à noite) → Explosão.

Cada elemento também desbloqueia **acesso a novas áreas** do mundo aberto (pontes de gelo, pilares de pedra, planar entre penhascos, queimar a névoa densa), no estilo metroidvania.

### Sobrevivência

- Vida, fôlego (gasto pela dobra) e fome. Mais tarde: frio nas montanhas e calor nas ilhas vulcânicas.
- Coleta de recursos (frutas, peixes, pedras, madeira), cozinha simples e acampamentos que servem de ponto de descanso e de salvamento.
- A noite é perigosa: mais criaturas e visão reduzida. O fogo, quando aprendido, muda esse equilíbrio.

### Missões secundárias (ideias)

- **Cabras perdidas** (no protótipo).
- O moinho parado de Vento-Alto: usar a Rajada para girar as pás na ordem certa.
- Uma corrida de planadores entre os picos.
- Pescador da Maré que precisa de gelo para guardar os peixes.
- Mapa de cavernas da Raiz com tesouros enterrados.
- Ferreiro da Brasa que pede minérios raros.

## Estrutura do código

```
index.html     jogo 3D: telas, HUD e controles de toque
src/main.js    jogo 3D: terreno, aldeia, personagens, golpes de ar, missões e laço
classico.html  versão 2D original
src/game.js    versão 2D original (Canvas 2D)
style.css      visual da interface (compartilhado)
```

Sem build. O 3D importa o Three.js por importmap (CDN jsdelivr). A lógica do mundo roda no plano (x, z) com uma grade espacial para colisões, e a altura vem de uma função de relevo (a aldeia fica num platô).

## Próximos passos

1. Sons e música ambiente (vento, passos, Rajada).
2. Salto do Vento e primeiro obstáculo que exige essa habilidade.
3. Inventário simples e cozinha no acampamento.
4. Capítulo 2: o Lago Espelhado e a dobra de água.
5. Modelos 3D próprios (feitos no Blender) no lugar das formas geométricas.
