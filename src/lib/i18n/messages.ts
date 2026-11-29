/**
 * Interface language. Portuguese (Brazil) is the default; English stays available.
 * Pure data, safe to import from server and client code.
 */
export type Locale = "pt-BR" | "en";
export const DEFAULT_LOCALE: Locale = "pt-BR";

export function parseLocale(value: string | null | undefined): Locale {
  return value === "en" ? "en" : DEFAULT_LOCALE;
}

export interface ModuleText {
  title: string;
  summary: string;
  capabilities: string[];
  dependencies: string[];
  /** What already works behind the scenes, shown above the plan. */
  note?: string;
}

/** Menu titles for every module (including the ones that have their own screens). */
export const TITLES_PT: Record<string, string> = {
  dashboard: "Painel Executivo",
  "product-radar": "Radar de Produtos",
  "cpa-offers": "Ofertas CPA",
  "keyword-intelligence": "Inteligência de Palavras-chave",
  "cpc-intelligence": "Inteligência de CPC",
  "audience-intelligence": "Inteligência de Público",
  "landing-pages": "Páginas de Venda",
  "campaign-manager": "Gerenciador de Campanhas",
  "google-ads": "Google Ads",
  "sales-tracking": "Rastreamento de Vendas",
  "profit-intelligence": "Inteligência de Lucro",
  "ai-agent": "Agente de Marketing com IA",
  approvals: "Centro de Aprovações",
  reports: "Relatórios",
  settings: "Configurações",
};

/** Full text of the module screens that are not live yet. */
export const MODULES_PT: Record<string, ModuleText> = {
  "product-radar": {
    title: TITLES_PT["product-radar"]!,
    summary: "Encontra, pontua (0–100) e ranqueia produtos de afiliados, explicando cada recomendação.",
    capabilities: [
      "Catálogo do ClickBank e da Digistore24 (APIs oficiais ou exportações) e cadastro manual",
      "Nota de potencial comercial com base em demanda, comissão, concorrência, CPC e política de reembolso",
      "Ranking com os motivos de cada nota. Nunca inventamos histórico de vendas",
    ],
    dependencies: ["Conta e chave de API do ClickBank", "Conta e chave de API da Digistore24"],
  },
  "cpa-offers": {
    title: TITLES_PT["cpa-offers"]!,
    summary: "Filtra ofertas pelo modelo de comissão e pela exposição real a reversões.",
    capabilities: [
      "Filtros por CPA, RevShare, híbrido e valor fixo em dólar",
      "Análise de risco de reversão: prazo de reembolso, política de chargeback e condições de pagamento",
      "Disponibilidade por país (Estados Unidos primeiro, depois outros mercados)",
    ],
    dependencies: ["Integrações com as plataformas de afiliados (Fases 2 e 3)"],
  },
  "keyword-intelligence": {
    title: TITLES_PT["keyword-intelligence"]!,
    summary: "Pesquisa de palavras-chave com intenção de compra e negativas, separando estimativas de dados observados.",
    capabilities: [
      "Buscas de cauda longa, avaliações, comparações, alternativas e descontos",
      "Volume, faixa de CPC, concorrência, intenção e tipo de correspondência recomendado",
      "Listas de palavras negativas para tráfego apenas informativo",
    ],
    dependencies: ["Acesso à API do Google Ads (Planejador de Palavras-chave, exige o nível Basic)"],
  },
  "cpc-intelligence": {
    title: TITLES_PT["cpc-intelligence"]!,
    summary: "CPC máximo calculado a partir da economia real da oferta, mais detecção de desperdício.",
    capabilities: [
      "CPC máximo = (comissão × (1 − reembolsos) − margem) × taxa de conversão",
      "Comparação por região, aparelho e horário",
      "Recalculado com dados observados à medida que eles aparecem",
    ],
    dependencies: ["API do Google Ads (já conectada)"],
  },
  "audience-intelligence": {
    title: TITLES_PT["audience-intelligence"]!,
    summary: "Desempenho por local, idade, gênero, aparelho e horário, medido por lucro aprovado.",
    capabilities: [
      "Segmentos ordenados por vendas aprovadas, CPA e lucro líquido, e não por cliques",
      "Segmentos desconhecidos ou com poucos dados continuam visíveis e nunca são excluídos automaticamente",
      "Respeita as limitações de publicidade personalizada para produtos de saúde",
    ],
    dependencies: ["Relatórios da API do Google Ads"],
  },
  "landing-pages": {
    title: TITLES_PT["landing-pages"]!,
    summary: "Páginas pré-venda originais, aceitas pelas regras do Google e prontas para celular, com aviso de afiliado.",
    capabilities: [
      "Conteúdo original, afirmações verificáveis e nenhum depoimento falso",
      "Aviso de afiliado, política de privacidade, termos e contato",
      "Inglês primeiro, preparado para outros idiomas",
    ],
    dependencies: ["Domínio próprio para as páginas publicadas"],
    note: "Já funciona por trás das telas: a página pública (/p/nome) e o botão de oferta com rastreio de cada clique. Falta o editor para criar e publicar páginas por aqui.",
  },
  "campaign-manager": {
    title: TITLES_PT["campaign-manager"]!,
    summary: "Prepara campanhas que são criadas PAUSADAS e só entram no ar depois da sua aprovação.",
    capabilities: [
      "Campanhas, grupos de anúncios, anúncios responsivos de pesquisa, palavras-chave e negativas",
      "Segmentação por local e idioma",
    ],
    dependencies: ["API do Google Ads (já conectada)"],
  },
  "google-ads": {
    title: TITLES_PT["google-ads"]!,
    summary: "Conexão oficial com a API do Google Ads: login por conta de serviço, leitura diária de resultados e tratamento de erros.",
    capabilities: [
      "Conexão e teste em Configurações → Google Ads (já funciona)",
      "Gasto, cliques e impressões diários no Painel Executivo (já funciona)",
      "Criação e gestão de campanhas, sempre pelo Centro de Aprovações (em breve)",
    ],
    dependencies: [],
    note: "A conexão com o Google Ads está ativa. Ela é configurada e testada em Configurações → Google Ads.",
  },
  "sales-tracking": {
    title: TITLES_PT["sales-tracking"]!,
    summary: "IDs de clique, GCLID, UTMs e notificações de venda, sem duplicidade em todo o ciclo da venda.",
    capabilities: [
      "Visita → clique na oferta → pendente → aprovada, reembolsada ou chargeback",
      "Clique de saída nunca é contado como venda",
      "Envio de conversões offline ao Google Ads",
    ],
    dependencies: ["Notificações (postback) configuradas nas plataformas"],
    note: "Já funciona por trás das telas: vendas, reembolsos e chargebacks do ClickBank chegam sozinhos, e cada clique na página de venda é registrado. Falta a tela dedicada.",
  },
  "profit-intelligence": {
    title: TITLES_PT["profit-intelligence"]!,
    summary: "Lucro confirmado por produto, plataforma, campanha, palavra-chave, país e aparelho.",
    capabilities: [
      "Receita pendente, aprovada e revertida, sempre separadas",
      "Valores originais em dólar, com visão em reais pela cotação do dia",
    ],
    dependencies: ["Dados do rastreamento de vendas"],
    note: "O resumo de lucro já aparece no Painel Executivo.",
  },
  "ai-agent": {
    title: TITLES_PT["ai-agent"]!,
    summary: "Rotinas diárias e semanais que geram recomendações com evidências.",
    capabilities: ["Toda recomendação cita métricas reais", "Registro das decisões de cada execução"],
    dependencies: ["Chave de API de um modelo de IA"],
  },
  reports: {
    title: TITLES_PT.reports!,
    summary: "Relatórios diários e semanais gerados a partir dos seus dados.",
    capabilities: ["Relatório diário", "Comparação semanal e oportunidades de expansão"],
    dependencies: [],
  },
};

export interface Ui {
  menu: string;
  openMenu: string;
  closeMenu: string;
  mainNav: string;
  phaseShort: string;
  signOut: string;
  toLight: string;
  toDark: string;
  usdBase: string;
  language: string;
  roles: Record<string, string>;
  statusPlanned: string; // {n}
  statusPartial: string; // {n}
  whatPlanned: string;
  whatPartial: string;
  alreadyWorks: string;
  depsTitle: string;
  none: string;
  depsFoot: string;
  placeholderPlanned: string; // {n}
  placeholderPartial: string; // {n}
  notFound: string;
}

export const UI: Record<Locale, Ui> = {
  en: {
    menu: "Menu",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    mainNav: "Main",
    phaseShort: "P",
    signOut: "Sign out",
    toLight: "Switch to light theme",
    toDark: "Switch to dark theme",
    usdBase: "USD base",
    language: "Language",
    roles: { viewer: "Viewer", analyst: "Analyst", admin: "Admin", owner: "Owner" },
    statusPlanned: "Scheduled · Phase {n}",
    statusPartial: "In progress · Phase {n}",
    whatPlanned: "What this module will do",
    whatPartial: "What this module does and will do",
    alreadyWorks: "Already working",
    depsTitle: "External access needed",
    none: "None.",
    depsFoot: "Requested only when this phase starts.",
    placeholderPlanned:
      "The data tables for this module already exist in the database. The screen activates when Phase {n} is delivered and tested. No illustrative or invented numbers are shown before that.",
    placeholderPartial: "Part of this module already works behind the scenes (see the note above). The dedicated screen arrives with Phase {n}.",
    notFound: "Not found",
  },
  "pt-BR": {
    menu: "Menu",
    openMenu: "Abrir menu",
    closeMenu: "Fechar menu",
    mainNav: "Principal",
    phaseShort: "F",
    signOut: "Sair",
    toLight: "Mudar para o tema claro",
    toDark: "Mudar para o tema escuro",
    usdBase: "Base em USD",
    language: "Idioma",
    roles: { viewer: "Leitor", analyst: "Analista", admin: "Administrador", owner: "Dono" },
    statusPlanned: "Previsto · Fase {n}",
    statusPartial: "Em andamento · Fase {n}",
    whatPlanned: "O que este módulo vai fazer",
    whatPartial: "O que este módulo faz e vai fazer",
    alreadyWorks: "Já funciona",
    depsTitle: "Acessos externos necessários",
    none: "Nenhum.",
    depsFoot: "Pedidos somente quando esta fase começar.",
    placeholderPlanned:
      "As tabelas de dados deste módulo já existem no banco. A tela é ativada quando a Fase {n} for entregue e testada. Nenhum número ilustrativo ou inventado é mostrado antes disso.",
    placeholderPartial: "Parte deste módulo já funciona por trás das telas (veja a nota acima). A tela dedicada chega com a Fase {n}.",
    notFound: "Não encontrado",
  },
};

export const fill = (template: string, n: number) => template.replace("{n}", String(n));
