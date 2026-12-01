import { Controller, type Control } from 'react-hook-form';
import { Input } from '@/shared/ui';
import { MESSAGE_MAX, type ApplyValues } from '../model/schema';

type Props = {
  control: Control<ApplyValues>;
  organizerName: string;
  length: number;
  error?: string;
};

export function ApplyForm({ control, organizerName, length, error }: Props) {
  return (
    <Controller
      control={control}
      name="message"
      render={({ field }) => (
        <Input
          multiline
          label="Message to the organizer (optional)"
          hint={`${length} / ${MESSAGE_MAX}`}
          placeholder={`Say hi and tell ${organizerName} why you would like to join.`}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={error}
        />
      )}
    />
  );
}
