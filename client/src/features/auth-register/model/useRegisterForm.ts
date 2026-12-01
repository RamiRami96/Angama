import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError } from '@/shared/api';
import { collectErrorMessages, getErrorMessage, getFormBanner } from '@/shared/lib';
import { registerSchema, type RegisterValues } from './schema';
import { useRegister } from './useRegister';

export function useRegisterForm() {
  const register = useRegister();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { name: '', email: '', password: '', interests: [] },
  });

  const submit = form.handleSubmit((values) => {
    setServerError(null);
    register.mutate(values, {
      onError: (error) => {
        if (error instanceof ApiError && error.status === 409) {
          form.setError('email', { message: error.message });
        } else {
          setServerError(getErrorMessage(error));
        }
      },
    });
  });

  const { errors, submitCount } = form.formState;
  const fieldMessages = submitCount > 0 ? collectErrorMessages(errors) : [];

  return {
    control: form.control,
    errors,
    submit,
    isPending: register.isPending,
    banner: getFormBanner(fieldMessages, serverError),
  };
}
