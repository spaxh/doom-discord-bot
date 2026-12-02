// User-facing strings. The bot answers in the language of each Discord user:
// Portuguese (pt-BR) for Portuguese clients, English for everyone else.
//
// To add a language, add a block to STRINGS and map it in langOf().

export const DEFAULT_LANG = 'en';

const STRINGS = {
  en: {
    'cmd.doom': 'Play Doom running natively inside the bot',
    'cmd.play': 'Start a new game',
    'cmd.play.game': 'IWAD to use',
    'cmd.play.skill': 'Skip the menu and start right away on the chosen map',
    'cmd.play.map': 'E.g. E1M1 (Doom 1) or MAP01 (Doom II)',
    'cmd.play.public': 'Let anyone in the channel control the game',
    'cmd.type': 'Type text into the game (cheats like iddqd, idkfa...)',
    'cmd.type.text': 'Text to type',
    'cmd.quit': 'End your game',
    'cmd.help': 'Show how to play',

    help: [
      '**How to play**',
      '• `/doom play` opens the title screen. Use **🆗 Enter**, **📋 Menu** and the arrows to navigate.',
      '• `/doom play skill:3 map:E1M1` starts right away on that map.',
      '• Each button holds the key for a moment and the bot replies with a GIF of what happened.',
      '• The **pace** selector changes how long each action lasts.',
      '• `/doom type text:iddqd` types cheats or save names.',
      '• Save/load works from the game menu; saves are kept per player.',
      '• `public:true` lets anyone in the channel control the game.',
    ].join('\n'),
    noSession: "You don't have an open game.",
    busy: '⏳ The game is still processing, try again.',
    busyAfter: '⏳ The game was busy, try again.',
    noIwads: '⚠️ No IWAD is installed on this bot.',
    iwadMissing: 'IWAD `{file}` is not available.',
    invalidMap: 'Invalid map: `{text}`. Examples: E1M1, MAP01.',
    skillNote: 'Skill: {skill}',
    titleNote: 'Use 🆗 **Enter** to open the menu and start a new game.',
    onlyOwner: '🎮 Only <@{owner}> controls this game. Use `/doom play` to start your own.',
    ended: '⏹️ Game over. Use `/doom play` to start another one.',
    endedShort: '⏹️ Game ended.',
    sessionLimit: '⚠️ Limit of {max} simultaneous games reached. Try again later.',
    engineExited: '⏹️ The game has ended.',
    genericError: '💥 Something went wrong while running the game.',
    publicGame: 'public game',
    privateGame: 'private game',
    weaponPlaceholder: '🔧 Switch weapon',

    'pace.short': 'Pace: short (½×)',
    'pace.normal': 'Pace: normal (1×)',
    'pace.long': 'Pace: long (2×)',
    'pace.very_long': 'Pace: very long (4×)',

    'action.turn_l': 'Turn',
    'action.fwd': 'Forward',
    'action.turn_r': 'Turn',
    'action.fire': 'Fire',
    'action.use': 'Use',
    'action.strafe_l': 'Strafe',
    'action.back': 'Back',
    'action.strafe_r': 'Strafe',
    'action.run': 'Run',
    'action.fire_fwd': 'Charge',
    'action.enter': 'Enter',
    'action.esc': 'Menu',
    'action.yes': 'Yes (Y)',
    'action.map': 'Map',
    'action.wait': 'Wait',

    'weapon.1': '1 · Fist / Chainsaw',
    'weapon.2': '2 · Pistol',
    'weapon.3': '3 · Shotgun',
    'weapon.4': '4 · Chaingun',
    'weapon.5': '5 · Rocket launcher',
    'weapon.6': '6 · Plasma rifle',
    'weapon.7': '7 · BFG',
  },

  'pt-BR': {
    'cmd.doom': 'Jogue Doom rodando nativamente no bot',
    'cmd.play': 'Começa uma nova partida',
    'cmd.play.game': 'IWAD a usar',
    'cmd.play.skill': 'Pula o menu e começa direto na fase escolhida',
    'cmd.play.map': 'Ex.: E1M1 (Doom 1) ou MAP01 (Doom II)',
    'cmd.play.public': 'Qualquer pessoa do canal pode controlar',
    'cmd.type': 'Digita um texto no jogo (cheats como iddqd, idkfa...)',
    'cmd.type.text': 'Texto a digitar',
    'cmd.quit': 'Encerra a sua partida',
    'cmd.help': 'Mostra como jogar',

    help: [
      '**Como jogar**',
      '• `/doom jogar` abre a tela título. Use **🆗 Enter**, **📋 Menu** e as setas para navegar.',
      '• `/doom jogar dificuldade:3 fase:E1M1` começa direto na fase.',
      '• Cada botão segura a tecla por um instante e o bot responde com um GIF do que aconteceu.',
      '• O seletor de **ritmo** muda quanto tempo cada ação dura.',
      '• `/doom digitar texto:iddqd` digita cheats ou nomes de save.',
      '• Salvar/carregar funciona pelo menu do jogo; os saves ficam guardados por jogador.',
      '• `publico:true` deixa qualquer pessoa do canal controlar a partida.',
    ].join('\n'),
    noSession: 'Você não tem nenhuma partida aberta.',
    busy: '⏳ O jogo ainda está processando, tente de novo.',
    busyAfter: '⏳ O jogo estava ocupado, tente de novo.',
    noIwads: '⚠️ Nenhum IWAD está instalado neste bot.',
    iwadMissing: 'IWAD `{file}` não está disponível.',
    invalidMap: 'Fase inválida: `{text}`. Exemplos: E1M1, MAP01.',
    skillNote: 'Dificuldade: {skill}',
    titleNote: 'Use 🆗 **Enter** para abrir o menu e começar um novo jogo.',
    onlyOwner: '🎮 Só <@{owner}> controla esta partida. Use `/doom jogar` para começar a sua.',
    ended: '⏹️ Partida encerrada. Use `/doom jogar` para começar outra.',
    endedShort: '⏹️ Partida encerrada.',
    sessionLimit: '⚠️ Limite de {max} partidas simultâneas atingido. Tente de novo mais tarde.',
    engineExited: '⏹️ O jogo foi encerrado.',
    genericError: '💥 Algo deu errado ao rodar o jogo.',
    publicGame: 'partida pública',
    privateGame: 'partida privada',
    weaponPlaceholder: '🔧 Trocar de arma',

    'pace.short': 'Ritmo: curto (½×)',
    'pace.normal': 'Ritmo: normal (1×)',
    'pace.long': 'Ritmo: longo (2×)',
    'pace.very_long': 'Ritmo: muito longo (4×)',

    'action.turn_l': 'Girar',
    'action.fwd': 'Frente',
    'action.turn_r': 'Girar',
    'action.fire': 'Atirar',
    'action.use': 'Usar',
    'action.strafe_l': 'Lateral',
    'action.back': 'Trás',
    'action.strafe_r': 'Lateral',
    'action.run': 'Correr',
    'action.fire_fwd': 'Avançar atirando',
    'action.enter': 'Enter',
    'action.esc': 'Menu',
    'action.yes': 'Sim (Y)',
    'action.map': 'Mapa',
    'action.wait': 'Esperar',

    'weapon.1': '1 · Punho / Motosserra',
    'weapon.2': '2 · Pistola',
    'weapon.3': '3 · Escopeta',
    'weapon.4': '4 · Metralhadora',
    'weapon.5': '5 · Lança-mísseis',
    'weapon.6': '6 · Arma de plasma',
    'weapon.7': '7 · BFG',
  },
};

/** Maps a Discord locale (e.g. "pt-BR", "en-US") to one of our languages. */
export function langOf(locale) {
  if (typeof locale === 'string' && locale.toLowerCase().startsWith('pt')) return 'pt-BR';
  return DEFAULT_LANG;
}

/** Translates `key` for a Discord locale, filling in {placeholders}. */
export function t(locale, key, vars = {}) {
  const lang = langOf(locale);
  const text = STRINGS[lang][key] ?? STRINGS[DEFAULT_LANG][key];
  if (text === undefined) throw new Error(`missing translation: ${key}`);
  return text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

/** Translations of `key` for every non-default language, for Discord's *Localizations fields. */
export function localizations(key) {
  const out = {};
  for (const lang of Object.keys(STRINGS)) {
    if (lang !== DEFAULT_LANG && STRINGS[lang][key]) out[lang] = STRINGS[lang][key];
  }
  return out;
}

/** Every key, per language (used by the tests to catch missing translations). */
export function translationKeys() {
  return Object.fromEntries(Object.entries(STRINGS).map(([lang, s]) => [lang, Object.keys(s)]));
}
