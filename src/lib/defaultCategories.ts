import type { Category } from '../types';

export type CategoryPackId = 'meme' | 'recognition';

export interface DefaultCategorySeed {
  title: string;
  description: string;
  display_order: number;
}

export interface CategoryPack {
  id: CategoryPackId;
  name: string;
  shortName: string;
  subtitle: string;
  categories: DefaultCategorySeed[];
}

export const PREVIOUS_DEFAULT_TITLES: Record<string, string> = {
  'Drama Queen / Rei do Drama': 'Rei/Rainha do Drama',
  'O Sumido(a)': 'Príncipe/Princesa do Sumiço',
};

export const PREVIOUS_DEFAULT_DESCRIPTIONS: Record<string, string> = {
  'Sommelier de Boleto': 'Quem mais reclamou de gastos no ano',
  'Fiscal de Vida Alheia': 'Quem sabe de todas as fofocas antes de todo mundo',
  'Mestre do Áudio de 5 Minutos': 'Quem manda podcasts no grupo da família',
  'Dorminhoco Oficial': 'Quem dormiu no sofá em plena reunião de família',
  'O Sumido(a)': 'Quem só aparece no Natal para comer pavê',
  'Patrimônio Histórico da Família': 'Quem contou as mesmas histórias antigas o ano todo',
};

export const MEME_CATEGORIES: DefaultCategorySeed[] = [
  {
    title: 'Sommelier de Boleto',
    description: 'Quem mais reclamou de dinheiro no ano',
    display_order: 1,
  },
  {
    title: "Rei/Rainha do 'Tô Chegando'",
    description: 'Quem mais se atrasou para os compromissos',
    display_order: 2,
  },
  {
    title: 'Fiscal de Vida Alheia',
    description: 'Quem mais fez e contou fofocas',
    display_order: 3,
  },
  {
    title: 'Chef de Micro-ondas',
    description: 'Quem passou longe do fogão o ano inteiro',
    display_order: 4,
  },
  {
    title: 'Mestre do Áudio de 5 Minutos',
    description: 'Quem manda os maiores audios no grupo da família',
    display_order: 5,
  },
  {
    title: 'Dorminhoco Oficial',
    description: 'Quem mais dormiu no sofá em plena reunião de família',
    display_order: 6,
  },
  {
    title: 'Especialista em Memes',
    description: 'Quem só se comunica por figurinhas no WhatsApp',
    display_order: 7,
  },
  {
    title: 'Rei/Rainha do Drama',
    description: 'Quem transformou qualquer resfriado em novela mexicana',
    display_order: 8,
  },
  {
    title: 'Príncipe/Princesa do Sumiço',
    description: 'Quem não responde nunca o Whatsapp',
    display_order: 9,
  },
  {
    title: 'Patrimônio Histórico da Família',
    description: 'Quem contou as melhores histórias da família',
    display_order: 10,
  },
];

export const RECOGNITION_CATEGORIES: DefaultCategorySeed[] = [
  {
    title: 'O Mais Legal',
    description: 'Quem conquista todo mundo com simpatia, leveza e alto-astral',
    display_order: 1,
  },
  {
    title: 'Melhor Cozinheiro(a)',
    description: 'Quem assina os melhores pratos, receitas e quitutes da família',
    display_order: 2,
  },
  {
    title: 'Alma da Festa',
    description: 'Quem anima qualquer encontro e não deixa o astral cair',
    display_order: 3,
  },
  {
    title: 'Coração de Ouro',
    description: 'Quem está sempre pronto para ajudar, acolher e cuidar de todos',
    display_order: 4,
  },
  {
    title: 'O Mais Engraçado(a)',
    description: 'Quem garante as melhores risadas em todo encontro de família',
    display_order: 5,
  },
  {
    title: 'Conselheiro(a) Oficial',
    description: 'Quem tem sempre a palavra certa e a melhor sabedoria',
    display_order: 6,
  },
  {
    title: 'O Mais Elegante',
    description: 'Quem chega sempre impecável e cheio de estilo nas reuniões',
    display_order: 7,
  },
  {
    title: 'Anfitrião(ã) Nota 10',
    description: 'Quem recebe todo mundo com o maior carinho e mesa farta',
    display_order: 8,
  },
  {
    title: 'O Mais Parceiro(a)',
    description: 'Quem topa qualquer programa e está presente em todos os momentos',
    display_order: 9,
  },
  {
    title: 'Orgulho da Família',
    description: 'Quem brilhou e inspirou todo mundo com suas conquistas no ano',
    display_order: 10,
  },
];

export const CATEGORY_PACKS: Record<CategoryPackId, CategoryPack> = {
  meme: {
    id: 'meme',
    name: 'Categorias Meme (Brincadeira)',
    shortName: 'Meme & Humor',
    subtitle: '10 categorias bem-humoradas e descontraídas para dar boas risadas em família.',
    categories: MEME_CATEGORIES,
  },
  recognition: {
    id: 'recognition',
    name: 'Reconhecimentos Especiais',
    shortName: 'Reconhecimentos',
    subtitle: '10 premiações de carinho, talento e admiração como O Mais Legal e Melhor Cozinheiro(a).',
    categories: RECOGNITION_CATEGORIES,
  },
};

// Alias mantido para compatibilidade com importações existentes
export const DEFAULT_CATEGORIES = MEME_CATEGORIES;

const memeTitleSet = new Set(MEME_CATEGORIES.map((c) => c.title));
const recognitionTitleSet = new Set(RECOGNITION_CATEGORIES.map((c) => c.title));

export function getCategoryOriginLabel(title: string): 'Meme' | 'Reconhecimento' | null {
  if (memeTitleSet.has(title)) return 'Meme';
  if (recognitionTitleSet.has(title)) return 'Reconhecimento';
  return null;
}

export function detectActiveCategoryPack(categories: Category[]): CategoryPackId | 'mixed' | null {
  if (categories.length === 0) return null;
  let hasMeme = false;
  let hasRecognition = false;
  for (const cat of categories) {
    if (memeTitleSet.has(cat.title)) hasMeme = true;
    else if (recognitionTitleSet.has(cat.title)) hasRecognition = true;
  }
  if (hasMeme && hasRecognition) return 'mixed';
  if (hasMeme) return 'meme';
  if (hasRecognition) return 'recognition';
  return 'mixed';
}
