import { Pressable, Text, View } from 'react-native';
import { AlertTriangle, Check, Info, X, type LucideIcon } from 'lucide-react-native';
import { colors, glassShadow } from '@/shared/theme';
import { GlassBackground } from '../GlassBackground';
import type { ToastInput, ToastKind } from './types';

const icons: Record<ToastKind, LucideIcon> = { success: Check, error: X, warning: AlertTriangle, info: Info };
const dot: Record<ToastKind, string> = {
  success: 'bg-success',
  error: 'bg-error',
  warning: 'bg-amber',
  info: 'bg-primary',
};
const iconColor: Record<ToastKind, string> = {
  success: colors.white,
  error: colors.white,
  warning: colors.ink.DEFAULT,
  info: colors.white,
};

type Props = ToastInput & { onClose: () => void };

export function ToastCard({ kind, title, message, action, onClose }: Props) {
  const Icon = icons[kind];
  return (
    <View role={kind === 'error' ? 'alert' : 'status'} className="rounded-card" style={glassShadow}>
      <View className="flex-row items-center gap-3 overflow-hidden rounded-card border border-glass-border py-3 pl-3.5 pr-3">
        <GlassBackground />
        <View className={`h-8 w-8 items-center justify-center rounded-pill ${dot[kind]}`}>
          <Icon size={18} color={iconColor[kind]} strokeWidth={2.6} />
        </View>
        <View className="flex-1">
          <Text className="text-small font-bold text-ink">{title}</Text>
          {message ? <Text className="text-caption text-muted">{message}</Text> : null}
        </View>
        {action ? (
          <Pressable accessibilityRole="button" onPress={action.onPress} className="min-h-11 justify-center px-1.5">
            <Text className="text-small font-bold text-primary-dark">{action.label}</Text>
          </Pressable>
        ) : null}
        {kind === 'error' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onClose} className="h-11 w-11 items-center justify-center">
            <X size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
