import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { applySchema, type ApplyValues } from './schema';
import { useApplyToClub } from './useApplyToClub';

export function useApplyForm(clubId: string) {
  const router = useRouter();
  const apply = useApplyToClub();
  const form = useForm<ApplyValues>({
    resolver: zodResolver(applySchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { message: '' },
  });

  const submit = form.handleSubmit((values) => {
    apply.mutate(
      { clubId, message: values.message ?? '' },
      { onSuccess: () => router.navigate('/profile') },
    );
  });

  return {
    control: form.control,
    errors: form.formState.errors,
    length: (form.watch('message') ?? '').length,
    submit,
    isPending: apply.isPending,
  };
}
