import type { Lesson } from './lessons.ts'

/**
 * The lessons of /aprender. Texts are ours (pt-BR and English); positions are
 * checked by lessonContent.test.ts. New lessons: add them here, with the next
 * `order` of their level and a stable `id`.
 */
export const LESSONS: Lesson[] = [
  {
    id: 'goal-checkmate',
    level: 'beginner',
    order: 1,
    title: { 'pt-BR': 'O objetivo: xeque-mate', en: 'The goal: checkmate' },
    summary: {
      'pt-BR': 'O que é xeque, o que é xeque-mate e seus primeiros mates.',
      en: 'What check and checkmate are, and your first mates.',
    },
    steps: [
      {
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        text: {
          'pt-BR':
            'Cada lado tem um rei. Uma partida não termina capturando o rei: ela termina quando o rei é atacado e não tem como escapar. Isso é o xeque-mate.',
          en: 'Each side has a king. A game does not end by capturing the king: it ends when the king is attacked and has no way out. That is checkmate.',
        },
        goal: { kind: 'read' },
        highlights: ['e1', 'e8'],
      },
      {
        fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
        text: {
          'pt-BR':
            'Atacar o rei é dar xeque. Aqui o rei preto está preso atrás dos próprios peões. Leve a torre até a última fileira e dê xeque-mate.',
          en: 'Attacking the king is check. Here the black king is stuck behind its own pawns. Take the rook to the last rank and give checkmate.',
        },
        goal: { kind: 'mate' },
        highlights: ['a1'],
      },
      {
        fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1',
        text: {
          'pt-BR': 'Rei e dama juntos dão mate com facilidade. O seu rei já cobre as casas de fuga. Dê mate com a dama.',
          en: 'King and queen together mate easily. Your king already covers the escape squares. Mate with the queen.',
        },
        goal: { kind: 'mate' },
      },
      {
        fen: '7k/R7/8/8/8/8/8/1R4K1 w - - 0 1',
        text: {
          'pt-BR': 'Duas torres trabalham como uma escada: uma fecha uma fileira, a outra dá o mate. Encontre o mate em um lance.',
          en: 'Two rooks work like a ladder: one closes a rank, the other gives mate. Find the mate in one.',
        },
        goal: { kind: 'mate' },
      },
    ],
  },
  {
    id: 'rook-moves',
    level: 'beginner',
    order: 2,
    title: { 'pt-BR': 'A torre', en: 'The rook' },
    summary: {
      'pt-BR': 'A torre anda em linha reta, quantas casas quiser.',
      en: 'The rook moves in straight lines, as far as it likes.',
    },
    steps: [
      {
        fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
        text: {
          'pt-BR': 'A torre anda pelas colunas e pelas fileiras, sem pular peças. Leve a torre até a casa marcada.',
          en: 'The rook moves along files and ranks, without jumping over pieces. Take the rook to the marked square.',
        },
        goal: { kind: 'reach', from: 'a1', targets: ['a5'] },
        highlights: ['a5'],
      },
      {
        fen: '4k3/8/8/R7/8/8/8/4K3 w - - 0 1',
        text: {
          'pt-BR': 'Agora visite as duas casas marcadas, uma depois da outra: primeiro h5, depois h1.',
          en: 'Now visit both marked squares, one after the other: first h5, then h1.',
        },
        goal: { kind: 'reach', from: 'a5', targets: ['h5', 'h1'] },
        highlights: ['h5', 'h1'],
      },
    ],
  },
  {
    id: 'queen-mate-coach',
    level: 'beginner',
    order: 3,
    title: { 'pt-BR': 'Mate de dama contra o treinador', en: 'Queen mate against the coach' },
    summary: {
      'pt-BR': 'Rei e dama contra rei sozinho: empurre o rei até a borda e dê mate, com o treinador defendendo.',
      en: 'King and queen against a lone king: push the king to the edge and mate it, with the coach defending.',
    },
    steps: [
      {
        fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
        text: {
          'pt-BR':
            'Com rei e dama você sempre consegue dar mate. A ideia: a dama fecha o rei adversário numa caixa cada vez menor, sem dar xeque à toa, e o seu rei vem ajudar.',
          en: 'With king and queen you can always mate. The idea: the queen shuts the enemy king in a smaller and smaller box, without pointless checks, and your king comes to help.',
        },
        goal: { kind: 'read' },
        highlights: ['d1', 'e1'],
        coach: {
          say: {
            'pt-BR': 'Oi, eu sou a Nina! Nesta lição eu fico com o rei preto e vou fugir o quanto puder.',
            en: "Hi, I'm Nina! In this lesson I take the black king and will run as far as I can.",
          },
        },
      },
      {
        fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
        text: {
          'pt-BR':
            'Agora é para valer: dê xeque-mate no meu rei. Cuidado com o afogamento: se o rei não tiver lance e não estiver em xeque, é empate.',
          en: 'Now for real: checkmate my king. Watch out for stalemate: if the king has no move and is not in check, it is a draw.',
        },
        goal: { kind: 'beatCoach', level: 8 },
        coach: {
          say: {
            'pt-BR': 'Vamos lá! Feche a caixa com a dama e traga o seu rei.',
            en: 'Here we go! Close the box with the queen and bring your king.',
          },
          right: {
            'pt-BR': 'Mate! Você levou meu rei até a borda direitinho.',
            en: 'Mate! You drove my king to the edge just right.',
          },
          wrong: {
            'pt-BR': 'Opa, isso seria empate: meu rei ficaria sem lance e sem xeque. Tente outro lance.',
            en: 'Oops, that would be a draw: my king would have no move and no check. Try another move.',
          },
        },
      },
    ],
  },
  {
    id: 'forks',
    level: 'intermediate',
    order: 1,
    title: { 'pt-BR': 'Garfos', en: 'Forks' },
    summary: {
      'pt-BR': 'Uma peça atacando duas de uma vez: o adversário só salva uma.',
      en: 'One piece attacking two at once: your opponent can only save one.',
    },
    steps: [
      {
        fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
        text: {
          'pt-BR':
            'O cavalo é o rei dos garfos. Pule para uma casa que ataque o rei e a torre ao mesmo tempo; depois que o rei sair, capture a torre.',
          en: 'The knight is the king of forks. Jump to a square that attacks the king and the rook at the same time; once the king moves, take the rook.',
        },
        goal: { kind: 'line', lines: [['b5c7', 'e8d7', 'c7a8']] },
      },
      {
        fen: '7k/8/1r6/8/8/8/8/3QK3 w - - 0 1',
        text: {
          'pt-BR': 'A dama também dá garfos, pelas diagonais e pelas linhas. Dê xeque e ataque a torre no mesmo lance, depois capture a torre.',
          en: 'The queen forks too, along diagonals and lines. Give check and attack the rook in the same move, then take the rook.',
        },
        goal: { kind: 'line', lines: [['d1d4', 'h8g8', 'd4b6']] },
      },
    ],
  },
  {
    id: 'smothered-mate',
    level: 'advanced',
    order: 1,
    title: { 'pt-BR': 'Mate sufocado', en: 'Smothered mate' },
    summary: {
      'pt-BR': 'O rei cercado pelas próprias peças, e um cavalo dá o golpe final.',
      en: 'The king boxed in by its own pieces, and a knight lands the final blow.',
    },
    steps: [
      {
        fen: '6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1',
        text: {
          'pt-BR':
            'No mate sufocado o rei não tem para onde ir porque as próprias peças ocupam as casas de fuga. Só o cavalo consegue dar xeque passando por cima delas.',
          en: 'In a smothered mate the king cannot move because its own pieces fill the escape squares. Only a knight can give check over them.',
        },
        goal: { kind: 'mate' },
        highlights: ['g8', 'g7', 'h7'],
      },
      {
        fen: 'r6k/6pp/p6N/8/2Q5/8/5PPP/6K1 w - - 0 1',
        text: {
          'pt-BR':
            'Às vezes é preciso um sacrifício para fechar a última casa. Ofereça a dama numa casa em que só a torre possa capturar, e depois dê o mate com o cavalo.',
          en: 'Sometimes a sacrifice closes the last square. Offer your queen where only the rook can take it, then mate with the knight.',
        },
        goal: { kind: 'line', lines: [['c4g8', 'a8g8', 'h6f7']] },
      },
    ],
  },
]

/** A lesson by id. */
export function findLesson(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id)
}
