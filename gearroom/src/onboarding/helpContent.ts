/** Single source of the Help answers, tutorial cards and welcome texts. Plain strings, no React. */

export interface Ctx {
  role: 'admin' | 'member';
  isMobile: boolean;
  /** The 3D view (EXPLORE tab) is available. */
  hasExplore: boolean;
}

export interface HelpSection {
  id: string;
  group: 'daily' | 'setup';
  title: string;
  adminOnly: boolean;
  steps: string[];
}

export type CardId = 'checkout' | 'return' | 'build' | 'add' | 'start';

export interface TutorialCard {
  id: CardId;
  title: string;
  body: string;
  /** Base path without variant, e.g. `/tutorial/checkout` (`-desktop.webp` / `-mobile.webp` is appended by the view). */
  image: string | null;
  imageAlt: string;
}

export const HELP_ABOUT =
  'Gear Room to wspólny magazyn sprzętu Twojej ekipy. Widzisz w nim, co leży na półce, kto co pobrał i gdzie to wraca. Każde pobranie i zwrot od razu widzą wszyscy w zespole.';

export const WELCOME = {
  title: 'Witaj w Gear Room',
  lead: 'To wspólny magazyn sprzętu Twojej ekipy, odwzorowany w 3D.',
  points: [
    'Widzisz, co leży na półce, a co jest w terenie.',
    'Pobierasz i zwracasz sprzęt jednym kliknięciem, a zespół widzi to na żywo.',
    'Urządzasz magazyn tak, jak wygląda naprawdę.',
  ],
  primary: 'Pokaż samouczek · 1 min',
  secondary: 'Przejdź do magazynu',
  hint: 'Samouczek i opisy znajdziesz też później: avatar → Pomoc.',
};

const NO_3D = 'Widok 3D jest niedostępny na tym urządzeniu.';

export function helpSections(ctx: Ctx): HelpSection[] {
  const where = ctx.hasExplore ? 'na półce w EXPLORE albo wiersz w LISTA' : 'wiersz w LISTA';
  const sections: HelpSection[] = [
    {
      id: 'checkout',
      group: 'daily',
      title: 'Jak pobrać sprzęt?',
      adminOnly: false,
      steps: [
        `Kliknij sprzęt ${where}.`,
        'W karcie wybierz Pobierz.',
        'Opcjonalnie dopisz notatkę, np. na jaki plan.',
        'Potwierdź pobranie.',
      ],
    },
    {
      id: 'return',
      group: 'daily',
      title: 'Jak zwrócić sprzęt?',
      adminOnly: false,
      steps: [
        'Otwórz swój pobrany sprzęt, np. z LISTA.',
        'W karcie wybierz Zwróć.',
        'Sprzęt wraca na swoje miejsce na półce.',
      ],
    },
    {
      id: 'view-3d',
      group: 'daily',
      title: 'Jak poruszać się po widoku 3D?',
      adminOnly: false,
      steps: ctx.hasExplore
        ? [
            'Obracaj widok przyciskami Obróć widok w lewo i Obróć widok w prawo albo przeciągnij myszą lub palcem.',
            'Przybliżaj i oddalaj przyciskami Przybliż i Oddal albo kółkiem myszy lub gestem szczypania.',
            'Kliknij półkę lub sprzęt, żeby zobaczyć szczegóły.',
          ]
        : [NO_3D, 'Cały sprzęt znajdziesz w zakładce LISTA.'],
    },
    {
      id: 'who-has',
      group: 'daily',
      title: 'Kto ma jaki sprzęt?',
      adminOnly: false,
      steps: ['Otwórz zakładkę ZESPÓŁ.', 'Przy każdej osobie widać sprzęt, który ma pobrany.'],
    },
    {
      id: 'add-gear',
      group: 'setup',
      title: 'Jak dodać sprzęt?',
      adminOnly: true,
      steps: ctx.hasExplore
        ? [
            'Kliknij wolne miejsce na półce.',
            'Wybierz Dodaj sprzęt tutaj.',
            'Wpisz nazwę i kategorię.',
            'Możesz też w LISTA kliknąć + DODAJ SPRZĘT i wybrać wolne miejsce w formularzu.',
          ]
        : ['W LISTA kliknij + DODAJ SPRZĘT.', 'Wpisz nazwę i kategorię.', 'Wybierz wolne miejsce.'],
    },
    {
      id: 'build',
      group: 'setup',
      title: 'Jak urządzić magazyn (Tryb budowy)?',
      adminOnly: true,
      steps: ctx.hasExplore
        ? [
            'Tryb budowy działa tylko na komputerze.',
            'W EXPLORE włącz Tryb budowy.',
            'Dodawaj i przesuwaj moduły półek.',
            'Zapisz układ przyciskiem Zapisz układ.',
          ]
        : [`${NO_3D} Tryb budowy wymaga widoku 3D i działa tylko na komputerze.`],
    },
    {
      id: 'invite',
      group: 'setup',
      title: 'Jak zaprosić ludzi?',
      adminOnly: true,
      steps: [
        'Otwórz zakładkę ZESPÓŁ.',
        'Wybierz + Zaproś osobę i wyślij zaproszenie e-mailem albo utwórz Link do dołączenia (Utwórz link).',
      ],
    },
  ];
  return ctx.role === 'admin' ? sections : sections.filter((s) => !s.adminOnly);
}

export function tutorialCards(ctx: Ctx): TutorialCard[] {
  const admin = ctx.role === 'admin';
  const cards: TutorialCard[] = [
    {
      id: 'checkout',
      title: 'Pobierz sprzęt',
      body: ctx.hasExplore
        ? 'Kliknij sprzęt na półce lub na liście, potem Pobierz. Możesz dopisać notatkę, np. na jaki plan.'
        : 'Kliknij sprzęt w LISTA, potem Pobierz. Możesz dopisać notatkę, np. na jaki plan.',
      image: '/tutorial/checkout',
      imageAlt: 'Karta sprzętu z przyciskiem Pobierz',
    },
    {
      id: 'return',
      title: 'Zwróć sprzęt',
      body: 'Otwórz swój pobrany sprzęt i wybierz Zwróć. Wraca na swoje miejsce na półce.',
      image: '/tutorial/return',
      imageAlt: 'Karta pobranego sprzętu z przyciskiem Zwróć',
    },
  ];
  if (admin && ctx.hasExplore) {
    cards.push({
      id: 'build',
      title: 'Urządź magazyn',
      body:
        'W EXPLORE włącz Tryb budowy. Dodawaj i przesuwaj półki, potem Zapisz układ.' +
        (ctx.isMobile ? ' Tryb budowy działa na komputerze.' : ''),
      image: '/tutorial/build',
      imageAlt: 'Widok magazynu w Trybie budowy z przyciskiem Zapisz układ',
    });
  }
  if (admin) {
    cards.push({
      id: 'add',
      title: 'Dodaj sprzęt',
      body: ctx.hasExplore
        ? 'Kliknij wolne miejsce na półce i wybierz Dodaj sprzęt tutaj. Wpisz nazwę i kategorię.'
        : 'W LISTA kliknij + DODAJ SPRZĘT, wpisz nazwę i kategorię i wybierz wolne miejsce.',
      image: '/tutorial/add',
      imageAlt: 'Karta półki z wolnym miejscem i przyciskiem Dodaj sprzęt tutaj',
    });
  }
  cards.push({
    id: 'start',
    title: 'Zacznij tutaj',
    body: 'Za chwilę podświetlimy miejsce, od którego warto zacząć.',
    image: null,
    imageAlt: '',
  });
  return cards;
}
