import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { gradientPoints, gradients } from '@/shared/theme';
import { GlassCard } from '@/shared/ui';

function Step({ number, text }: { number: number; text: string }) {
  return (
    <View className="flex-row items-start gap-3">
      <View className="h-6 w-6 items-center justify-center overflow-hidden rounded-pill">
        <LinearGradient colors={gradients.primary} {...gradientPoints} style={{ position: 'absolute', inset: 0 }} />
        <Text className="text-caption font-semibold text-white">{number}</Text>
      </View>
      <Text className="flex-1 text-small text-ink">{text}</Text>
    </View>
  );
}

export function NextStepsCard({ organizerName }: { organizerName: string }) {
  return (
    <GlassCard contentClassName="gap-2.5 p-4">
      <Text accessibilityRole="header" className="text-body font-bold text-ink">What happens next</Text>
      <Step number={1} text={`${organizerName} reviews your request.`} />
      <Step number={2} text="You get a notification with the answer." />
      <Step number={3} text="If approved, the club appears under My clubs in your Profile." />
    </GlassCard>
  );
}
