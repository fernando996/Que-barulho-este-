/**
 * Dados das 20 rondas de "O Barulho é Este? — Especial Natal"
 *
 * Pode editar facilmente os textos, categorias, dificuldades, dicas ou
 * explicações abaixo. O campo `file` corresponde ao ficheiro MP3 colocado
 * na pasta ./audio/ (ex.: ./audio/01.mp3).
 */
window.NATAL_ROUNDS = [
  {
    id: '01',
    file: '01.mp3',
    category: 'Viagem Natalícia',
    difficulty: 'Fácil',
    hints: [
      'Ouve-se sempre em movimento, especialmente em noites frias e estreladas.',
      'É um som metálico e alegre, feito por várias peças pequenas presas numa correia.',
      'Anuncia a chegada de um trenó puxado por renas pelos céus.'
    ],
    answer: 'Guizos de trenó',
    explanation:
      'Os guizos foram originalmente usados em trenós de madeira para avisar peões e outros veículos da aproximação em caminhos cobertos de neve, onde o deslizar era quase silencioso. Com o tempo, o seu tilintar tornou-se um dos símbolos sonoros mais universais do Natal.'
  },
  {
    id: '02',
    file: '02.mp3',
    category: 'Conforto em Casa',
    difficulty: 'Fácil',
    hints: [
      'É um som acolhedor que convida a ficar na sala durante o inverno.',
      'Tem estalidos irregulares e um sussurro quente e contínuo.',
      'Vem da madeira seca a arder devagar junto às meias penduradas.'
    ],
    answer: 'Lareira a crepitar',
    explanation:
      'Os estalidos da lenha acontecem quando pequenas bolsas de água e resina presas na madeira aquecem rapidamente, expandem-se e rebentam. Em muitas casas portuguesas, o lume da lareira marca o coração da noite de Consoada — e em várias tradições queima-se o Madeiro de Natal.'
  },
  {
    id: '03',
    file: '03.mp3',
    category: 'Tradições',
    difficulty: 'Fácil',
    hints: [
      'Acontece por instantes breves, mas gera muita expectativa.',
      'É um som seco e rápido de algo fino a ceder às mãos.',
      'Todos esperam pelo dia 25 para desfazer o que foi feito na véspera.'
    ],
    answer: 'Papel de embrulho a rasgar',
    explanation:
      'Rasgar o papel colorido à pressa é um dos momentos mais contagiantes da abertura de presentes. Embora hoje seja quase sempre reciclável ou substituído por sacos reutilizáveis, o som vivo da fibra do papel a abrir-se continua a despertar o entusiasmo de crianças e adultos.'
  },
  {
    id: '04',
    file: '04.mp3',
    category: 'Mesa de Festa',
    difficulty: 'Fácil',
    hints: [
      'Há um breve silêncio de antecipação antes de se ouvir o som principal.',
      'Combina um estalo súbito com um borbulhar agudo logo a seguir.',
      'Costuma abrir as celebrações à meia-noite antes de encher as taças.'
    ],
    answer: 'Rolha de espumante a saltar',
    explanation:
      'O estalo é causado pela libertação rápida de dióxido de carbono acumulado sob pressão dentro da garrafa. Os especialistas recomendam rodar a garrafa e segurar firmemente a rolha para obter apenas um suspiro discreto — embora o "pum" festivo raramente falte nas festas em família.'
  },
  {
    id: '05',
    file: '05.mp3',
    category: 'Noite de Consoada',
    difficulty: 'Média',
    hints: [
      'Ouve-se ao ar livre e ecoa por ruas, praças e aldeias inteiras.',
      'É produzido por bronze pesado a vibrar em compasso solene.',
      'Convoca a população para a celebração tradicional à meia-noite de 24 de dezembro.'
    ],
    answer: 'Sinos de igreja à meia-noite (Missa do Galo)',
    explanation:
      'Os sinos repicam para anunciar a Missa do Galo, uma das tradições mais antigas da noite de Natal em Portugal e noutros países católicos. O nome vem da antiga crença popular de que um galo teria cantado exatamente à meia-noite para anunciar o nascimento de Jesus.'
  },
  {
    id: '06',
    file: '06.mp3',
    category: 'Inverno',
    difficulty: 'Média',
    hints: [
      'É um som ritmado que avança devagar e pára quando alguém fica imóvel.',
      'Soa abafado, mas com um leve ranger seco em cada contacto.',
      'Deixa marcas frescas no chão branco de uma manhã gelada.'
    ],
    answer: 'Passos na neve fresca',
    explanation:
      'Aquele ranger característico acontece porque o peso da bota comprime e parte milhões de pequenos cristais de gelo de uma só vez. Quanto mais fria e seca está a neve, mais nítido e agudo se torna o som a cada passada.'
  },
  {
    id: '07',
    file: '07.mp3',
    category: 'Sabores de Inverno',
    difficulty: 'Difícil',
    hints: [
      'Mistura um chiado seco de calor com pequenos estalos ocasionais.',
      'É um cheiro e um som muito familiares entre o outono e o Natal em Portugal.',
      'Acontece sobre brasas quentes depois de fazer um pequeno corte na casca.'
    ],
    answer: 'Castanhas a assar',
    explanation:
      'Quando se dá um golpe na castanha antes de ir às brasas, o vapor libertado lá dentro sai sem a fazer rebentar; ainda assim, a casca estala e crepita à medida que tosta. Do São Martinho à Consoada, o assador de castanhas aquece as mãos e anuncia o espírito de inverno.'
  },
  {
    id: '08',
    file: '08.mp3',
    category: 'Mesa de Festa',
    difficulty: 'Difícil',
    hints: [
      'Ouvir este som na cozinha significa que a ceia está quase pronta.',
      'É um borbulhar constante, brilhante e quente que cresce quando algo mergulha.',
      'Depois de dourar, leva açúcar e canela — ou calda de mel.'
    ],
    answer: 'Rabanadas e sonhos a fritar',
    explanation:
      'A água presente na massa ou no pão embebido em leite e ovo transforma-se instantaneamente em vapor ao tocar no óleo quente, criando o característico som efervescente da fritura. Na cozinha portuguesa, é a banda sonora de uma mesa cheia de filhós, sonhos e rabanadas.'
  },
  {
    id: '09',
    file: '09.mp3',
    category: 'Recordações',
    difficulty: 'Fácil',
    hints: [
      'Tem um som delicado, cristalino e um pouco nostálgico.',
      'Nasce de um mecanismo de corda que se ouve mesmo sem eletricidade.',
      'Lâminas finas de metal vibram ao passar num cilindro giratório.'
    ],
    answer: 'Caixa de música natalícia',
    explanation:
      'As caixas de música mecânicas funcionam com um pente de aço afinado cujos dentes são dedilhados por minúsculos pinos num cilindro ou disco. Tornaram-se presentes clássicos de Natal no século XIX e mantêm um timbre frágil e encantador.'
  },
  {
    id: '10',
    file: '10.mp3',
    category: 'Personagens',
    difficulty: 'Fácil',
    hints: [
      'É grave, caloroso e transborda boa disposição.',
      'Repete sempre a mesma sílaba em três tempos seguidos.',
      'Acompanha uma barba branca, botas pretas e um saco cheio de presentes.'
    ],
    answer: 'Gargalhada «Ho, Ho, Ho!»',
    explanation:
      'Esta risada inconfundível popularizou-se no século XIX em poemas e ilustrações que moldaram a figura moderna do Pai Natal. Hoje, basta ouvir três "Ho!" pausados e sonoros para qualquer pessoa imaginar um casaco vermelho junto à chaminé.'
  },
  {
    id: '11',
    file: '11.mp3',
    category: 'Natureza',
    difficulty: 'Média',
    hints: [
      'É um som natural contínuo, que sobe e desce em ondas longas.',
      'Parece assobiar quando encontra cantos estreitos ou janelas fechadas.',
      'Dá ainda mais vontade de puxar a manta até ao queixo no sofá.'
    ],
    answer: 'Vento gelado de inverno',
    explanation:
      'O assobio do vento nasce da turbulência do ar quando este atravessa aberturas estreitas, ramos despidos ou chaminés. Nas noites de dezembro, cria um contraste perfeito com o silêncio e o calor do interior de casa.'
  },
  {
    id: '12',
    file: '12.mp3',
    category: 'Mesa de Festa',
    difficulty: 'Média',
    hints: [
      'É um clique curto, seco e satisfatório, quase como um pequeno estalo de madeira.',
      'Normalmente ouve-se depois de apertar duas pegas metálicas com alguma força.',
      'Dá nome tanto ao utensílio como a um famoso bailado de Natal.'
    ],
    answer: 'Quebra-nozes a partir uma noz',
    explanation:
      'Os quebra-nozes de madeira em forma de soldadinho tornaram-se ícones decorativos de Natal na Alemanha, mas o seu nome vem da função prática de rachar a casca dura de frutos secos. Na mesa da consoada, o estalido seco da casca a ceder anuncia nozes frescas para acompanhar os doces.'
  },
  {
    id: '13',
    file: '13.mp3',
    category: 'Música',
    difficulty: 'Fácil',
    hints: [
      'Várias vozes unem-se em harmonia, num ritmo calmo e envolvente.',
      'É uma das melodias mais antigas e cantadas em todo o mundo em dezembro.',
      'Nasceu numa aldeia austríaca na véspera de Natal de 1818, acompanhada por guitarra.'
    ],
    answer: 'Coro a cantar «Noite Feliz»',
    explanation:
      'Composta por Franz Xaver Gruber com letra de Joseph Mohr em Oberndorf, "Stille Nacht" ("Noite Feliz") foi interpretada pela primeira vez com guitarra porque o órgão da igreja estava avariado. Hoje é cantada em centenas de línguas e reconhecida como património imaterial.'
  },
  {
    id: '14',
    file: '14.mp3',
    category: 'Preparativos',
    difficulty: 'Difícil',
    hints: [
      'Tem um som agudo e ligeiramente rasgado que acompanha muitos gestos repetidos.',
      'Acontece sobretudo às escondidas, dias antes do dia 25, com tesoura por perto.',
      'Puxa-se uma tira transparente de um rolo até dar o corte certo.'
    ],
    answer: 'Fita-cola a desenrolar e cortar',
    explanation:
      'Quando se desenrola fita-cola depressa, o som resulta de uma sequência minúscula de micro-descolamentos entre o adesivo e o rolo — um fenómeno físico chamado "stick-slip". É o som secreto de quem passa a tarde a embrulhar presentes sem que ninguém veja.'
  },
  {
    id: '15',
    file: '15.mp3',
    category: 'Mesa de Festa',
    difficulty: 'Fácil',
    hints: [
      'Dura apenas um instante, mas deixa uma vibração fina e prolongada no ar.',
      'Acontece quando duas peças delicadas se tocam suavemente acima da mesa.',
      'Costuma seguir-se a umas palavras curtas de desejo: «Feliz Natal!» ou «Saúde!».'
    ],
    answer: 'Taças de cristal a tilintar (brinde)',
    explanation:
      'O cristal fino vibra com grande pureza quando sofre um toque leve, produzindo uma nota clara e demorada. A tradição do brinde celebra o reencontro da família à volta da mesa e o desejo de boas festas e saúde para o ano que está prestes a chegar.'
  },
  {
    id: '16',
    file: '16.mp3',
    category: 'Noite de Consoada',
    difficulty: 'Média',
    hints: [
      'É um som compassado e solene, com intervalos idênticos entre cada toque.',
      'Quando chega ao décimo segundo toque, todos olham uns para os outros a sorrir.',
      'Marca o exato instante em que a véspera se transforma no dia de Natal.'
    ],
    answer: 'Badaladas da meia-noite',
    explanation:
      'As doze badaladas de um relógio de pêndulo ou de torre marcam simbolicamente a passagem do dia 24 para o dia 25 de dezembro. Em muitas casas, é nesse preciso momento que se trocam abraços, se abrem os presentes ou se parte a fatia de bolo-rei.'
  },
  {
    id: '17',
    file: '17.mp3',
    category: 'Conforto em Casa',
    difficulty: 'Média',
    hints: [
      'Começa por um rumor baixo que sobe de intensidade e termina num som agudo.',
      'Sinaliza que está na hora de desligar o fogão antes que transborde.',
      'Aquece a água para o chá ou chocolate quente que acompanha as fatias douradas.'
    ],
    answer: 'Chaleira a apitar para o chá',
    explanation:
      'O apito é gerado pelo vapor de água a sair sob pressão por uma pequena abertura na tampa, fazendo vibrar uma lâmina metálica como uma flauta. Depois da ceia farta, poucos sons são mais reconfortantes do que uma chaleira pronta para um chá de camomila ou limonete.'
  },
  {
    id: '18',
    file: '18.mp3',
    category: 'Fantasia',
    difficulty: 'Difícil',
    hints: [
      'São batidas rápidas e ritmadas sobre uma superfície rígida e algo ecoante.',
      'Vêm de cima, como se algo pesado corresse onde ninguém costuma andar.',
      'Nas histórias clássicas, ouvem-se segundos antes de alguém descer pela chaminé.'
    ],
    answer: 'Renas a trotar no telhado',
    explanation:
      'As renas não costumam passear sobre telhas de barro, mas o imaginário natalício tornou famoso o som dos seus cascos nas noites frias de dezembro — imortalizado desde 1823 no poema "A Visit from St. Nicholas". É um daqueles barulhos que faz as crianças aguçarem o ouvido no escuro.'
  },
  {
    id: '19',
    file: '19.mp3',
    category: 'Ambiente',
    difficulty: 'Difícil',
    hints: [
      'É muito rápido e divide-se em dois momentos: uma fricção áspera e um pequeno sopro.',
      'Usa-se para iluminar um centro de mesa, um presépio ou a janela na véspera.',
      'Dá início a uma chama pequena e silenciosa feita com uma haste fina de madeira.'
    ],
    answer: 'Fósforo a riscar e vela a acender',
    explanation:
      'A fricção da cabeça do fósforo contra a lixa lateral gera calor suficiente para iniciar uma breve combustão que ilumina logo o ambiente. Acender velas na noite de Natal é uma tradição ancestral de acolhimento e esperança no solstício de inverno.'
  },
  {
    id: '20',
    file: '20.mp3',
    category: 'Decoração',
    difficulty: 'Difícil',
    hints: [
      'É um toque muito leve, agudo e brilhante — quase como um tilintar oco.',
      'Ouvir este som demasiado alto ou seguido de estilhaços dá um pequeno susto.',
      'Acontece quando alguém esbarra sem querer num ramo verde brilhante.'
    ],
    answer: 'Bola de vidro da árvore a tilintar',
    explanation:
      'As bolas de vidro soprado nasceram na região da Turíngia, na Alemanha, no século XIX, inspiradas em maçãs e nozes que originalmente enfeitavam os pinheiros. A sua parede finíssima cria um timbre oco e delicado — sinal certo de que convém caminhar com cuidado à volta da árvore.'
  }
];

/**
 * Edição «Sons do Dia a Dia» — 20 sons quotidianos
 * Os ficheiros correspondentes encontram-se em ./audio-dia-a-dia/ (01.mp3 a 20.mp3).
 */
window.EVERYDAY_ROUNDS = [
  {
    id: '01',
    file: '01.mp3',
    category: 'Casa & Rotina',
    difficulty: 'Fácil',
    hints: [
      'Ouve-se quase sempre num gesto rápido de uma só mão.',
      'Combina pequenos estalidos metálicos curtos com um sopro imediato.',
      'Serve para criar uma pequena chama num objeto de bolso.'
    ],
    answer: 'Ligar um isqueiro',
    explanation:
      'A rodinha serrilhada raspa na pedra de sílex (ferrocério) e liberta faíscas minúsculas, enquanto a válvula solta gás butano pressurizado. O som caraterístico junta o "tchic" metálico ao breve sopro da chama a acender.'
  },
  {
    id: '02',
    file: '02.mp3',
    category: 'Casa & Rotina',
    difficulty: 'Média',
    hints: [
      'Acontece por gestos curtos e secos, normalmente na cozinha ou no quarto.',
      'Mistura a pressão sobre plástico rígido com o rasgão fino de uma película metálica.',
      'Costuma preceder um copo de água para aliviar uma dor de cabeça.'
    ],
    answer: 'Tirar um comprimido de um blister',
    explanation:
      'A embalagem blister protege cada dose individualmente contra a humidade e a luz. Ao empurrar a bolha de plástico, o comprimido rompe a folha fina de alumínio com um estalo crocante e metálico inconfundível.'
  },
  {
    id: '03',
    file: '03.mp3',
    category: 'Cozinha',
    difficulty: 'Fácil',
    hints: [
      'É um dos sons mais populares das manhãs e depois do almoço em Portugal.',
      'Começa com um clique e um zumbido constante de motor e vibração.',
      'Termina com um fio líquido quente e algumas gotas finais numa chávena.'
    ],
    answer: 'Fazer um café (máquina expresso)',
    explanation:
      'A bomba eletromagnética empurra água quente sob pressão (tipicamente perto de 9 bar) através do café moído bem compactado. Esse esforço cria o zumbido grave e constante até saírem as últimas gotas de creme na chávena.'
  },
  {
    id: '04',
    file: '04.mp3',
    category: 'Cozinha',
    difficulty: 'Fácil',
    hints: [
      'Tem dois tempos muito nítidos: um clique metálico e uma pequena explosão de ar.',
      'É um som de verão, piqueniques e lanches rápidos.',
      'Acontece quando se puxa a patilha de alumínio para cima.'
    ],
    answer: 'Abrir uma lata de refrigerante',
    explanation:
      'O primeiro clique ocorre quando a alavanca liberta o gás comprimido através de uma ranhura microscópica, reduzindo a pressão interior; logo a seguir, a aba parte o resto do selo e abre a bebida com um chiado efervescente.'
  },
  {
    id: '05',
    file: '05.mp3',
    category: 'Casa de Banho',
    difficulty: 'Fácil',
    hints: [
      'É um som ritmado de vaivém que se repete pelo menos duas vezes por dia.',
      'Tem uma textura áspera mas suave, como cerdas macias a trabalhar em espuma.',
      'Acontece de manhã ao acordar e à noite antes de ir dormir.'
    ],
    answer: 'Escovar os dentes',
    explanation:
      'Milhares de filamentos finos deslizam em movimentos curtos e repetidos, misturando água e pasta em microbolhas. Como ressoa dentro da boca, o som tem frequências médias muito caraterísticas para quem escuta de fora.'
  },
  {
    id: '06',
    file: '06.mp3',
    category: 'Roupa & Acessórios',
    difficulty: 'Fácil',
    hints: [
      'É uma sequência rapidíssima de micro-cliques que sobe ou desce de tom.',
      'Dura menos de um segundo de cada vez, mas reconhece-se imediatamente.',
      'Abre e fecha casacos, malas, mochilas e bolsas.'
    ],
    answer: 'Fecho éclair (zíper)',
    explanation:
      'Cada dente metálico ou plástico encaixa no seguinte dentro do cursor em apenas milésimos de segundo. A rapidez dessa sequência de impactos transforma cliques isolados num zumbido rasgado que varia conforme a velocidade da mão.'
  },
  {
    id: '07',
    file: '07.mp3',
    category: 'Trabalho & Estudo',
    difficulty: 'Fácil',
    hints: [
      'Tem um ritmo irregular, com pequenas pausas para pensar.',
      'Alterna cliques rápidos e leves com uma batida ligeiramente mais funda no fim.',
      'É a banda sonora clássica de escritórios, e-mails e mensagens longas.'
    ],
    answer: 'Escrever num teclado de computador',
    explanation:
      'Cada tecla tem uma pequena mola ou membrana de retorno que produz um estalo plástico curto, enquanto a barra de espaço e a tecla Enter ressoam de forma mais grave e oca por serem maiores.'
  },
  {
    id: '08',
    file: '08.mp3',
    category: 'Cozinha',
    difficulty: 'Fácil',
    hints: [
      'Começa por um zumbido elétrico grave e constante, quase hipnótico.',
      'É muito usado para aquecer leite, sopa ou sobras do jantar.',
      'Avisa que terminou com três ou quatro apitos agudos.'
    ],
    answer: 'Micro-ondas a aquecer e a apitar',
    explanation:
      'O zumbido contínuo vem do transformador elétrico, da ventoinha de arrefecimento e do motor do prato giratório. Quando o temporizador chega a zero, o aparelho desliga o magnetrão e emite bips curtos para lembrar que a refeição está pronta.'
  },
  {
    id: '09',
    file: '09.mp3',
    category: 'Cozinha',
    difficulty: 'Média',
    hints: [
      'Durante uns segundos quase só se ouve o silêncio quente e um ligeiro tique-taque.',
      'De repente há um disparo mecânico rápido, metálico e cheio de mola.',
      'É o sinal de que está na hora de pôr manteiga no pequeno-almoço.'
    ],
    answer: 'Torradeira a saltar',
    explanation:
      'Um pequeno íman segura o tabuleiro enquanto as resistências aquecem o pão. Quando o circuito corta a corrente, a mola principal liberta toda a energia de uma vez, lançando a fatia para cima com um estalido metálico vibrante.'
  },
  {
    id: '10',
    file: '10.mp3',
    category: 'Entrada de Casa',
    difficulty: 'Fácil',
    hints: [
      'Mistura um tilintar metálico irregular com dois giros pesados e firmes.',
      'Ouve-se sempre ao chegar a casa ao fim do dia ou antes de sair à pressa.',
      'Passa por uma fechadura até o trinco recolher e a porta fechar.'
    ],
    answer: 'Chaves a tilintar e porta a trancar',
    explanation:
      'As diferentes formas e espessuras do metal num porta-chaves produzem harmónicos agudos variados quando chocam entre si. Seguem-se o encaixe preciso no canhão e o clique grave do ferrolho a avançar no aro da porta.'
  },
  {
    id: '11',
    file: '11.mp3',
    category: 'Trabalho & Estudo',
    difficulty: 'Média',
    hints: [
      'São cortes suaves, rítmicos e ligeiramente metálicos.',
      'Em cada fecho há uma fricção fina de duas lâminas a cruzarem-se.',
      'Usa-se na escola, no escritório ou para abrir embalagens difíceis.'
    ],
    answer: 'Tesoura a cortar papel',
    explanation:
      'Enquanto as duas lâminas de aço se encontram num ângulo contínuo, cisalham as fibras do papel à frente do ponto de contacto. Esse duplo efeito mistura o rasgar seco da celulose com o deslizar fino e metálico do aço.'
  },
  {
    id: '12',
    file: '12.mp3',
    category: 'Cozinha',
    difficulty: 'Média',
    hints: [
      'São batidas rápidas, secas e bem cadenciadas.',
      'Cada golpe divide algo duro e estaladiço antes de bater numa base firme.',
      'Ouve-se muitas vezes enquanto se prepara a base de uma sopa ou estufado.'
    ],
    answer: 'Cortar cenoura numa tábua de madeira',
    explanation:
      'A cenoura crua parte-se com um estalo firme antes mesmo de a faca concluir o percurso até à tábua. O toque final produz uma ressonância grave e oca típica da madeira maciça na bancada.'
  },
  {
    id: '13',
    file: '13.mp3',
    category: 'Trabalho & Estudo',
    difficulty: 'Fácil',
    hints: [
      'É um duplo estalido minúsculo, curto e muito satisfatório.',
      'Muita gente faz este barulho sem dar por isso enquanto pensa ou ouve uma aula.',
      'Ativa e recolhe a ponta de um objeto usado para assinar ou tirar apontamentos.'
    ],
    answer: 'Clique de caneta esferográfica',
    explanation:
      'Dentro do tubo existe um mecanismo de came rotativo e uma mola helicoidal. Cada pressão no topo empurra e trava a peça interna num pequeno dente plástico, gerando o clique rápido em duas fases.'
  },
  {
    id: '14',
    file: '14.mp3',
    category: 'Roupa & Acessórios',
    difficulty: 'Média',
    hints: [
      'Soa áspero e contínuo, como dezenas de pequenos fios a partir em simultâneo.',
      'Impossível fazer este som em segredo num quarto silencioso!',
      'Aparece em ténis infantis, alças de mochilas e alguns casacos de desporto.'
    ],
    answer: 'Velcro a descolar',
    explanation:
      'O fecho de gancho e argola é formado por centenas de ganchos microscópicos de nylon presos em laços macios. Quando se puxa as duas tiras, os ganchos esticam e soltam-se em cadeia, criando um rasgão vibrante muito típico.'
  },
  {
    id: '15',
    file: '15.mp3',
    category: 'Casa de Banho',
    difficulty: 'Difícil',
    hints: [
      'É um estalido metálico muito rápido, seco e agudo.',
      'Ouve-se em intervalos irregulares — geralmente dez vezes numa sessão.',
      'Faz parte da higiene pessoal e usa uma alavanca pequena e curva.'
    ],
    answer: 'Corta-unhas',
    explanation:
      'A alavanca multiplica a força dos dedos para fechar duas lâminas curvas e bem alinhadas. A lâmina superior atravessa a queratina com tensão e ressalta ligeiramente na inferior, emitindo um "tlic" agudo e metálico.'
  },
  {
    id: '16',
    file: '16.mp3',
    category: 'Cozinha',
    difficulty: 'Fácil',
    hints: [
      'É um som líquido contínuo que começa grave e termina claramente mais agudo.',
      'A alteração de tom ajuda mesmo quem está de olhos fechados a saber quando parar.',
      'Ouve-se junto à torneira ou com um jarro à mesa.'
    ],
    answer: 'Encher um copo de água',
    explanation:
      'À medida que o nível da água sobe, a coluna de ar vazia dentro do copo fica mais curta. Como um pequeno tubo acústico, quanto menor a coluna de ar, mais aguda é a frequência de ressonância que o nosso ouvido deteta.'
  },
  {
    id: '17',
    file: '17.mp3',
    category: 'Casa & Rotina',
    difficulty: 'Média',
    hints: [
      'Começa por um toque metálico saltitante e transforma-se num vibrar cada vez mais rápido.',
      'No último segundo acelera quase como um pequeno motor até silenciar de repente.',
      'Acontece quando trocos escapam do bolso ou da carteira para uma mesa dura.'
    ],
    answer: 'Moeda a cair e a rodar na mesa',
    explanation:
      'Quando um disco metálico cai de lado e oscila sobre uma superfície rígida, a frequência dos contactos aumenta à medida que o ângulo diminui — um fenómeno clássico conhecido como o "disco de Euler".'
  },
  {
    id: '18',
    file: '18.mp3',
    category: 'Casa & Rotina',
    difficulty: 'Média',
    hints: [
      'É um sopro líquido curto e firme, repetido duas ou três vezes.',
      'Ouve-se primeiro a mecânica leve de um gatilho plástico a apertar.',
      'Usa-se para limpar vidros, bancadas ou humedecer plantas em casa.'
    ],
    answer: 'Borrifador de limpeza (spray)',
    explanation:
      'Ao apertar o gatilho, um pequeno pistão força o líquido a passar por um bico estreito que o atomiza em milhares de gotículas. O som combina o assobio breve do jato com o retorno suave da mola do gatilho.'
  },
  {
    id: '19',
    file: '19.mp3',
    category: 'Casa & Rotina',
    difficulty: 'Difícil',
    hints: [
      'É extremamente breve: um "clac" oco e firme repetido apenas algumas vezes.',
      'Costuma ouvir-se sempre ao entrar ou sair de uma divisão às escuras.',
      'Está fixo numa parede a cerca de um metro de altura, junto à porta.'
    ],
    answer: 'Interruptor de luz na parede',
    explanation:
      'Os interruptores domésticos têm uma mola de ação rápida para abrir e fechar os contactos elétricos sem arco elétrico. Essa tensão mecânica, amplificada pela caixa embutida na parede, cria o som seco e inconfundível.'
  },
  {
    id: '20',
    file: '20.mp3',
    category: 'Quarto',
    difficulty: 'Fácil',
    hints: [
      'É um toque estridente, rápido e quase impossível de ignorar.',
      'Nasce de um pequeno martelo a bater sem parar contra campainhas de metal.',
      'O pesadelo de muitas manhãs de segunda-feira.'
    ],
    answer: 'Despertador clássico a tocar',
    explanation:
      'No despertador mecânico de duas campainhas, um pequeno braço oscila rapidamente entre ambas as cúpulas metálicas graças a uma roda dentada. O resultado é uma rajada contínua de impactos agudos que corta até o sono mais pesado.'
  }
];

/**
 * Metadados das edições disponíveis no jogo.
 */
window.GAME_EDITIONS = {
  'dia-a-dia': {
    id: 'dia-a-dia',
    name: 'Sons do Dia a Dia',
    shortName: 'Dia a Dia',
    subtitle: 'Edição Dia a Dia · 20 Sons Quotidianos',
    description:
      'Teste o ouvido com 20 barulhos familiares do quotidiano — do isqueiro ao café da manhã — com 3 dicas progressivas, temporizador e curiosidades.',
    summaryBadge: 'Fim da Edição Dia a Dia',
    summaryDesc:
      'Percorreu os 20 sons quotidianos desta edição. Clique em qualquer ronda abaixo para rever a explicação ou voltar a ouvir o som.',
    audioDir: './audio-dia-a-dia',
    theme: 'dia-a-dia',
    showSnow: false,
    rounds: window.EVERYDAY_ROUNDS
  },
  natal: {
    id: 'natal',
    name: 'Especial Natal',
    shortName: 'Especial Natal',
    subtitle: 'Especial Natal · 20 Sons Misteriosos',
    description:
      'Reúna a família junto à lareira, ouça cada som misterioso, desvende até 3 dicas progressivas antes de o temporizador terminar e revele a resposta e a sua história.',
    summaryBadge: 'Feliz Natal',
    summaryDesc:
      'Percorreu todas as 20 rondas sonoras deste Especial de Natal. Clique em qualquer ronda abaixo para rever a explicação ou voltar a ouvir o som.',
    audioDir: './audio',
    theme: 'natal',
    showSnow: true,
    rounds: window.NATAL_ROUNDS
  }
};
