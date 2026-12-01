import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { meshBlobs } from '@/shared/theme';

export function MeshBackground() {
  return (
    <View pointerEvents="none" className="bg-background" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          {meshBlobs.map((b) => (
            <RadialGradient key={b.id} id={b.id}>
              <Stop offset="0" stopColor={b.color} stopOpacity={b.opacity} />
              <Stop offset="1" stopColor={b.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {meshBlobs.map((b) => (
          <Circle
            key={b.id}
            cx={`${b.x * 100}%`}
            cy={`${b.y * 100}%`}
            r={`${b.r * 100}%`}
            fill={`url(#${b.id})`}
          />
        ))}
      </Svg>
    </View>
  );
}
