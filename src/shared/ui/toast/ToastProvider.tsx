import { useMemo, type ReactNode } from 'react';
import Animated, { FadeIn, FadeOut, SlideInUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout } from '@/shared/theme';
import { ToastContext } from './ToastContext';
import { ToastCard } from './ToastCard';
import { useToastController } from './useToastController';

export function ToastProvider({ children }: { children: ReactNode }) {
  const { toast, show, hide } = useToastController();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const api = useMemo(() => ({ show, hide }), [show, hide]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={reduceMotion ? FadeIn : SlideInUp}
          exiting={FadeOut}
          style={{ position: 'absolute', top: insets.top + layout.barBottom, left: layout.barInset, right: layout.barInset }}
        >
          <ToastCard
            {...toast}
            action={toast.action && { label: toast.action.label, onPress: () => { hide(); toast.action?.onPress(); } }}
            onClose={hide}
          />
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}
