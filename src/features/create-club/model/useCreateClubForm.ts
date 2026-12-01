import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { toCreateClubInput } from '../lib/toCreateClubInput';
import { createClubDefaults, createClubSchema, type CreateClubValues } from './schema';
import { useCreateClub } from './useCreateClub';

export function useCreateClubForm() {
  const router = useRouter();
  const create = useCreateClub();
  const form = useForm<CreateClubValues>({
    resolver: zodResolver(createClubSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: createClubDefaults,
  });

  const submit = form.handleSubmit((values) => {
    create.mutate(toCreateClubInput(values), { onSuccess: () => router.navigate('/profile') });
  });

  return { control: form.control, errors: form.formState.errors, submit, isPending: create.isPending };
}
