import { ScrollView, View } from 'react-native';
import { SlidersHorizontal } from 'lucide-react-native';
import { Chip } from '@/shared/ui';
import { TOGGLES } from '../model/clubFilters';
import type { ClubFilterControls } from '../model/useClubFilters';
import { SearchPill } from './SearchPill';

export function ClubFilterBar({ controls }: { controls: ClubFilterControls }) {
  const { state, setSearch, toggle, reset } = controls;
  return (
    <View className="gap-3">
      <SearchPill value={state.search} onChangeText={setSearch} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
        <Chip label="Filters" icon={SlidersHorizontal} onPress={reset} />
        {TOGGLES.map((t) => (
          <Chip key={t.key} label={t.label} selected={state.active.includes(t.key)} onPress={() => toggle(t.key)} />
        ))}
      </ScrollView>
    </View>
  );
}
