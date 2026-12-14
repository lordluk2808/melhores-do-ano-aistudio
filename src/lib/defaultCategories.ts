export interface DefaultCategorySeed {
  title: string;
  description: string;
  display_order: number;
}

export const DEFAULT_CATEGORIES: DefaultCategorySeed[] = [
  {
    title: 'Sommelier de Boleto',
    description: 'Quem mais reclamou de gastos no ano',
    display_order: 1,
  },
  {
    title: "Rei/Rainha do 'Tô Chegando'",
    description: 'Quem mais se atrasou para os compromissos',
    display_order: 2,
  },
  {
    title: 'Fiscal de Vida Alheia',
    description: 'Quem sabe de todas as fofocas antes de todo mundo',
    display_order: 3,
  },
  {
    title: 'Chef de Micro-ondas',
    description: 'Quem passou longe do fogão o ano inteiro',
    display_order: 4,
  },
  {
    title: 'Mestre do Áudio de 5 Minutos',
    description: 'Quem manda podcasts no grupo da família',
    display_order: 5,
  },
  {
    title: 'Dorminhoco Oficial',
    description: 'Quem dormiu no sofá em plena reunião de família',
    display_order: 6,
  },
  {
    title: 'Especialista em Memes',
    description: 'Quem só se comunica por figurinhas no WhatsApp',
    display_order: 7,
  },
  {
    title: 'Drama Queen / Rei do Drama',
    description: 'Quem transformou qualquer resfriado em novela mexicana',
    display_order: 8,
  },
  {
    title: 'O Sumido(a)',
    description: 'Quem só aparece no Natal para comer pavê',
    display_order: 9,
  },
  {
    title: 'Patrimônio Histórico da Família',
    description: 'Quem contou as mesmas histórias antigas o ano todo',
    display_order: 10,
  },
];
