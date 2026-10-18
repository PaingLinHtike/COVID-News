import type { IconName } from '@/components/app-icon';
import type { ThumbVariant } from '@/components/news-artwork';

export type Category = {
  title: string;
  description: string;
  icon: IconName;
  colors: [string, string];
  filters: string[];
  artwork: ThumbVariant;
  headline: string;
  source: string;
  date: string;
  minutes: number;
  latest: string[];
};

export const categories: Record<string, Category> = {
  vaccines: {
    title: 'Vaccines', description: 'Boosters, rollout updates and safety information', icon: 'syringe',
    colors: ['#142D4E', '#1D4ED8'],
    filters: ['All', 'Boosters', 'Eligibility', 'Safety'], artwork: 'vaccine',
    headline: 'New booster rollout begins as health agencies report easing variant activity',
    source: 'Meridian Health', date: 'Oct 17, 2026', minutes: 5,
    latest: ['Autumn booster appointments open for adults over 60', 'How to check your booster eligibility', 'What to expect after an updated vaccine', 'Community clinics expand vaccination access'],
  },
  variants: {
    title: 'Variants', description: 'Surveillance, sublineages and what they mean for you', icon: 'virus',
    colors: ['#0D2039', '#0F5960'],
    filters: ['All', 'Surveillance', 'Sublineages', 'Symptoms'], artwork: 'virus',
    headline: 'Researchers track a slow-growing sublineage across three regions',
    source: 'Lumen Science', date: 'Oct 16, 2026', minutes: 6,
    latest: ['What the latest wastewater surveillance data really tells us', 'How scientists track emerging sublineages', 'Understanding changes in respiratory symptoms', 'Regional surveillance teams share their findings'],
  },
  treatments: {
    title: 'Treatments', description: 'Antivirals, care pathways and recovery support', icon: 'pill',
    colors: ['#0F605C', '#183A70'],
    filters: ['All', 'Antivirals', 'At-home care', 'Hospital care'], artwork: 'treatment',
    headline: 'Antiviral access broadens for high-risk patients in primary care',
    source: 'Meridian Health', date: 'Oct 16, 2026', minutes: 5,
    latest: ['What to ask your clinician about antiviral treatment', 'A guide to recovery and rest at home', 'Care teams update hospital treatment pathways', 'Community pharmacies expand treatment advice'],
  },
  research: {
    title: 'Research', description: 'Studies, trials and the science behind the headlines', icon: 'microscope',
    colors: ['#233C88', '#2458C9'],
    filters: ['All', 'Clinical trials', 'Immunity', 'Long-term studies'], artwork: 'chart',
    headline: 'Large study links early rehabilitation to faster recovery',
    source: 'Atlas Medical Review', date: 'Oct 15, 2026', minutes: 7,
    latest: ['Clinical trials explore new recovery strategies', 'What researchers are learning about immunity', 'Long-term studies follow patient recovery', 'How to read a scientific study beyond the headline'],
  },
  'public-health': {
    title: 'Public Health', description: 'Guidance, hospital capacity and community protection', icon: 'building',
    colors: ['#142D4E', '#1B416F'],
    filters: ['All', 'Guidance', 'Hospitals', 'Schools & work'], artwork: 'mask',
    headline: 'Hospitals refresh mask guidance for the winter respiratory season',
    source: 'Public Health Today', date: 'Oct 14, 2026', minutes: 4,
    latest: ['Community health teams share updated guidance', 'Hospitals prepare for seasonal respiratory demand', 'Schools review their indoor air plans', 'Local services make health information more accessible'],
  },
  'long-covid': {
    title: 'Long COVID', description: 'Symptoms, rehabilitation and long-term support', icon: 'heart',
    colors: ['#0F766E', '#1D4ED8'],
    filters: ['All', 'Symptoms', 'Rehabilitation', 'Mental health'], artwork: 'clinic',
    headline: 'Long COVID clinics widen access to rehabilitation programs',
    source: 'Public Health Today', date: 'Oct 15, 2026', minutes: 6,
    latest: ['Recognising persistent symptoms after infection', 'Rehabilitation teams expand community support', 'Support for the emotional side of recovery', 'Patients share their experiences of long-term care'],
  },
  prevention: {
    title: 'Prevention', description: 'Everyday steps to protect yourself and others', icon: 'shield',
    colors: ['#1D4ED8', '#0F766E'],
    filters: ['All', 'Masks', 'Ventilation', 'Hygiene'], artwork: 'mask',
    headline: 'Ventilation basics: simple ways to clean the air at home',
    source: 'Meridian Health', date: 'Oct 16, 2026', minutes: 4,
    latest: ['Choosing a well-fitting mask for crowded spaces', 'Practical ways to improve indoor ventilation', 'Everyday hygiene habits for respiratory season', 'Planning safer gatherings with friends and family'],
  },
};
