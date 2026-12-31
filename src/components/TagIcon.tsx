import React from 'react';
import {
  Briefcase,
  Building2,
  Bus,
  Car,
  Coffee,
  CreditCard,
  Flame,
  Gift,
  Heart,
  Home,
  Package,
  Phone,
  Pill,
  Repeat,
  Shield,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingUp,
  Tv,
  Users,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export const ICON_MAP: Record<string, LucideIcon> = {
  'shopping-bag': ShoppingBag,
  home: Home,
  building: Building2,
  shield: Shield,
  heart: Heart,
  users: Users,
  zap: Zap,
  bus: Bus,
  car: Car,
  sparkles: Sparkles,
  package: Package,
  flame: Flame,
  utensils: Utensils,
  coffee: Coffee,
  tv: Tv,
  pill: Pill,
  gift: Gift,
  briefcase: Briefcase,
  wallet: Wallet,
  'credit-card': CreditCard,
  'trending-up': TrendingUp,
  phone: Phone,
  repeat: Repeat,
  tag: Tag,
};

export const TAG_ICON_OPTIONS = Object.keys(ICON_MAP);

export const TAG_COLOR_OPTIONS = [
  '#10b981',
  '#06b6d4',
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#a855f7',
  '#ec4899',
  '#f43f5e',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#eab308',
  '#84cc16',
  '#14b8a6',
  '#64748b',
  '#78716c',
];

interface TagIconProps {
  name?: string;
  className?: string;
  style?: React.CSSProperties;
}

export const TagIcon: React.FC<TagIconProps> = ({ name = 'tag', className = 'w-4 h-4', style }) => {
  const IconComp = ICON_MAP[name] ?? Tag;
  return <IconComp className={className} style={style} />;
};
