import React from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Briefcase,
  Coffee,
  CreditCard,
  Fuel,
  HeartPulse,
  Home,
  Landmark,
  Plane,
  RotateCcw,
  Scale,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; size?: number }>> = {
  ShoppingCart,
  Utensils,
  Coffee,
  Fuel,
  Zap,
  ShoppingBag,
  HeartPulse,
  Home,
  Tag,
  Briefcase,
  TrendingUp,
  Wallet,
  Landmark,
  Banknote,
  Smartphone,
  CreditCard,
  Shield,
  Plane,
  ArrowLeftRight,
  RotateCcw,
  Scale,
};

interface CategoryIconProps {
  name?: string;
  size?: number;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  name = 'Tag',
  size = 18,
  className = '',
}) => {
  const IconComp = ICON_MAP[name] ?? Tag;
  return <IconComp size={size} className={className} aria-hidden="true" />;
};
