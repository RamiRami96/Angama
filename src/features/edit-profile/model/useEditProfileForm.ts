import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { ApiError } from '@/shared/api';
import type { User } from '@/entities/user';
import { editProfileSchema, type EditProfileValues } from './schema';
import { useUpdateProfile } from './useUpdateProfile';

export function useEditProfileForm(user: User) {
  const router = useRouter();
  const update = useUpdateProfile();
  const form = useForm<EditProfileValues>({
    resolver: zodResolver(editProfileSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { name: user.name, email: user.email, city: user.city, interests: user.interests },
  });

  const submit = form.handleSubmit((values) => {
    update.mutate(values, {
      onSuccess: () => router.navigate('/profile'),
      onError: (error) => {
        if (error instanceof ApiError && error.status === 409) form.setError('email', { message: error.message });
      },
    });
  });

  return { control: form.control, errors: form.formState.errors, submit, isPending: update.isPending };
}
