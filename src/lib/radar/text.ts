import type { Locale } from "@/lib/i18n/messages";

export interface RadarText {
  title: string; subtitle: string; listTitle: string; addTitle: string; empty: string; emptyHint: string;
  fName: string; fPlatform: string; fCountry: string; hCountry: string; fNiche: string; fCommission: string; hCommission: string;
  fGravity: string; hGravity: string; fSearches: string; hSearches: string; fCpc: string; hCpc: string; fTrend: string; hTrend: string;
  other: string; save: string; archive: string;
  stages: Record<string, string>; hype: string; score: string; noScore: string; maxCpc: string; marketCpc: string; searchesMonth: string;
  risk: string; riskHint: string; missing: string; assumptions: string; manualNote: string; allStages: string; filter: string;
}

const PT: RadarText = {
  title: "Radar de Produtos",
  subtitle: "Cadastre ofertas, veja a curva de interesse e a nota de potencial. Números em dólar (US$).",
  listTitle: "Produtos no radar", addTitle: "Adicionar produto",
  empty: "Nenhum produto ainda", emptyHint: "Cadastre o primeiro produto ao lado. Quanto mais dados (buscas, CPC, curva), mais confiável a nota.",
  fName: "Nome do produto", fPlatform: "Plataforma", fCountry: "País", hCountry: "2 letras, ex.: US", fNiche: "Nicho",
  fCommission: "Comissão por venda (US$)", hCommission: "Veja na página do afiliado", fGravity: "Gravity (ClickBank)", hGravity: "Opcional",
  fSearches: "Buscas por mês", hSearches: "Do Planejador de Palavras do Google", fCpc: "CPC médio (US$)", hCpc: "Preço do clique no Google",
  fTrend: "Curva de interesse (do mais antigo ao mais novo)", hTrend: "Números separados por vírgula, de preferência 12 meses (Google Trends)",
  other: "Outra", save: "Salvar no radar", archive: "Remover",
  stages: { forming: "Formando", booming: "Bombando", closing: "Fechando", over: "Passou", stable: "Estável", unknown: "Sem curva" },
  hype: "Hype", score: "Nota", noScore: "Faltam dados para a nota", maxCpc: "CPC máximo pagável", marketCpc: "CPC de mercado", searchesMonth: "buscas/mês",
  risk: "Atenção", riskHint: "Nicho com risco de reprovação no Google Ads ou de promessas proibidas.",
  missing: "Faltando", assumptions: "Premissas: conversão 1,5%, reversão 15%, margem 30% da comissão.",
  manualNote: "Dados digitados por você. Quando a API do Google estiver liberada, buscas e CPC entram sozinhos.",
  allStages: "Todos", filter: "Estágio",
};

const EN: RadarText = {
  title: "Product Radar",
  subtitle: "Add offers, see the interest curve and the potential score. Amounts in US dollars.",
  listTitle: "Products on the radar", addTitle: "Add product",
  empty: "No products yet", emptyHint: "Add the first product. The more data (searches, CPC, trend), the more reliable the score.",
  fName: "Product name", fPlatform: "Platform", fCountry: "Country", hCountry: "2 letters, e.g. US", fNiche: "Niche",
  fCommission: "Commission per sale (US$)", hCommission: "See the affiliate page", fGravity: "Gravity (ClickBank)", hGravity: "Optional",
  fSearches: "Searches per month", hSearches: "From Google Keyword Planner", fCpc: "Average CPC (US$)", hCpc: "Price per click on Google",
  fTrend: "Interest curve (oldest to newest)", hTrend: "Comma-separated numbers, ideally 12 months (Google Trends)",
  other: "Other", save: "Save to radar", archive: "Remove",
  stages: { forming: "Forming", booming: "Booming", closing: "Closing", over: "Over", stable: "Stable", unknown: "No trend" },
  hype: "Hype", score: "Score", noScore: "Not enough data for a score", maxCpc: "Max affordable CPC", marketCpc: "Market CPC", searchesMonth: "searches/mo",
  risk: "Caution", riskHint: "Niche that often gets rejected by Google Ads or involves prohibited claims.",
  missing: "Missing", assumptions: "Assumptions: 1.5% conversion, 15% reversal, margin 30% of commission.",
  manualNote: "Data typed by you. Once the Google API is approved, searches and CPC will fill in automatically.",
  allStages: "All", filter: "Stage",
};

export const radarText = (l: Locale): RadarText => (l === "en" ? EN : PT);
