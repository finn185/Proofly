export interface PricingPlan {
  id: string;
  name: string;
  badge?: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  isPopular?: boolean;
  ctaText: string;
  ctaLink: string;
  features: string[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface FeatureItem {
  id: string;
  title: string;
  tag: string;
  description: string;
  color: string;
  gradient: string;
  iconName: string;
}

export interface StepItem {
  step: string;
  title: string;
  description: string;
  iconBg: string;
  iconColor: string;
}
