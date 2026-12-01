import { ActivityIndicator, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { colors, gradientPoints, gradients, primaryShadow } from '@/shared/theme';
import { AnimatedPressable } from './AnimatedPressable';
import { GlassBackground } from './GlassBackground';

type Variant = 'primary' | 'glass' | 'danger';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  compact?: boolean;
  className?: string;
};

const height: Record<Variant, string> = { primary: 'h-14', glass: 'h-11', danger: 'h-14' };
const border: Record<Variant, string> = {
  primary: 'border border-primary-end',
  glass: 'border border-line-input',
  danger: 'border-2 border-error',
};
const padding: Record<Variant, string> = { primary: 'px-6', glass: 'px-4', danger: 'px-6' };
const text: Record<Variant, string> = { primary: 'text-white', glass: 'text-ink', danger: 'text-error' };
const iconColor: Record<Variant, string> = {
  primary: colors.white,
  glass: colors.ink.DEFAULT,
  danger: colors.error.DEFAULT,
};

export function Button({ label, onPress, variant = 'primary', loading, disabled, icon: Icon, compact, className = '' }: Props) {
  const off = disabled || loading;
  return (
    <AnimatedPressable
      fill
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      className={`rounded-button ${compact ? 'h-11' : height[variant]} ${off ? 'opacity-60' : ''} ${className}`}
      style={variant === 'primary' ? primaryShadow : undefined}
    >
      <View className={`flex-1 items-center justify-center overflow-hidden rounded-button ${padding[variant]} ${border[variant]}`}>
        {variant === 'primary' ? (
          <LinearGradient colors={gradients.primary} {...gradientPoints} style={{ position: 'absolute', inset: 0 }} />
        ) : null}
        {variant === 'glass' ? <GlassBackground /> : null}
        <View className="flex-row items-center gap-2">
          {loading ? <ActivityIndicator size="small" color={iconColor[variant]} /> : null}
          {Icon && !loading ? <Icon size={18} color={iconColor[variant]} /> : null}
          <Text numberOfLines={1} adjustsFontSizeToFit className={`text-body font-semibold ${text[variant]}`}>{label}</Text>
        </View>
      </View>
    </AnimatedPressable>
  );
}
