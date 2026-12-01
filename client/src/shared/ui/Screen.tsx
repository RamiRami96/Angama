import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WifiOff } from 'lucide-react-native';
import { useIsOnline } from '@/shared/lib';
import { Banner } from './Banner';
import { MeshBackground } from './MeshBackground';

type Props = {
  children: ReactNode;
  scroll?: boolean;
  header?: ReactNode;
  bottomBar?: ReactNode;
  padBottom?: boolean;
  contentClassName?: string;
};

export function Screen({ children, scroll = true, header, bottomBar, padBottom = true, contentClassName = 'gap-3' }: Props) {
  const insets = useSafeAreaInsets();
  const isOnline = useIsOnline();
  const body = `px-5 pt-4 ${padBottom ? 'pb-32' : ''} ${contentClassName}`;
  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <MeshBackground />
      {header ? <View className="px-5 pb-3 pt-2">{header}</View> : null}
      {isOnline ? null : (
        <View className="px-5 pb-2">
          <Banner title="No internet connection" icon={WifiOff} />
        </View>
      )}
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {scroll ? (
        <ScrollView
          className="flex-1"
          contentContainerClassName={body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View className={`flex-1 ${body}`}>{children}</View>
      )}
      </KeyboardAvoidingView>
      {bottomBar}
    </View>
  );
}
