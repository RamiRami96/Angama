import { Text, View } from 'react-native';
import { Controller, type Control, type FieldErrors } from 'react-hook-form';
import { INTERESTS } from '@/shared/lib';
import { ChipGroup, Input, SegmentedControl } from '@/shared/ui';
import { DURATIONS, LANGUAGES, type CreateClubValues } from '../model/schema';
import { SeatsStepper } from './SeatsStepper';
import { TypeToggle } from './TypeToggle';

type Props = { control: Control<CreateClubValues>; errors: FieldErrors<CreateClubValues> };

const durationOptions = DURATIONS.map((m) => ({ value: String(m), label: `${m} min` }));
const languageOptions = LANGUAGES.map((l) => ({ value: l, label: l }));

export function CreateClubForm({ control, errors }: Props) {
  return (
    <View className="gap-4">
      <Controller control={control} name="title" render={({ field }) => (
        <Input label="Club name" placeholder="For example, Thursday Talk" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.title?.message} />
      )} />
      <Controller control={control} name="type" render={({ field }) => (
        <TypeToggle value={field.value} onChange={field.onChange} />
      )} />
      <Controller control={control} name="description" render={({ field }) => (
        <Input multiline label="Description" placeholder="What will you do, and who is it for?" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.description?.message} />
      )} />
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Controller control={control} name="date" render={({ field }) => (
            <Input label="Date" placeholder="26 Nov 2026" autoCorrect={false} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.date?.message} />
          )} />
        </View>
        <View className="flex-1">
          <Controller control={control} name="startTime" render={({ field }) => (
            <Input label="Start time" placeholder="19:00" keyboardType="numbers-and-punctuation" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.startTime?.message} />
          )} />
        </View>
      </View>
      <View className="gap-1.5">
        <Text className="px-1 text-small font-semibold text-ink">Duration</Text>
        <Controller control={control} name="durationMin" render={({ field }) => (
          <SegmentedControl options={durationOptions} value={String(field.value)} onChange={(v) => field.onChange(Number(v))} />
        )} />
      </View>
      <Controller control={control} name="seats" render={({ field }) => (
        <View className="flex-row"><SeatsStepper value={field.value} onChange={field.onChange} /></View>
      )} />
      <View className="gap-1.5">
        <Text className="px-1 text-small font-semibold text-ink">Language</Text>
        <Controller control={control} name="language" render={({ field }) => (
          <SegmentedControl options={languageOptions} value={field.value} onChange={field.onChange} />
        )} />
      </View>
      <Controller control={control} name="place" render={({ field }) => (
        <Input label="Place" placeholder="City, or Online" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.place?.message} />
      )} />
      <View className="gap-2">
        <Text className="px-1 text-small font-semibold text-ink">Interests</Text>
        <Controller control={control} name="interests" render={({ field }) => (
          <ChipGroup options={INTERESTS} value={field.value} onChange={field.onChange} error={errors.interests?.message} />
        )} />
      </View>
    </View>
  );
}
