import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { getInitials } from '@/shared/lib';
import { gradientPoints, gradients } from '@/shared/theme';

type Size = 'sm' | 'md' | 'lg' | 'xl';

type Props = {
  name: string;
  uri?: string | null;
  size?: Size;
  warm?: boolean;
};

const box: Record<Size, string> = { sm: 'h-7 w-7', md: 'h-11 w-11', lg: 'h-15 w-15', xl: 'h-24 w-24' };
const letters: Record<Size, string> = { sm: 'text-caption', md: 'text-small', lg: 'text-section', xl: 'text-title' };

export function Avatar({ name, uri, size = 'md', warm }: Props) {
  const text = warm ? 'text-ink' : 'text-white';
  return (
    <View
      accessibilityLabel={`${name} avatar`}
      className={`items-center justify-center overflow-hidden rounded-pill border-2 border-glass-border ${box[size]}`}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
      ) : (
        <>
          <LinearGradient
            colors={warm ? gradients.amber : gradients.primary}
            {...gradientPoints}
            style={{ position: 'absolute', inset: 0 }}
          />
          <Text className={`font-extrabold ${letters[size]} ${text}`}>{getInitials(name)}</Text>
        </>
      )}
    </View>
  );
}
