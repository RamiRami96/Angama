import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Calendar, Clock, MapPin } from 'lucide-react-native';
import {
  ClubTypeChip,
  formatClubDateLong,
  formatClubTimeRange,
  type Club,
  type ClubViewMode,
} from '@/entities/club';
import { colors, gradientPoints, gradients, primaryShadow } from '@/shared/theme';
import { StatusChip } from '@/shared/ui';

function Line({ icon: Icon, text }: { icon: typeof Calendar; text: string }) {
  return (
    <View className="flex-row items-center gap-2.5">
      <Icon size={20} color={colors.white} />
      <Text className="flex-1 text-body text-white">{text}</Text>
    </View>
  );
}

export function ClubHero({ club, mode }: { club: Club; mode: ClubViewMode }) {
  return (
    <View className="rounded-card-lg" style={primaryShadow}>
      <View className="gap-3 overflow-hidden rounded-card-lg p-5">
        <LinearGradient colors={gradients.primary} {...gradientPoints} style={{ position: 'absolute', inset: 0 }} />
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="heroGlow">
              <Stop offset="0" stopColor={colors.coral.DEFAULT} stopOpacity={0.6} />
              <Stop offset="1" stopColor={colors.coral.DEFAULT} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="100%" cy="100%" r="60%" fill="url(#heroGlow)" />
        </Svg>
        <View className="flex-row flex-wrap items-center gap-2">
          <ClubTypeChip type={club.type} onDark />
          {mode === 'going' ? <StatusChip kind="going" onDark /> : null}
          {mode === 'host' ? <StatusChip kind="yourClub" onDark /> : null}
        </View>
        <Text accessibilityRole="header" className="text-hero text-white">{club.title}</Text>
        <View className="gap-2">
          <Line icon={Calendar} text={formatClubDateLong(club.startsAt)} />
          <Line icon={Clock} text={formatClubTimeRange(club.startsAt, club.durationMin)} />
          <Line icon={MapPin} text={club.place} />
        </View>
      </View>
    </View>
  );
}
