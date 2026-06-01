import type { Citation } from "@/lib/medical/schema";

export interface SampleDoc {
  id: string;
  conditionKeys: string[];
  title: string;
  publisher: string;
  url: string;
  publishedAt: string;
  snippet: string;
}

export const SAMPLE_DOCS: SampleDoc[] = [
  {
    id: "doc_cdc_diabetes_db516",
    conditionKeys: ["type_2_diabetes"],
    title:
      "Prevalence of Total, Diagnosed, and Undiagnosed Diabetes in Adults: United States, August 2021-August 2023",
    publisher: "CDC National Center for Health Statistics",
    url: "https://www.cdc.gov/nchs/data/databriefs/db516.pdf",
    publishedAt: "2024-11",
    snippet:
      "NCHS Data Brief No. 516 reports recent U.S. adult diabetes prevalence and distinguishes total, diagnosed, and undiagnosed diabetes.",
  },
  {
    id: "doc_nhlbi_heart_disease_living_well",
    conditionKeys: ["heart_failure"],
    title: "Your Guide to Living Well With Heart Disease",
    publisher: "NHLBI",
    url: "https://www.nhlbi.nih.gov/sites/default/files/publications/06-5716.pdf",
    publishedAt: "2006",
    snippet:
      "NHLBI patient booklet covering heart disease risk factors, lifestyle, medications, procedures, and long-term management context.",
  },
  {
    id: "doc_acs_nsclc_treatment",
    conditionKeys: ["non_small_cell_lung_cancer"],
    title: "Treating Non-small Cell Lung Cancer",
    publisher: "American Cancer Society",
    url: "https://www.cancer.org/content/dam/CRC/PDF/Public/8706.00.pdf",
    publishedAt: "2024",
    snippet:
      "American Cancer Society treatment guide covering surgery, radiation, chemotherapy, targeted therapy, angiogenesis inhibitors, and immunotherapy.",
  },
  {
    id: "doc_nia_alzheimers_fact_sheet",
    conditionKeys: ["alzheimers_disease"],
    title: "Alzheimer's Disease Fact Sheet",
    publisher: "National Institute on Aging",
    url: "https://order.nia.nih.gov/sites/default/files/2024-07/nia-alzheimers-fact-sheet.pdf",
    publishedAt: "2024-07",
    snippet:
      "NIA fact sheet covering Alzheimer's disease definition, causes, symptoms, diagnosis, and available treatment context.",
  },
  {
    id: "doc_nhlbi_copd_quick_guide",
    conditionKeys: ["copd"],
    title: "A Quick Guide on COPD",
    publisher: "NHLBI",
    url: "https://www.nhlbi.nih.gov/sites/default/files/publications/A-QuickGuide-on-COPD-2022_0.pdf",
    publishedAt: "2022",
    snippet:
      "NHLBI short guide covering COPD symptoms, diagnosis, treatment, management, and patient education basics.",
  },
];

export function citationFromDoc(doc: SampleDoc, retrievedAt: string): Citation {
  return {
    id: doc.id,
    title: doc.title,
    publisher: doc.publisher,
    sourceType: "sample_pdf",
    url: doc.url,
    publishedAt: doc.publishedAt,
    retrievedAt,
    reliability: "authoritative",
    snippet: doc.snippet,
  };
}
