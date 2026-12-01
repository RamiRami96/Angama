export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export type ToastInput = {
  kind: ToastKind;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
};

export type ActiveToast = ToastInput & { id: number };
