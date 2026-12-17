import {
  Utensils,
  Bus,
  ShoppingBag,
  Home,
  Briefcase,
  Gamepad2,
  BookOpen,
  HeartPulse,
  Gift,
  Smartphone,
  Coffee,
  Dumbbell,
  MoreHorizontal,
  Banknote,
  GraduationCap,
  TrendingUp,
  Sparkles,
  Receipt,
  Coins,
  ArrowLeftRight,
  type LucideIcon,
} from 'lucide-react'

export interface CategoryMeta {
  name: string
  icon: LucideIcon
  color: string
  bg: string
}

export const QIANJI_EXPENSE_CATEGORIES: CategoryMeta[] = [
  { name: '餐饮', icon: Utensils, color: '#EA580C', bg: '#FFF7ED' },
  { name: '交通', icon: Bus, color: '#2563EB', bg: '#EFF6FF' },
  { name: '购物', icon: ShoppingBag, color: '#DB2777', bg: '#FDF2F8' },
  { name: '日用', icon: Coffee, color: '#D97706', bg: '#FFFBEB' },
  { name: '房租', icon: Home, color: '#0284C7', bg: '#F0F9FF' },
  { name: '娱乐', icon: Gamepad2, color: '#7C3AED', bg: '#F5F3FF' },
  { name: '学习', icon: BookOpen, color: '#0D9488', bg: '#F0FDFA' },
  { name: '办公', icon: Briefcase, color: '#475569', bg: '#F1F5F9' },
  { name: '医疗', icon: HeartPulse, color: '#DC2626', bg: '#FEF2F2' },
  { name: '人情', icon: Gift, color: '#E11D48', bg: '#FFF1F2' },
  { name: '通讯', icon: Smartphone, color: '#4F46E5', bg: '#EEF2FF' },
  { name: '运动', icon: Dumbbell, color: '#16A34A', bg: '#F0FDF4' },
  { name: '其他', icon: MoreHorizontal, color: '#64748B', bg: '#F8FAFC' },
]

export const QIANJI_INCOME_CATEGORIES: CategoryMeta[] = [
  { name: '实习', icon: Briefcase, color: '#16A34A', bg: '#F0FDF4' },
  { name: '工资', icon: Banknote, color: '#059669', bg: '#ECFDF5' },
  { name: '生活费', icon: Coins, color: '#0D9488', bg: '#F0FDFA' },
  { name: '奖学金', icon: GraduationCap, color: '#2563EB', bg: '#EFF6FF' },
  { name: '兼职', icon: Sparkles, color: '#D97706', bg: '#FFFBEB' },
  { name: '投资收益', icon: TrendingUp, color: '#EA580C', bg: '#FFF7ED' },
  { name: '红包', icon: Gift, color: '#E11D48', bg: '#FFF1F2' },
  { name: '报销', icon: Receipt, color: '#0284C7', bg: '#F0F9FF' },
  { name: '其他', icon: MoreHorizontal, color: '#64748B', bg: '#F8FAFC' },
]

const ALL_MAP = new Map<string, CategoryMeta>(
  [...QIANJI_EXPENSE_CATEGORIES, ...QIANJI_INCOME_CATEGORIES].map((c) => [c.name, c]),
)

export function getCategoryMeta(name: string, type?: string): CategoryMeta {
  if (type === 'transfer') {
    return { name: '转账', icon: ArrowLeftRight, color: '#2563EB', bg: '#EFF6FF' }
  }
  const exact = ALL_MAP.get(name)
  if (exact) return exact
  return type === 'income'
    ? { name: name || '其他', icon: Coins, color: '#16A34A', bg: '#F0FDF4' }
    : { name: name || '其他', icon: MoreHorizontal, color: '#64748B', bg: '#F1F5F9' }
}
