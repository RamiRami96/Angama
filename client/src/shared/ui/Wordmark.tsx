import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

type Props = { size?: 'sm' | 'lg' };

const iconSize = { sm: 34, lg: 40 };
const textSize = { sm: 'text-wordmark', lg: 'text-wordmark-lg' };

export function Wordmark({ size = 'sm' }: Props) {
  const px = iconSize[size];
  return (
    <View accessibilityRole="header" accessibilityLabel="äñgämä" className="flex-row items-center gap-2.5">
      <Svg width={px} height={px} viewBox="0 0 360 360">
        <Defs>
          <LinearGradient id="ig" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#7C6CFF" />
            <Stop offset="1" stopColor="#3A28C9" />
          </LinearGradient>
          <RadialGradient id="ic" cx="0.1" cy="1" r="0.9">
            <Stop offset="0" stopColor="#FF6A4D" stopOpacity={0.9} />
            <Stop offset="1" stopColor="#FF6A4D" stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="ib" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.16} />
          </LinearGradient>
        </Defs>
        <Rect width={360} height={360} rx={80} fill="url(#ig)" />
        <Rect width={360} height={360} rx={80} fill="url(#ic)" />
        <Path
          d="M120 64H240A64 64 0 0 1 304 128V188A64 64 0 0 1 240 252H156L100 304L128 252H120A64 64 0 0 1 56 188V128A64 64 0 0 1 120 64Z"
          fill="url(#ib)"
          stroke="#FFFFFF"
          strokeOpacity={0.75}
          strokeWidth={3}
        />
        <Circle cx={180} cy={177} r={34} fill="none" stroke="#FFFFFF" strokeWidth={22} />
        <Rect x={203} y={129} width={22} height={94} rx={11} fill="#FFFFFF" />
        <Circle cx={164} cy={107} r={11} fill="#FFD15C" />
        <Circle cx={196} cy={107} r={11} fill="#FFD15C" />
      </Svg>
      <Text className={`text-ink ${textSize[size]}`}>äñgämä</Text>
    </View>
  );
}
